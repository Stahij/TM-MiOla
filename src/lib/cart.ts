import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const COOKIE_NAME = "miola_guest_cart";
const COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function getOrCreateCart(customerId?: string) {
  const jar = await cookies();

  if (customerId) {
    let cart = await prisma.cart.findUnique({ where: { customerId } });
    const guestToken = jar.get(COOKIE_NAME)?.value;
    const guestCart = guestToken
      ? await prisma.cart.findUnique({ where: { guestTokenHash: digest(guestToken) }, include: { items: true } })
      : null;

    if (!cart && guestCart) {
      cart = await prisma.cart.update({
        where: { id: guestCart.id },
        data: { customerId, guestTokenHash: null },
      });
    } else if (cart && guestCart && cart.id !== guestCart.id) {
      await prisma.$transaction(async (tx) => {
        for (const item of guestCart.items) {
          await tx.cartItem.upsert({
            where: { cartId_productId: { cartId: cart!.id, productId: item.productId } },
            update: { quantity: { increment: item.quantity } },
            create: { cartId: cart!.id, productId: item.productId, quantity: item.quantity },
          });
        }
        await tx.cart.delete({ where: { id: guestCart.id } });
      });
    }

    if (guestToken) jar.delete(COOKIE_NAME);
    if (!cart) cart = await prisma.cart.create({ data: { customerId } });
    return cart;
  }

  let token = jar.get(COOKIE_NAME)?.value;
  if (!token) {
    token = randomBytes(32).toString("base64url");
    jar.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_TTL_SECONDS,
    });
  }

  return prisma.cart.upsert({
    where: { guestTokenHash: digest(token) },
    update: {},
    create: { guestTokenHash: digest(token) },
  });
}
