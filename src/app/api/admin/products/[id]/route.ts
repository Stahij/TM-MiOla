import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/session";
import { productInput } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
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
export async function DELETE(_request: Request, context: Context) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const { id } = await context.params;
  await prisma.product.delete({ where: { id } }).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return;
    throw error;
  });
  return NextResponse.json({ ok: true });
}
