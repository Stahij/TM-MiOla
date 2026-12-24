import { NextResponse } from "next/server";
import { z } from "zod";
import { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { hasSameOriginRequest } from "@/lib/request-security";

type Context = { params: Promise<{ id: string }> };

const input = z.object({
  status: z.nativeEnum(OrderStatus),
  note: z.string().trim().max(500).optional(),
});

const transitions: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["READY_FOR_SHIPMENT", "CANCELLED"],
  READY_FOR_SHIPMENT: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

const statusNotes: Record<OrderStatus, string> = {
  PLACED: "Заказ принят.",
  CONFIRMED: "Заказ подтверждён мастерской.",
  IN_PROGRESS: "Заказ передан в работу.",
  READY_FOR_SHIPMENT: "Заказ подготовлен к отправке.",
  SHIPPED: "Заказ отправлен покупателю.",
  DELIVERED: "Заказ доставлен покупателю.",
  COMPLETED: "Заказ завершён.",
  CANCELLED: "Заказ отменён.",
};

export async function PATCH(request: Request, context: Context) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  }
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный статус или комментарий." }, { status: 400 });
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.customerOrder.findUnique({ where: { id } });
      if (!current) throw new Error("ORDER_NOT_FOUND");
      if (current.status === parsed.data.status) return current;
      if (!transitions[current.status].includes(parsed.data.status)) {
        throw new Error("INVALID_ORDER_TRANSITION");
      }

      const deliveryStatus = parsed.data.status === "SHIPPED"
        ? "SHIPPED"
        : parsed.data.status === "DELIVERED" ? "DELIVERED" : undefined;

      const changed = await tx.customerOrder.updateMany({
        where: { id, status: current.status },
        data: {
          status: parsed.data.status,
          ...(deliveryStatus ? { deliveryStatus } : {}),
        },
      });
      if (changed.count !== 1) throw new Error("ORDER_CONFLICT");

      await tx.orderStatusEvent.create({
        data: {
          orderId: id,
          status: parsed.data.status,
          note: parsed.data.note || statusNotes[parsed.data.status],
        },
      });

      return tx.customerOrder.findUniqueOrThrow({ where: { id } });
    });

    return NextResponse.json({ order: updated }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "ORDER_NOT_FOUND") {
      return NextResponse.json({ error: "Заказ не найден." }, { status: 404 });
    }
    if (code === "INVALID_ORDER_TRANSITION") {
      return NextResponse.json({ error: "Такой переход статуса недопустим. Проверьте текущий этап заказа." }, { status: 409 });
    }
    if (code === "ORDER_CONFLICT") {
      return NextResponse.json({ error: "Заказ изменился в другом запросе. Обновите список." }, { status: 409 });
    }
    throw error;
  }
}
