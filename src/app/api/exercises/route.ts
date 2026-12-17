import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exerciseSessions } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { EXERCISES } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getActiveSession();
    const sessions = await db
      .select()
      .from(exerciseSessions)
      .where(eq(exerciseSessions.userId, user.id))
      .orderBy(desc(exerciseSessions.completedAt))
      .limit(40);

    const counts: Record<string, number> = {};
    let totalSeconds = 0;
    for (const s of sessions) {
      counts[s.exerciseSlug] = (counts[s.exerciseSlug] ?? 0) + 1;
      totalSeconds += s.durationSeconds;
    }

    return NextResponse.json({
      exercises: EXERCISES,
      sessions: sessions.slice(0, 12),
      counts,
      totalSessions: sessions.length,
      totalMinutes: Math.max(sessions.length > 0 ? 1 : 0, Math.round(totalSeconds / 60)),
    });
  } catch (err) {
    console.error("GET /api/exercises failed:", err);
    return NextResponse.json({ error: "Could not load practices." }, { status: 500 });
  }
}
