import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hasSameOriginRequest } from "@/lib/request-security";
import { resolveStaffAuthPolicy } from "@/lib/staff-auth-policy";
import { createStaffSession } from "@/lib/staff-session";
import { decryptTotpSecret, verifyTotp } from "@/lib/staff-auth-crypto";

const input = z.object({
  login: z.string().regex(/^\\d{4}$/),
  pin: z.string().regex(/^\\d{6}$/).optional(),
  totp: z.string().regex(/^\\d{6}$/).optional(),
});

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

function throttleKey(login: string, request: Request): string {
  const ip = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  return createHash("sha256").update(login + "|" + ip).digest("hex");
}

async function recordFailure(key: string, now: Date): Promise<void> {
  const current = await prisma.staffLoginThrottle.findUnique({ where: { key } });
  if (!current || now.getTime() - current.windowStartedAt.getTime() >= WINDOW_MS) {
    await prisma.staffLoginThrottle.upsert({
      where: { key },
      create: { key, attempts: 1, windowStartedAt: now },
      update: { attempts: 1, windowStartedAt: now, lockedUntil: null },
    });
    return;
  }
  const attempts = current.attempts + 1;
  await prisma.staffLoginThrottle.update({
    where: { key },
    data: {
      attempts,
      lockedUntil: attempts >= MAX_FAILURES ? new Date(now.getTime() + LOCK_MS) : null,
    },
  });
}

async function audit(staffId: string | null, action: string, outcome: string, request: Request) {
  await prisma.staffAuthAudit.create({
    data: {
      actorStaffId: staffId,
      action,
      outcome,
      ipAddress: request.headers.get("cf-connecting-ip")
        || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
        || null,
      userAgent: request.headers.get("user-agent"),
    },
  });
}

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }

  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Введите логин, PIN и код второго фактора." }, { status: 400 });
  }

  const { login, pin, totp } = parsed.data;
  const key = throttleKey(login, request);
  const now = new Date();
  const throttle = await prisma.staffLoginThrottle.findUnique({ where: { key } });
  if (throttle?.lockedUntil && throttle.lockedUntil > now) {
    const retryAfter = Math.max(1, Math.ceil((throttle.lockedUntil.getTime() - now.getTime()) / 1000));
    return NextResponse.json(
      { error: "Слишком много попыток. Повторите вход позже." },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
    );
  }

  const staff = await prisma.staffAccount.findUnique({
    where: { login },
    include: { totp: true },
  });
  const globalPolicy = await prisma.staffAuthPolicy.findUnique({ where: { id: "global" } });
  const policy = resolveStaffAuthPolicy(
    {
      requireLogin: globalPolicy?.requireLogin ?? true,
      requirePin: globalPolicy?.requirePin ?? true,
      requireTotp: globalPolicy?.requireTotp ?? true,
    },
    {
      requireLoginOverride: staff?.requireLoginOverride,
      requirePinOverride: staff?.requirePinOverride,
      requireTotpOverride: staff?.requireTotpOverride,
    },
    staff?.isSuperAdmin ?? false,
  );

  const active = Boolean(staff && staff.status === "ACTIVE");
  const pinValid = Boolean(
    !policy.requirePin || Boolean(staff && active && pin && await bcrypt.compare(pin, staff.pinHash)),
  );
  let acceptedStep: number | null = null;
  let totpValid = !policy.requireTotp;

  if (staff && active && policy.requireTotp && staff.totp?.enabledAt && staff.totp.encryptedSecret && totp) {
    try {
      const secret = decryptTotpSecret(staff.totp.encryptedSecret);
      acceptedStep = verifyTotp(secret, totp, now.getTime());
      totpValid = acceptedStep !== null;
    } catch {
      totpValid = false;
    }
  }

  if (staff && active && policy.requireTotp && (!staff.totp?.enabledAt || !staff.totp.encryptedSecret)) {
    await recordFailure(key, now);
    await audit(staff.id, "STAFF_LOGIN", "TOTP_NOT_ENROLLED", request);
    return NextResponse.json(
      { error: "Для этой учётной записи не настроен Яндекс Ключ. Обратитесь к владельцу.", code: "TOTP_ENROLLMENT_REQUIRED" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!staff || !active || !pinValid || !totpValid) {
    await recordFailure(key, now);
    await audit(staff?.id ?? null, "STAFF_LOGIN", "FAILURE", request);
    return NextResponse.json(
      { error: "Неверные данные для входа или доступ временно ограничен." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (policy.requireTotp && acceptedStep === null) {
    await recordFailure(key, now);
    await audit(staff.id, "STAFF_LOGIN", "TOTP_NOT_ENROLLED", request);
    return NextResponse.json(
      { error: "Для этой учётной записи не настроен Яндекс Ключ. Обратитесь к владельцу.", code: "TOTP_ENROLLMENT_REQUIRED" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (policy.requireTotp && acceptedStep !== null && staff.totp) {
    const consumed = await prisma.staffTotpCredential.updateMany({
      where: {
        id: staff.totp.id,
        OR: [
          { lastAcceptedStep: null },
          { lastAcceptedStep: { lt: BigInt(acceptedStep) } },
        ],
      },
      data: { lastAcceptedStep: BigInt(acceptedStep) },
    });
    if (consumed.count !== 1) {
      await recordFailure(key, now);
      await audit(staff.id, "STAFF_LOGIN", "TOTP_REPLAY", request);
      return NextResponse.json(
        { error: "Код уже использован. Получите новый код в приложении.", },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  await prisma.staffLoginThrottle.deleteMany({ where: { key } });
  await createStaffSession(staff.id);
  await audit(staff.id, "STAFF_LOGIN", "SUCCESS", request);
  return NextResponse.json({
    staff: {
      id: staff.id,
      displayName: staff.displayName,
      login: staff.login,
      isSuperAdmin: staff.isSuperAdmin,
    },
    policy: {
      requireLogin: policy.requireLogin,
      requirePin: policy.requirePin,
      requireTotp: policy.requireTotp,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
