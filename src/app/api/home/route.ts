import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { computeHomeSummary } from "@/lib/insights";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getActiveSession();
    const summary = await computeHomeSummary(user.id);
    return NextResponse.json(summary);
  } catch (err) {
    console.error("GET /api/home failed:", err);
    return NextResponse.json({ error: "Could not load summary." }, { status: 500 });
  }
}
