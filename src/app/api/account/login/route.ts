import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";
import { hasSameOriginRequest } from "@/lib/request-security";

const input = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200),
  access: z.enum(["CUSTOMER", "ADMIN"]).default("CUSTOMER"),
});

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

function throttleKey(email: string, request: Request): string {
  const ip = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  return createHash("sha256").update(email + "|" + ip).digest("hex");
}

async function recordFailure(key: string, now: Date) {
  const current = await prisma.adminLoginThrottle.findUnique({ where: { key } });
  if (!current || now.getTime() - current.windowStartedAt.getTime() >= WINDOW_MS) {
    await prisma.adminLoginThrottle.upsert({
      where: { key },
      create: { key, attempts: 1, windowStartedAt: now },
      update: { attempts: 1, windowStartedAt: now, lockedUntil: null },
    });
    return;
  }

  const attempts = current.attempts + 1;
  await prisma.adminLoginThrottle.update({
    where: { key },
    data: {
      attempts,
      lockedUntil: attempts >= MAX_FAILURES ? new Date(now.getTime() + LOCK_MS) : null,
    },
  });
}

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Введите корректный email и пароль." }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const key = throttleKey(email, request);
  const now = new Date();
  const throttle = await prisma.adminLoginThrottle.findUnique({ where: { key } });
  if (throttle?.lockedUntil && throttle.lockedUntil > now) {
    const retryAfter = Math.max(1, Math.ceil((throttle.lockedUntil.getTime() - now.getTime()) / 1000));
    return NextResponse.json(
      { error: "Слишком много неудачных попыток. Повторите вход позже." },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
    );
  }

  const account = await prisma.customerUser.findUnique({ where: { email } });
  const passwordValid = Boolean(
    account && account.status === "ACTIVE" && await bcrypt.compare(parsed.data.password, account.passwordHash),
  );
  const accessAllowed = Boolean(account && (parsed.data.access !== "ADMIN" || account.role === "ADMIN"));

  if (!account || !passwordValid || !accessAllowed) {
    await recordFailure(key, now);
    return NextResponse.json({
      error: parsed.data.access === "ADMIN" && passwordValid
        ? "У этой учётной записи нет прав администратора."
        : "Неверный email или пароль.",
    }, { status: parsed.data.access === "ADMIN" && passwordValid ? 403 : 401,
      headers: { "Cache-Control": "no-store" } });
  }

  await prisma.adminLoginThrottle.deleteMany({ where: { key } });
  await prisma.adminLoginThrottle.deleteMany({
    where: { updatedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
  });

  await createCustomerSession(account.id);
  await getOrCreateCart(account.id);
  return NextResponse.json({
    customer: {
      id: account.id,
      email: account.email,
      displayName: account.displayName,
      phone: account.phone,
      role: account.role,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
