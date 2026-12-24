import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/customer-session";

export async function GET() {
  const session = await getCustomerSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Требуется вход администратора." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const admin = await prisma.customerUser.findUnique({
    where: { id: session.customerId, role: "ADMIN" },
    select: { email: true, displayName: true },
  });
  if (!admin) {
    return NextResponse.json({ error: "Учётная запись не найдена или доступ отозван." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json({ admin }, { headers: { "Cache-Control": "no-store" } });
}
