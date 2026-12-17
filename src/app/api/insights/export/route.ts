import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { computeInsights, formatCareSummaryMarkdown } from "@/lib/insights";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user } = await getActiveSession();
    const url = new URL(req.url);
    const days = Number(url.searchParams.get("days") ?? "14");
    const insights = await computeInsights(user.id, days);
    const markdown = formatCareSummaryMarkdown(user.displayName, insights);
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="solace-care-summary-${dateStamp}.md"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/insights/export failed:", err);
    return NextResponse.json({ error: "Could not export summary." }, { status: 500 });
  }
}
