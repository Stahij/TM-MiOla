import { hasSameOriginRequest } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";

const input = z.object({
  paymentMethod: z.enum(["BANK_CARD", "SBP", "KASPI", "ERIP", "E_WALLET", "CASH_ON_DELIVERY", "BANK_TRANSFER"]),
  deliveryMethod: z.enum(["RUSSIAN_POST", "CDEK", "COURIER", "PICKUP_POINT", "SELF_PICKUP", "KAZPOST", "BELPOCHTA", "OTHER"]),
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  country: z.string().trim().min(2).max(100).optional().or(z.literal("")),
  region: z.string().trim().max(100).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(100).optional().or(z.literal("")),
  postalCode: z.string().trim().max(24).optional().or(z.literal("")),
  addressLine1: z.string().trim().max(240).optional().or(z.literal("")),
  addressLine2: z.string().trim().max(240).optional().or(z.literal("")),
  comment: z.string().trim().max(2000).optional().or(z.literal("")),
}).superRefine((value, ctx) => {
  if (value.deliveryMethod !== "SELF_PICKUP") {
    if (!value.country) ctx.addIssue({ code: "custom", path: ["country"], message: "Укажите страну." });
    if (!value.city) ctx.addIssue({ code: "custom", path: ["city"], message: "Укажите город." });
    if (!value.addressLine1 || value.addressLine1.length < 4) {
      ctx.addIssue({ code: "custom", path: ["addressLine1"], message: "Укажите адрес доставки." });
    }
  }
});

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Для оформления заказа необходимо войти в аккаунт." }, { status: 401 });

  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Проверьте контактные данные и адрес доставки." }, { status: 400 });

  const cart = await getOrCreateCart(customer.customerId);

  try {
    const order = await prisma.$transaction(async (tx) => {
      const cartItems = await tx.cartItem.findMany({
        where: { cartId: cart.id },
        include: { product: true },
      });
      if (cartItems.length === 0) throw new Error("CART_EMPTY");

      const invalid = cartItems.find(({ product, quantity }) =>
        product.status !== "PUBLISHED" || (!product.madeToOrder && product.stock < quantity)
      );
      if (invalid) throw new Error("CART_STOCK_CHANGED");

      const currencies = new Set(cartItems.map(({ product }) => product.currency));
      if (currencies.size !== 1) throw new Error("MIXED_CURRENCY");

      for (const item of cartItems) {
        if (!item.product.madeToOrder) {
          const updated = await tx.product.updateMany({
            where: { id: item.productId, status: "PUBLISHED", stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (updated.count !== 1) throw new Error("CART_STOCK_CHANGED");
        }
      }

      const currency = cartItems[0].product.currency;
      const subtotalMinor = cartItems.reduce((sum, item) => sum + item.product.priceMinor * item.quantity, 0);
      const deliveryCostPending = parsed.data.deliveryMethod !== "SELF_PICKUP";
      const orderNumber = "MIO-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + randomBytes(3).toString("hex").toUpperCase();

      const created = await tx.customerOrder.create({
        data: {
          orderNumber,
          customerId: customer.customerId,
          paymentMethod: parsed.data.paymentMethod,
          deliveryMethod: parsed.data.deliveryMethod,
          currency,
          subtotalMinor,
          deliveryMinor: 0,
          deliveryCostPending,
          totalMinor: subtotalMinor,
          recipientName: parsed.data.recipientName,
          customerEmail: customer.email,
          customerPhone: parsed.data.phone || customer.phone || null,
          country: parsed.data.country || null,
          region: parsed.data.region || null,
          city: parsed.data.city || null,
          postalCode: parsed.data.postalCode || null,
          addressLine1: parsed.data.addressLine1 || null,
          addressLine2: parsed.data.addressLine2 || null,
          customerComment: parsed.data.comment || null,
          items: {
            create: cartItems.map(({ product, quantity }) => ({
              productId: product.id,
              productName: product.name,
              productSlug: product.slug,
              unitPriceMinor: product.priceMinor,
              quantity,
              currency: product.currency,
            })),
          },
          statusHistory: {
            create: { status: "PLACED", note: "Заказ оформлен покупателем." },
          },
          payments: {
            create: {
              method: parsed.data.paymentMethod,
              status: "UNPAID",
              amountMinor: subtotalMinor,
              currency,
            },
          },
        },
        include: { items: true },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return created;
    });

    return NextResponse.json({
      order,
      message: order.deliveryCostPending
        ? "Заказ принят. Стоимость доставки и окончательная сумма будут подтверждены мастерской."
        : "Заказ принят. Мастерская свяжется с вами для подтверждения.",
    }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "CART_EMPTY") return NextResponse.json({ error: "Корзина пуста." }, { status: 409 });
    if (code === "CART_STOCK_CHANGED") return NextResponse.json({ error: "Остатки изменились. Обновите корзину и проверьте количество." }, { status: 409 });
    if (code === "MIXED_CURRENCY") return NextResponse.json({ error: "Нельзя объединить товары с разными валютами в одном заказе." }, { status: 409 });
    throw error;
  }
}
