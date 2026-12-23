import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/session";
import { productInput } from "@/lib/validation";

export async function GET() {
  if (!(await getAdminSession())) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const products = await prisma.product.findMany({ include: { images: { orderBy: { position: "asc" } } }, orderBy: { updatedAt: "desc" } });
  return NextResponse.json({ products });
}

export async function POST(request: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const parsed = productInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некорректные данные товара.", details: parsed.error.flatten() }, { status: 400 });
  try {
    const product = await prisma.product.create({ data: parsed.data });
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Такой URL товара уже используется." }, { status: 409 });
    }
    throw error;
  }
}
