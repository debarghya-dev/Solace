import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { getActiveEngineInfo } from "@/lib/ai-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getActiveSession();
    return NextResponse.json({
      ...session,
      engine: getActiveEngineInfo(),
    });
  } catch (err) {
    console.error("GET /api/auth/me failed:", err);
    return NextResponse.json({ error: "Unable to load session." }, { status: 500 });
  }
}
