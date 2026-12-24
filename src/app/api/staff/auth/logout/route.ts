import { NextResponse } from "next/server";
import { hasSameOriginRequest } from "@/lib/request-security";
import { destroyStaffSession } from "@/lib/staff-session";
import { prisma } from "@/lib/prisma";
import { getStaffSession } from "@/lib/staff-session";

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }
  const staff = await getStaffSession();
  await destroyStaffSession();
  if (staff) {
    await prisma.staffAuthAudit.create({
      data: {
        actorStaffId: staff.staffId,
        action: "STAFF_LOGOUT",
        outcome: "SUCCESS",
        ipAddress: request.headers.get("cf-connecting-ip")
          || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
          || null,
        userAgent: request.headers.get("user-agent"),
      },
    });
  }
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
