import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { productInput } from "@/lib/validation";
import { hasSameOriginRequest } from "@/lib/request-security";

export async function GET() {
  if (!(await getAdminSession())) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const products = await prisma.product.findMany({
    include: { images: { orderBy: { position: "asc" } } },
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
    take: 200,
  });
  return NextResponse.json({ products }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });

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
