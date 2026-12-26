import { hasSameOriginRequest } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { destroyCustomerSession } from "@/lib/customer-session";

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  await destroyCustomerSession();
  return NextResponse.json({ ok: true });
}
