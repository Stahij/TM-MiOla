import { NextResponse } from "next/server";
import { destroyAdminSession } from "@/lib/session";
import { hasSameOriginRequest } from "@/lib/request-security";

export async function POST(request: Request) {
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }
  await destroyAdminSession();
  return NextResponse.json({ ok: true });
}
