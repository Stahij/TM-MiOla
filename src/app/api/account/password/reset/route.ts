import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hasSameOriginRequest } from "@/lib/request-security";
import { hashPasswordResetToken } from "@/lib/customer-password-reset";

const input = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(12).max(200),
});

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ссылка недействительна или пароль не соответствует требованиям." }, { status: 400 });
  }

  const tokenHash = hashPasswordResetToken(parsed.data.token);
  const now = new Date();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  const result = await prisma.$transaction(async tx => {
    const token = await tx.customerPasswordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, customerId: true, expiresAt: true, usedAt: true },
    });
    if (!token || token.usedAt || token.expiresAt <= now) return false;

    const consumed = await tx.customerPasswordResetToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) return false;

    await tx.customerUser.update({
      where: { id: token.customerId },
      data: { passwordHash },
    });
    await tx.customerSession.deleteMany({ where: { customerId: token.customerId } });
    await tx.customerPasswordResetToken.updateMany({
      where: { customerId: token.customerId, usedAt: null },
      data: { usedAt: now },
    });
    return true;
  });

  if (!result) {
    return NextResponse.json({ error: "Ссылка недействительна, уже использована или истекла. Запросите восстановление повторно." }, {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json({ message: "Пароль изменён. Теперь войдите с новым паролем." }, {
    headers: { "Cache-Control": "no-store" },
  });
}
