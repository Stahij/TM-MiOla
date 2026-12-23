import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/session";
export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  const admin = await prisma.adminUser.findUnique({ where: { id: session.adminId }, select: { email: true, displayName: true } });
  if (!admin) return NextResponse.json({ error: "Учётная запись не найдена." }, { status: 401 });
  return NextResponse.json({ admin });
}
