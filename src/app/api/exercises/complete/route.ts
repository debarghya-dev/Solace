import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { exerciseSessions } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { getExerciseBySlug } from "@/lib/constants";

export const dynamic = "force-dynamic";

const completeSchema = z.object({
  exerciseSlug: z.string().trim().min(1).max(64),
  durationSeconds: z.number().int().min(10).max(3600),
  moodBefore: z.number().int().min(1).max(5).nullable().optional(),
  moodAfter: z.number().int().min(1).max(5).nullable().optional(),
  reflectionNote: z.string().trim().max(500).default(""),
});

export async function POST(req: Request) {
  try {
    const { user } = await getActiveSession();
    const body = await req.json().catch(() => null);
    const parsed = completeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid session payload." },
        { status: 400 }
      );
    }

    const exercise = getExerciseBySlug(parsed.data.exerciseSlug);
    if (!exercise) {
      return NextResponse.json({ error: "Unknown practice." }, { status: 404 });
    }

    const [created] = await db
      .insert(exerciseSessions)
      .values({
        userId: user.id,
        exerciseSlug: exercise.slug,
        exerciseTitle: exercise.title,
        category: exercise.category,
        durationSeconds: parsed.data.durationSeconds,
        moodBefore: parsed.data.moodBefore ?? null,
        moodAfter: parsed.data.moodAfter ?? null,
        reflectionNote: parsed.data.reflectionNote,
      })
      .returning();

    return NextResponse.json({ session: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/exercises/complete failed:", err);
    return NextResponse.json({ error: "Could not log practice session." }, { status: 500 });
  }
}
