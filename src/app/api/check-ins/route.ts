import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { moodCheckIns } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { generateCheckInReflection } from "@/lib/ai-engine";
import { getMoodOption } from "@/lib/constants";
import { calculateStreak } from "@/lib/utils";

export const dynamic = "force-dynamic";

const createCheckInSchema = z.object({
  moodScore: z.number().int().min(1).max(5),
  energyLevel: z.number().int().min(1).max(5).default(3),
  sleepHours: z.number().min(0).max(16).nullable().optional(),
  emotions: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
  note: z.string().trim().max(1000).default(""),
});

export async function GET(req: Request) {
  try {
    const { user } = await getActiveSession();
    const url = new URL(req.url);
    const limitParam = Number(url.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(limitParam)
      ? Math.max(1, Math.min(100, Math.floor(limitParam)))
      : 30;

    const rows = await db
      .select()
      .from(moodCheckIns)
      .where(eq(moodCheckIns.userId, user.id))
      .orderBy(desc(moodCheckIns.createdAt))
      .limit(limit);

    const streak = calculateStreak(rows.map((r) => r.createdAt));

    return NextResponse.json({
      checkIns: rows,
      streak,
    });
  } catch (err) {
    console.error("GET /api/check-ins failed:", err);
    return NextResponse.json({ error: "Could not load check-ins." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await getActiveSession();
    const body = await req.json().catch(() => null);
    const parsed = createCheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid check-in payload." },
        { status: 400 }
      );
    }

    const { moodScore, energyLevel, sleepHours, emotions, note } = parsed.data;
    const moodOption = getMoodOption(moodScore);
    const { reflection, suggestedExercise, crisisFlagged } =
      await generateCheckInReflection({
        moodScore,
        energyLevel,
        sleepHours: sleepHours ?? null,
        emotions,
        note,
      });

    const [created] = await db
      .insert(moodCheckIns)
      .values({
        userId: user.id,
        moodScore,
        moodLabel: moodOption.label,
        energyLevel,
        sleepHours: sleepHours ?? null,
        emotions,
        note,
        aiReflection: reflection,
        suggestedExercise,
        crisisFlagged,
      })
      .returning();

    return NextResponse.json({ checkIn: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/check-ins failed:", err);
    return NextResponse.json({ error: "Could not save check-in." }, { status: 500 });
  }
}
