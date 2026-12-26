import { hasSameOriginRequest } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrCreateCart } from "@/lib/cart";
import { getCustomerSession } from "@/lib/customer-session";

type Context = { params: Promise<{ itemId: string }> };
const quantityInput = z.object({ quantity: z.number().int().min(1).max(50) });

export async function PATCH(request: Request, context: Context) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const session = await getCustomerSession();
  const cart = await getOrCreateCart(session?.customerId);
  const { itemId } = await context.params;
  const parsed = quantityInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Количество должно быть от 1 до 50." }, { status: 400 });

  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cartId: cart.id },
    include: { product: true },
  });
  if (!item) return NextResponse.json({ error: "Позиция корзины не найдена." }, { status: 404 });
  if (item.product.status !== "PUBLISHED") return NextResponse.json({ error: "Изделие больше не доступно." }, { status: 409 });
  if (!item.product.madeToOrder && parsed.data.quantity > item.product.stock) {
    return NextResponse.json({ error: "Количество превышает остаток изделия." }, { status: 409 });
  }

  const updated = await prisma.cartItem.update({
    where: { id: item.id },
    data: { quantity: parsed.data.quantity },
  });
  return NextResponse.json({ item: updated });
}

export async function DELETE(request: Request, context: Context) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const session = await getCustomerSession();
  const cart = await getOrCreateCart(session?.customerId);
  const { itemId } = await context.params;
  await prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
  return NextResponse.json({ ok: true });
}
