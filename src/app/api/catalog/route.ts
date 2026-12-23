import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export async function GET() {
  const products = await prisma.product.findMany({ where: { status: "PUBLISHED", OR: [{ stock: { gt: 0 } }, { madeToOrder: true }] }, include: { images: { orderBy: { position: "asc" } } }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ products: products.map(({ stock, ...product }) => product) }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
}
