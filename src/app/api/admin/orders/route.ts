import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { OrderStatus } from "@prisma/client";

const orderStatuses = new Set<string>(Object.values(OrderStatus));

export async function GET(request: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  }

  const url = new URL(request.url);
  const requestedStatus = url.searchParams.get("status");
  if (requestedStatus && requestedStatus !== "ALL" && !orderStatuses.has(requestedStatus)) {
    return NextResponse.json({ error: "Неизвестный статус заказа." }, { status: 400 });
  }

  const orders = await prisma.customerOrder.findMany({
    where: requestedStatus && requestedStatus !== "ALL"
      ? { status: requestedStatus as OrderStatus }
      : undefined,
    include: {
      items: { orderBy: { productName: "asc" } },
      statusHistory: { orderBy: { createdAt: "desc" }, take: 8 },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ orders }, {
    headers: { "Cache-Control": "no-store" },
  });
}
