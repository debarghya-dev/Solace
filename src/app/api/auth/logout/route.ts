import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await clearSessionCookie(req);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/auth/logout failed:", err);
    return NextResponse.json({ error: "Could not sign out." }, { status: 500 });
  }
}
