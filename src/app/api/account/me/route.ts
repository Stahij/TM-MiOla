import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/customer-session";

export async function GET() {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ error: "Требуется вход в аккаунт." }, { status: 401 });

  const customer = await prisma.customerUser.findUnique({
    where: { id: session.customerId },
    select: {
      id: true,
      email: true,
      displayName: true,
      phone: true,
      role: true,
      createdAt: true,
      orders: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          deliveryMethod: true,
          totalMinor: true,
          deliveryCostPending: true,
          currency: true,
          createdAt: true,
          items: { select: { productName: true, quantity: true, unitPriceMinor: true } },
        },
      },
    },
  });

  if (!customer) return NextResponse.json({ error: "Аккаунт не найден." }, { status: 404 });
  return NextResponse.json({ customer });
}
