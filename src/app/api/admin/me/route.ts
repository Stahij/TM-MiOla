import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { getStaffSession } from "@/lib/staff-session";

export async function GET() {
  const access = await getAdminSession("DASHBOARD_READ");
  if (!access) return NextResponse.json({ error: "Недостаточно прав для просмотра профиля администратора." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (access.isStaff) {
    const staff = await getStaffSession();
    if (!staff || staff.staffId !== access.adminId) return NextResponse.json({ error: "Учётная запись не найдена или доступ отозван." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ admin: { displayName: staff.displayName, login: staff.login, accountType: "STAFF", isSuperAdmin: staff.isSuperAdmin } }, { headers: { "Cache-Control": "no-store" } });
  }
  const admin = await prisma.customerUser.findUnique({ where: { id: access.adminId, role: "ADMIN" }, select: { email: true, displayName: true } });
  if (!admin) return NextResponse.json({ error: "Учётная запись не найдена или доступ отозван." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ admin: { ...admin, accountType: "LEGACY_ADMIN", isSuperAdmin: true } }, { headers: { "Cache-Control": "no-store" } });
}
