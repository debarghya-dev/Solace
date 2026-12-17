import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { computeInsights } from "@/lib/insights";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user } = await getActiveSession();
    const url = new URL(req.url);
    const days = Number(url.searchParams.get("days") ?? "14");
    const insights = await computeInsights(user.id, days);
    return NextResponse.json(insights);
  } catch (err) {
    console.error("GET /api/insights failed:", err);
    return NextResponse.json({ error: "Could not load insights." }, { status: 500 });
  }
}
