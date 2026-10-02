import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const cookieData = clearSessionCookie();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieData.name, cookieData.value, cookieData.options);
  return response;
}
