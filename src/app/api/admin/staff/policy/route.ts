import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireStaffOwner } from "@/lib/staff-management";

const policyInput = z.object({
  requireLogin: z.literal(true),
  requirePin: z.boolean(),
  requireTotp: z.boolean(),
}).refine((value) => value.requirePin || value.requireTotp, {
  message: "Для сотрудников должен оставаться включён хотя бы один фактор: PIN или Яндекс Ключ.",
});

export async function GET() {
  const owner = await requireStaffOwner();
  if (owner.response) return owner.response;
  const policy = await prisma.staffAuthPolicy.findUnique({ where: { id: "global" } });
  return NextResponse.json({
    policy: {
      requireLogin: policy?.requireLogin ?? true,
      requirePin: policy?.requirePin ?? true,
      requireTotp: policy?.requireTotp ?? true,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const owner = await requireStaffOwner(request);
  if (owner.response) return owner.response;

  const parsed = policyInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Недопустимая политика авторизации.", details: parsed.error.flatten() }, { status: 400 });

  const policy = await prisma.$transaction(async (tx) => {
    const saved = await tx.staffAuthPolicy.upsert({
      where: { id: "global" },
      create: { id: "global", ...parsed.data, updatedByStaffId: owner.session!.adminId },
      update: { ...parsed.data, updatedByStaffId: owner.session!.adminId },
    });
    await tx.staffAuthAudit.create({
      data: {
        actorStaffId: owner.session!.adminId,
        action: "STAFF_AUTH_POLICY_UPDATED",
        outcome: "SUCCESS",
        ipAddress: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
        userAgent: request.headers.get("user-agent"),
        details: parsed.data,
      },
    });
    return saved;
  });

  return NextResponse.json({ policy: {
    requireLogin: policy.requireLogin,
    requirePin: policy.requirePin,
    requireTotp: policy.requireTotp,
  } }, { headers: { "Cache-Control": "no-store" } });
}
