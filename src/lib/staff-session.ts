import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const COOKIE_NAME = "miola_staff_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function createStaffSession(staffId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.staffSession.create({
    data: { staffId, tokenHash: digest(token), expiresAt },
  });
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getStaffSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.staffSession.findUnique({
    where: { tokenHash: digest(token) },
    include: { staff: { select: { id: true, displayName: true, login: true, status: true, isSuperAdmin: true } } },
  });

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    session.staff.status !== "ACTIVE"
  ) {
    if (session) {
      await prisma.staffSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    jar.delete(COOKIE_NAME);
    return null;
  }

  return {
    staffId: session.staff.id,
    displayName: session.staff.displayName,
    login: session.staff.login,
    isSuperAdmin: session.staff.isSuperAdmin,
  };
}

export async function destroyStaffSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) {
    await prisma.staffSession.updateMany({
      where: { tokenHash: digest(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  jar.delete(COOKIE_NAME);
}
