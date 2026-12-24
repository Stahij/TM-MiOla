import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";

const input = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200),
  access: z.enum(["CUSTOMER", "ADMIN"]).default("CUSTOMER"),
  access: z.enum(["CUSTOMER", "ADMIN"]).default("CUSTOMER"),
});

export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Введите корректный email и пароль." }, { status: 400 });

  const customer = await prisma.customerUser.findUnique({ where: { email: parsed.data.email.trim().toLowerCase() } });
  if (!customer || customer.status !== "ACTIVE" || !(await bcrypt.compare(parsed.data.password, customer.passwordHash))) {
    return NextResponse.json({ error: "Неверный email или пароль." }, { status: 401 });
  }

  if (parsed.data.access === "ADMIN" && customer.role !== "ADMIN") {
    return NextResponse.json({ error: "У этой учётной записи нет прав администратора." }, { status: 403 });
  }

  if (parsed.data.access === "ADMIN" && customer.role !== "ADMIN") {
    return NextResponse.json({ error: "У этой учётной записи нет прав администратора." }, { status: 403 });
  }

  await createCustomerSession(customer.id);
  await getOrCreateCart(customer.id);
  return NextResponse.json({
    customer: { id: customer.id, email: customer.email, displayName: customer.displayName, phone: customer.phone, role: customer.role },
  });
}
