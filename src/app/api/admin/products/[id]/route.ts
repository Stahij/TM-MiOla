import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { productInput } from "@/lib/validation";
import { hasSameOriginRequest } from "@/lib/request-security";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  if (!(await getAdminSession("PRODUCTS_WRITE"))) return NextResponse.json({ error: "Недостаточно прав для изменения товаров." }, { status: 403 });
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const { id } = await context.params;
  const parsed = productInput.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return NextResponse.json({ error: "Некорректные данные товара." }, { status: 400 });
  try {
    const product = await prisma.product.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ product });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "Такой URL товара уже используется." }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Товар не найден." }, { status: 404 });
    throw error;
  }
}

export async function DELETE(request: Request, context: Context) {
  if (!(await getAdminSession("PRODUCTS_WRITE"))) return NextResponse.json({ error: "Недостаточно прав для архивации товаров." }, { status: 403 });
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const { id } = await context.params;
  const result = await prisma.product.updateMany({ where: { id }, data: { status: "ARCHIVED" } });
  if (result.count === 0) return NextResponse.json({ error: "Товар не найден." }, { status: 404 });
  return NextResponse.json({ ok: true, archived: true });
}
