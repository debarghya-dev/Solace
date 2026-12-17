import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { wellnessScreenings } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { interpretScreening } from "@/lib/ai-engine";

export const dynamic = "force-dynamic";

const screeningSchema = z.object({
  phq1: z.number().int().min(0).max(3),
  phq2: z.number().int().min(0).max(3),
  gad1: z.number().int().min(0).max(3),
  gad2: z.number().int().min(0).max(3),
});

export async function GET() {
  try {
    const { user } = await getActiveSession();
    const rows = await db
      .select()
      .from(wellnessScreenings)
      .where(eq(wellnessScreenings.userId, user.id))
      .orderBy(desc(wellnessScreenings.createdAt))
      .limit(12);

    return NextResponse.json({ screenings: rows });
  } catch (err) {
    console.error("GET /api/screenings failed:", err);
    return NextResponse.json({ error: "Could not load wellness checks." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await getActiveSession();
    const body = await req.json().catch(() => null);
    const parsed = screeningSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please answer all four questions (0–3)." },
        { status: 400 }
      );
    }

    const { phq1, phq2, gad1, gad2 } = parsed.data;
    const phqTotal = phq1 + phq2;
    const gadTotal = gad1 + gad2;
    const summaryNote = interpretScreening(phqTotal, gadTotal);

    const [created] = await db
      .insert(wellnessScreenings)
      .values({
        userId: user.id,
        phq1,
        phq2,
        gad1,
        gad2,
        phqTotal,
        gadTotal,
        summaryNote,
      })
      .returning();

    return NextResponse.json({ screening: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/screenings failed:", err);
    return NextResponse.json({ error: "Could not save wellness check." }, { status: 500 });
  }
}
