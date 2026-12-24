import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hasSameOriginRequest } from "@/lib/request-security";
import {
  createPasswordResetToken,
  getPasswordResetBaseUrl,
  getRequestIp,
  hashPasswordResetToken,
  PASSWORD_RESET_MAX_REQUESTS,
  PASSWORD_RESET_TTL_MS,
  PASSWORD_RESET_WINDOW_MS,
  passwordResetThrottleKey,
  sendPasswordResetEmail,
} from "@/lib/customer-password-reset";

const input = z.object({ email: z.string().trim().email().max(254) });
const accepted = { message: "Если аккаунт с таким email существует, инструкция по восстановлению будет отправлена." };

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Введите корректный email." }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const now = new Date();
  const throttleKey = passwordResetThrottleKey(email, getRequestIp(request));
  const throttle = await prisma.adminLoginThrottle.findUnique({ where: { key: throttleKey } });
  if (throttle?.lockedUntil && throttle.lockedUntil > now) {
    return NextResponse.json(accepted, { status: 202, headers: { "Cache-Control": "no-store" } });
  }
  if (throttle && now.getTime() - throttle.windowStartedAt.getTime() < PASSWORD_RESET_WINDOW_MS
      && throttle.attempts >= PASSWORD_RESET_MAX_REQUESTS) {
    await prisma.adminLoginThrottle.update({
      where: { key: throttleKey },
      data: { lockedUntil: new Date(now.getTime() + PASSWORD_RESET_WINDOW_MS) },
    });
    return NextResponse.json(accepted, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  if (!throttle || now.getTime() - throttle.windowStartedAt.getTime() >= PASSWORD_RESET_WINDOW_MS) {
    await prisma.adminLoginThrottle.upsert({
      where: { key: throttleKey },
      create: { key: throttleKey, attempts: 1, windowStartedAt: now },
      update: { attempts: 1, windowStartedAt: now, lockedUntil: null },
    });
  } else {
    await prisma.adminLoginThrottle.update({
      where: { key: throttleKey },
      data: { attempts: { increment: 1 } },
    });
  }

  const customer = await prisma.customerUser.findUnique({
    where: { email },
    select: { id: true, email: true, status: true },
  });
  if (!customer || customer.status !== "ACTIVE") {
    return NextResponse.json(accepted, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  const rawToken = createPasswordResetToken();
  const tokenHash = hashPasswordResetToken(rawToken);
  await prisma.$transaction([
    prisma.customerPasswordResetToken.updateMany({
      where: { customerId: customer.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.customerPasswordResetToken.create({
      data: {
        customerId: customer.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
      },
    }),
  ]);

  try {
    const resetUrl = new URL("/account/reset-password", getPasswordResetBaseUrl());
    resetUrl.searchParams.set("token", rawToken);
    await sendPasswordResetEmail(customer.email, resetUrl.toString());
  } catch (error) {
    await prisma.customerPasswordResetToken.updateMany({
      where: { tokenHash, usedAt: null },
      data: { usedAt: new Date() },
    });
    console.error("Customer password reset email delivery failed:", error);
    return NextResponse.json(
      { error: "Сервис отправки писем временно недоступен. Попробуйте позже." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(accepted, { status: 202, headers: { "Cache-Control": "no-store" } });
}
