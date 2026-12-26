import { hasSameOriginRequest } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/customer-session";

const addressInput = z.object({
  label: z.string().trim().min(1).max(60).default("Основной"),
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  country: z.string().trim().min(2).max(100),
  region: z.string().trim().max(100).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().max(24).optional().or(z.literal("")),
  addressLine1: z.string().trim().min(4).max(240),
  addressLine2: z.string().trim().max(240).optional().or(z.literal("")),
  isDefault: z.boolean().default(false),
});

export async function GET() {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const addresses = await prisma.customerAddress.findMany({
    where: { customerId: session.customerId },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });
  return NextResponse.json({ addresses });
}

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const parsed = addressInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Проверьте поля адреса." }, { status: 400 });

  const data = parsed.data;
  const address = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.customerAddress.updateMany({ where: { customerId: session.customerId }, data: { isDefault: false } });
    }
    return tx.customerAddress.create({
      data: {
        ...data,
        phone: data.phone || null,
        region: data.region || null,
        postalCode: data.postalCode || null,
        addressLine2: data.addressLine2 || null,
        customerId: session.customerId,
      },
    });
  });
  return NextResponse.json({ address }, { status: 201 });
}
