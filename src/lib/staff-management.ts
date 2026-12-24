import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/customer-session";
import { hasSameOriginRequest } from "@/lib/request-security";
import { prisma } from "@/lib/prisma";

export async function requireStaffOwner(request?: Request) {
  if (request && !hasSameOriginRequest(request)) {
    return { response: NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 }) };
  }
  const session = await getAdminSession("DASHBOARD_READ");
  if (!session || !session.isSuperAdmin) {
    return { response: NextResponse.json({ error: "Управление сотрудниками доступно только владельцу." }, { status: 403 }) };
  }
  return { session };
}

export function createBase32Secret(bytes: Buffer): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  let result = "";
  for (let offset = 0; offset < bits.length; offset += 5) {
    result += alphabet[Number.parseInt(bits.slice(offset, offset + 5).padEnd(5, "0"), 2)];
  }
  return result;
}
