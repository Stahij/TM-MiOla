import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/session";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    const adminCount = await prisma.adminUser.count();
    const setupToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
    return NextResponse.json({
      error: "Требуется вход.",
      setupRequired: adminCount === 0,
      bootstrapEnabled: Boolean(setupToken && setupToken.length >= 32),
    }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const admin = await prisma.adminUser.findUnique({
    where: { id: session.adminId },
    select: { email: true, displayName: true },
  });
  if (!admin) {
    return NextResponse.json({ error: "Учётная запись не найдена." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json({ admin }, { headers: { "Cache-Control": "no-store" } });
}
