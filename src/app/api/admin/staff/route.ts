import { randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { StaffPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { encryptTotpSecret } from "@/lib/staff-auth-crypto";
import { createBase32Secret, requireStaffOwner } from "@/lib/staff-management";

const createInput = z.object({
  displayName: z.string().trim().min(2).max(80),
  permissions: z.array(z.enum(StaffPermission)).max(Object.values(StaffPermission).length).default([]),
});

function generatePin() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

async function generateLogin() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const login = randomInt(0, 10_000).toString().padStart(4, "0");
    const exists = await prisma.staffAccount.findUnique({ where: { login }, select: { id: true } });
    if (!exists) return login;
  }
  throw new Error("Не удалось подобрать свободный логин сотрудника.");
}

export async function GET() {
  const owner = await requireStaffOwner();
  if (owner.response) return owner.response;

  const [staff, policy] = await Promise.all([
    prisma.staffAccount.findMany({
      where: { isSuperAdmin: false },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: {
        id: true, login: true, displayName: true, status: true, createdAt: true,
        requireLoginOverride: true, requirePinOverride: true, requireTotpOverride: true,
        totp: { select: { enabledAt: true } },
        permissions: { select: { permission: true, grantedAt: true } },
      },
    }),
    prisma.staffAuthPolicy.findUnique({ where: { id: "global" } }),
  ]);

  return NextResponse.json({
    staff,
    policy: {
      requireLogin: policy?.requireLogin ?? true,
      requirePin: policy?.requirePin ?? true,
      requireTotp: policy?.requireTotp ?? true,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const owner = await requireStaffOwner(request);
  if (owner.response) return owner.response;

  const parsed = createInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Проверьте имя сотрудника и список разрешений.", details: parsed.error.flatten() }, { status: 400 });
  }

  const login = await generateLogin();
  const pin = generatePin();
  const secret = createBase32Secret(randomBytes(20));
  const pinHash = await bcrypt.hash(pin, 12);
  const encryptedSecret = encryptTotpSecret(secret);
  const issuer = encodeURIComponent("ТМ MiOla");
  const label = encodeURIComponent(`ТМ MiOla:${login}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

  const created = await prisma.$transaction(async (tx) => {
    const staff = await tx.staffAccount.create({
      data: {
        login,
        displayName: parsed.data.displayName,
        pinHash,
        status: "ACTIVE",
        totp: { create: { encryptedSecret } },
        permissions: {
          create: parsed.data.permissions.map((permission) => ({
            permission,
            grantedBy: owner.session!.adminId,
          })),
        },
      },
      select: { id: true, login: true, displayName: true, status: true, createdAt: true },
    });
    await tx.staffAuthPolicy.upsert({
      where: { id: "global" },
      create: { id: "global", requireLogin: true, requirePin: true, requireTotp: true },
      update: {},
    });
    await tx.staffAuthAudit.create({
      data: {
        actorStaffId: owner.session!.adminId,
        targetStaffId: staff.id,
        action: "STAFF_CREATED",
        outcome: "SUCCESS",
        ipAddress: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
        userAgent: request.headers.get("user-agent"),
        details: { permissions: parsed.data.permissions },
      },
    });
    return staff;
  });

  return NextResponse.json({
    staff: created,
    credentials: { login, initialPin: pin },
    totpSetup: { secret, otpauthUri },
    warning: "PIN и секрет Яндекс Ключ показываются только при создании. Передайте их сотруднику по защищённому каналу; вход станет доступен после подтверждения TOTP.",
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
