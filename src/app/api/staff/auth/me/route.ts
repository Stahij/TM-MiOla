import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/staff-session";

export async function GET() {
  const staff = await getStaffSession();
  if (!staff) {
    return NextResponse.json({ error: "Требуется вход сотрудника." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return NextResponse.json({ staff }, { headers: { "Cache-Control": "no-store" } });
}
