import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, encryptTotpSecret, verifyTotp } from "@/lib/staff-auth-crypto";
import { createBase32Secret, requireStaffOwner } from "@/lib/staff-management";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const owner = await requireStaffOwner(request);
  if (owner.response) return owner.response;

  const { id } = await context.params;
  const staff = await prisma.staffAccount.findUnique({ where: { id }, select: { id: true, login: true, isSuperAdmin: true } });
  if (!staff || staff.isSuperAdmin) return NextResponse.json({ error: "Сотрудник не найден." }, { status: 404 });

  const secret = createBase32Secret(randomBytes(20));
  await prisma.$transaction([
    prisma.staffTotpCredential.upsert({
      where: { staffId: id },
      create: { staffId: id, encryptedSecret: encryptTotpSecret(secret), enabledAt: null, lastAcceptedStep: null },
      update: { encryptedSecret: encryptTotpSecret(secret), enabledAt: null, lastAcceptedStep: null },
    }),
    prisma.staffSession.updateMany({
      where: { staffId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  await prisma.staffAuthAudit.create({
    data: {
      actorStaffId: owner.session!.adminId, targetStaffId: id,
      action: "STAFF_TOTP_RESET", outcome: "SUCCESS",
      ipAddress: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      userAgent: request.headers.get("user-agent"),
    },
  });

  const issuer = encodeURIComponent("ТМ MiOla");
  const label = encodeURIComponent(`ТМ MiOla:${staff.login}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  return NextResponse.json({ secret, otpauthUri, message: "Добавьте аккаунт в Яндекс Ключ и подтвердите настройку шестизначным кодом." }, { headers: { "Cache-Control": "no-store" } });
}

const confirmInput = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireStaffOwner(request);
  if (owner.response) return owner.response;

  const { id } = await context.params;
  const parsed = confirmInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Введите шестизначный код из Яндекс Ключ." }, { status: 400 });

  const credential = await prisma.staffTotpCredential.findUnique({ where: { staffId: id } });
  if (!credential?.encryptedSecret) return NextResponse.json({ error: "Сначала выпустите секрет для настройки Яндекс Ключа." }, { status: 409 });

  let acceptedStep: number | null = null;
  try {
    acceptedStep = verifyTotp(decryptTotpSecret(credential.encryptedSecret), parsed.data.code);
  } catch {
    acceptedStep = null;
  }
  if (acceptedStep === null) return NextResponse.json({ error: "Код не прошёл проверку. Проверьте время на устройстве и повторите." }, { status: 400 });

  const enabled = await prisma.staffTotpCredential.updateMany({
    where: { id: credential.id, enabledAt: null },
    data: { enabledAt: new Date(), lastAcceptedStep: BigInt(acceptedStep) },
  });
  if (enabled.count !== 1) return NextResponse.json({ error: "Ключ уже активирован или настройка была изменена. Обновите данные." }, { status: 409 });

  await prisma.staffAuthAudit.create({
    data: {
      actorStaffId: owner.session!.adminId, targetStaffId: id,
      action: "STAFF_TOTP_ENROLLED", outcome: "SUCCESS",
      ipAddress: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      userAgent: request.headers.get("user-agent"),
    },
  });
  return NextResponse.json({ success: true, enabledAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
