import { NextResponse } from "next/server";
import { z } from "zod";
import { StaffPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireStaffOwner } from "@/lib/staff-management";
import { resolveStaffAuthPolicy } from "@/lib/staff-auth-policy";

const updateInput = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  status: z.enum(["ACTIVE", "BLOCKED", "DISABLED"]).optional(),
  permissions: z.array(z.enum(StaffPermission)).max(Object.values(StaffPermission).length).optional(),
  requireLoginOverride: z.boolean().nullable().optional(),
  requirePinOverride: z.boolean().nullable().optional(),
  requireTotpOverride: z.boolean().nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "Передайте хотя бы одно поле.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const owner = await requireStaffOwner(request);
  if (owner.response) return owner.response;

  const { id } = await context.params;
  const parsed = updateInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные параметры сотрудника.", details: parsed.error.flatten() }, { status: 400 });
  }

  const current = await prisma.staffAccount.findUnique({
    where: { id },
    include: { permissions: { select: { permission: true } } },
  });
  if (!current || current.isSuperAdmin) {
    return NextResponse.json({ error: "Сотрудник не найден или недоступен для изменения." }, { status: 404 });
  }

  const nextOverrides = {
    requireLoginOverride: parsed.data.requireLoginOverride === undefined ? current.requireLoginOverride : parsed.data.requireLoginOverride,
    requirePinOverride: parsed.data.requirePinOverride === undefined ? current.requirePinOverride : parsed.data.requirePinOverride,
    requireTotpOverride: parsed.data.requireTotpOverride === undefined ? current.requireTotpOverride : parsed.data.requireTotpOverride,
  };
  const defaults = await prisma.staffAuthPolicy.findUnique({ where: { id: "global" } });
  const resolved = resolveStaffAuthPolicy({
    requireLogin: defaults?.requireLogin ?? true,
    requirePin: defaults?.requirePin ?? true,
    requireTotp: defaults?.requireTotp ?? true,
  }, nextOverrides, false);

  const data = {
    ...(parsed.data.displayName !== undefined ? { displayName: parsed.data.displayName } : {}),
    ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    ...nextOverrides,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const staff = await tx.staffAccount.update({
      where: { id },
      data,
      select: {
        id: true, login: true, displayName: true, status: true,
        requireLoginOverride: true, requirePinOverride: true, requireTotpOverride: true,
      },
    });
    if (parsed.data.permissions !== undefined) {
      await tx.staffPermissionGrant.deleteMany({ where: { staffId: id } });
      if (parsed.data.permissions.length) {
        await tx.staffPermissionGrant.createMany({
          data: parsed.data.permissions.map((permission) => ({
            staffId: id, permission, grantedBy: owner.session!.adminId,
          })),
        });
      }
    }
    if (parsed.data.status && parsed.data.status !== "ACTIVE") {
      await tx.staffSession.updateMany({
        where: { staffId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await tx.staffAuthAudit.create({
      data: {
        actorStaffId: owner.session!.adminId,
        targetStaffId: id,
        action: "STAFF_UPDATED",
        outcome: "SUCCESS",
        ipAddress: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
        userAgent: request.headers.get("user-agent"),
        details: {
          changedFields: Object.keys(parsed.data),
          permissions: parsed.data.permissions,
          resolvedPolicy: {
            requireLogin: resolved.requireLogin,
            requirePin: resolved.requirePin,
            requireTotp: resolved.requireTotp,
          },
        },
      },
    });
    return staff;
  });

  return NextResponse.json({
    staff: updated,
    permissions: parsed.data.permissions ?? current.permissions.map((grant) => grant.permission),
    authPolicy: resolved,
  }, { headers: { "Cache-Control": "no-store" } });
}
