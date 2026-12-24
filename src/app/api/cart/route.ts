import { hasSameOriginRequest } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrCreateCart } from "@/lib/cart";
import { getCustomerSession } from "@/lib/customer-session";

const addItemInput = z.object({
  productId: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(50).default(1),
});

export async function GET() {
  const session = await getCustomerSession();
  const cart = await getOrCreateCart(session?.customerId);
  const items = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    include: {
      product: {
        include: { images: { orderBy: { position: "asc" } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const subtotalMinor = items.reduce((sum, item) => {
    if (item.product.status !== "PUBLISHED") return sum;
    return sum + item.product.priceMinor * item.quantity;
  }, 0);

  return NextResponse.json({
    items: items.map((item) => ({
      id: item.id,
      quantity: item.quantity,
      product: item.product,
      unavailable: item.product.status !== "PUBLISHED" || (!item.product.madeToOrder && item.product.stock < item.quantity),
    })),
    subtotalMinor,
    currency: items[0]?.product.currency ?? "RUB",
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const parsed = addItemInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некорректный товар или количество." }, { status: 400 });

  const product = await prisma.product.findUnique({ where: { id: parsed.data.productId } });
  if (!product || product.status !== "PUBLISHED") {
    return NextResponse.json({ error: "Это изделие сейчас недоступно." }, { status: 404 });
  }
  if (!product.madeToOrder && product.stock < 1) {
    return NextResponse.json({ error: "Изделие закончилось." }, { status: 409 });
  }

  const session = await getCustomerSession();
  const cart = await getOrCreateCart(session?.customerId);
  const current = await prisma.cartItem.findUnique({
    where: { cartId_productId: { cartId: cart.id, productId: product.id } },
  });
  const nextQuantity = (current?.quantity ?? 0) + parsed.data.quantity;
  if (!product.madeToOrder && nextQuantity > product.stock) {
    return NextResponse.json({ error: "В корзине уже максимальное доступное количество этого изделия." }, { status: 409 });
  }

  const item = await prisma.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId: product.id } },
    update: { quantity: nextQuantity },
    create: { cartId: cart.id, productId: product.id, quantity: parsed.data.quantity },
  });
  return NextResponse.json({ item, message: "Изделие добавлено в корзину." }, { status: 201 });
}
