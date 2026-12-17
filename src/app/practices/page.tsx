import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exerciseSessions } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { PracticesView } from "@/components/PracticesView";

export const dynamic = "force-dynamic";

export default async function PracticesPage({
  searchParams,
}: {
  searchParams: Promise<{ exercise?: string }>;
}) {
  const [params, { user }] = await Promise.all([searchParams, getActiveSession()]);

  const rows = await db
    .select({
      id: exerciseSessions.id,
      exerciseSlug: exerciseSessions.exerciseSlug,
      exerciseTitle: exerciseSessions.exerciseTitle,
      category: exerciseSessions.category,
      durationSeconds: exerciseSessions.durationSeconds,
      moodBefore: exerciseSessions.moodBefore,
      moodAfter: exerciseSessions.moodAfter,
      reflectionNote: exerciseSessions.reflectionNote,
      completedAt: exerciseSessions.completedAt,
    })
    .from(exerciseSessions)
    .where(eq(exerciseSessions.userId, user.id))
    .orderBy(desc(exerciseSessions.completedAt))
    .limit(50);

  const counts: Record<string, number> = {};
  let totalSeconds = 0;
  for (const r of rows) {
    counts[r.exerciseSlug] = (counts[r.exerciseSlug] ?? 0) + 1;
    totalSeconds += r.durationSeconds;
  }

  return (
    <PracticesView
      key={`${user.id}-${params.exercise ?? "default"}`}
      initialSlug={params.exercise}
      initialSessions={rows.slice(0, 12).map((r) => ({
        id: r.id,
        exerciseSlug: r.exerciseSlug,
        exerciseTitle: r.exerciseTitle,
        category: r.category,
        durationSeconds: r.durationSeconds,
        moodBefore: r.moodBefore,
        moodAfter: r.moodAfter,
        reflectionNote: r.reflectionNote,
        completedAt: r.completedAt.toISOString(),
      }))}
      initialCounts={counts}
      initialTotalSessions={rows.length}
      initialTotalMinutes={Math.max(rows.length > 0 ? 1 : 0, Math.round(totalSeconds / 60))}
    />
  );
}
