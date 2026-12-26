import { hasSameOriginRequest } from "@/lib/request-security";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";

const input = z.object({
  email: z.string().email().max(254),
  password: z.string().min(12).max(200),
  displayName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Проверьте email, имя и пароль. Пароль должен содержать не менее 12 символов." }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  try {
    const customer = await prisma.customerUser.create({
      data: {
        email,
        passwordHash,
        displayName: parsed.data.displayName,
        phone: parsed.data.phone || null,
      },
      select: { id: true, email: true, displayName: true, phone: true, role: true },
    });

    await createCustomerSession(customer.id);
    await getOrCreateCart(customer.id);
    return NextResponse.json({ customer }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });
    }
    throw error;
  }
}
