import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createAdminSession } from "@/lib/session";
import { hasSameOriginRequest } from "@/lib/request-security";

const input = z.object({
  email: z.string().trim().email().max(254),
  displayName: z.string().trim().min(2).max(100),
  password: z.string().min(14).max(200),
});

class SetupAlreadyCompletedError extends Error {}

function validSetupToken(request: Request, expected: string): boolean {
  const provided = request.headers.get("x-admin-setup-token") ?? "";
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(provided, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }

  const setupToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
  if (!setupToken || setupToken.length < 32) {
    return NextResponse.json({ error: "Первичная настройка администратора не включена." }, { status: 404 });
  }
  if (!validSetupToken(request, setupToken)) {
    return NextResponse.json({ error: "Код первичной настройки неверен." }, { status: 403 });
  }

  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Проверьте имя, email и пароль. Пароль должен содержать не менее 14 символов." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  try {
    const admin = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(21470622, 1)`;
      const count = await tx.adminUser.count();
      if (count > 0) throw new SetupAlreadyCompletedError();
      return tx.adminUser.create({
        data: {
          email,
          passwordHash,
          displayName: parsed.data.displayName,
        },
        select: { id: true, email: true, displayName: true },
      });
    });

    await createAdminSession(admin.id);
    return NextResponse.json({ ok: true, admin: { email: admin.email, displayName: admin.displayName } }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof SetupAlreadyCompletedError) {
      return NextResponse.json({ error: "Первичная настройка уже завершена. Войдите в админ-панель." }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Администратор с таким email уже существует." }, { status: 409 });
    }
    throw error;
  }
}
