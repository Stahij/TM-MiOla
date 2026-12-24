import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaffOwner } from "@/lib/staff-management";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const owner = await requireStaffOwner(request);
  if (owner.response) return owner.response;

  const { id } = await context.params;
  const staff = await prisma.staffAccount.findUnique({
    where: { id },
    select: { id: true, login: true, isSuperAdmin: true, status: true },
  });
  if (!staff || staff.isSuperAdmin) {
    return NextResponse.json({ error: "Сотрудник не найден или недоступен для сброса." }, { status: 404 });
  }

  const temporaryPin = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const pinHash = await bcrypt.hash(temporaryPin, 12);
  const now = new Date();
  const ipAddress = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || null;

  await prisma.$transaction(async (tx) => {
    await tx.staffAccount.update({
      where: { id },
      data: { pinHash },
    });
    await tx.staffSession.updateMany({
      where: { staffId: id, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.staffAuthAudit.create({
      data: {
        actorStaffId: owner.session!.adminId,
        targetStaffId: id,
        action: "STAFF_PIN_RESET",
        outcome: "SUCCESS",
        ipAddress,
        userAgent: request.headers.get("user-agent"),
        details: { login: staff.login, previousStatus: staff.status, sessionsRevoked: true },
      },
    });
  });

  return NextResponse.json({
    temporaryPin,
    message: "PIN заменён. Передайте его сотруднику по защищённому каналу. Старые сессии отозваны.",
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
