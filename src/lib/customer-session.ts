import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getStaffSession } from "@/lib/staff-session";
import type { StaffPermission } from "@prisma/client";

const COOKIE_NAME = "miola_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function createCustomerSession(customerId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.customerSession.create({ data: { customerId, tokenHash: digest(token), expiresAt } });
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", expires: expiresAt,
  });
}

export async function getCustomerSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await prisma.customerSession.findUnique({
    where: { tokenHash: digest(token) },
    include: { customer: { select: { id: true, email: true, displayName: true, phone: true, status: true, role: true } } },
  });
  if (!session || session.expiresAt <= new Date() || session.customer.status !== "ACTIVE") {
    if (session) await prisma.customerSession.delete({ where: { id: session.id } }).catch(() => undefined);
    jar.delete(COOKIE_NAME);
    return null;
  }
  return {
    customerId: session.customer.id, email: session.customer.email,
    displayName: session.customer.displayName, phone: session.customer.phone,
    role: session.customer.role,
  };
}

export async function destroyCustomerSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) await prisma.customerSession.deleteMany({ where: { tokenHash: digest(token) } });
  jar.delete(COOKIE_NAME);
}

export async function getAdminSession(requiredPermission?: StaffPermission) {
  const staff = await getStaffSession();
  if (staff) {
    if (!requiredPermission) return null;
    if (!staff.isSuperAdmin) {
      const grant = await prisma.staffPermissionGrant.findUnique({
        where: { staffId_permission: { staffId: staff.staffId, permission: requiredPermission } },
        select: { staffId: true },
      });
      if (!grant) return null;
    }
    return { adminId: staff.staffId, isStaff: true, isSuperAdmin: staff.isSuperAdmin };
  }
  const session = await getCustomerSession();
  if (!session || session.role !== "ADMIN") return null;
  return { adminId: session.customerId, isStaff: false, isSuperAdmin: true };
}
