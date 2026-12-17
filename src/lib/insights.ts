import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  exerciseSessions,
  journalEntries,
  messages,
  moodCheckIns,
  wellnessScreenings,
} from "@/db/schema";
import { getMoodOption } from "@/lib/constants";
import { calculateStreak, formatShortDate, toDayKey } from "@/lib/utils";

export interface DailyTrendPoint {
  dayKey: string;
  label: string;
  mood: number | null;
  energy: number | null;
  sleep: number | null;
  moodLabel: string | null;
  emotions: string[];
  count: number;
}

export interface InsightsPayload {
  days: number;
  kpis: {
    averageMood: number | null;
    moodDelta: number | null;
    averageEnergy: number | null;
    averageSleep: number | null;
    streak: number;
    checkInCount: number;
    mindfulMinutes: number;
    practiceCount: number;
    journalCount: number;
    reframedCount: number;
  };
  trend: DailyTrendPoint[];
  emotionCounts: { emotion: string; count: number; tone: "warm" | "calm" | "neutral" }[];
  sleepBuckets: { bucket: string; avgMood: number; count: number }[];
  distortionCounts: { name: string; count: number }[];
  practiceBreakdown: { category: string; label: string; count: number; minutes: number }[];
  synthesis: {
    headline: string;
    observations: string[];
    suggestions: string[];
  };
  recentCheckIns: {
    id: string;
    moodScore: number;
    moodLabel: string;
    energyLevel: number;
    sleepHours: number | null;
    emotions: string[];
    note: string;
    createdAt: string;
  }[];
  screenings: {
    id: string;
    phq1: number;
    phq2: number;
    gad1: number;
    gad2: number;
    phqTotal: number;
    gadTotal: number;
    summaryNote: string;
    createdAt: string;
  }[];
}

const CALM_EMOTIONS = new Set(["Calm", "Focused", "Grateful", "Hopeful"]);
const WARM_EMOTIONS = new Set([
  "Anxious",
  "Overwhelmed",
  "Lonely",
  "Self-critical",
  "Restless",
  "Tired",
]);

export async function computeInsights(
  userId: string,
  daysInput = 14
): Promise<InsightsPayload> {
  const days = daysInput === 7 || daysInput === 30 ? daysInput : 14;
  const now = new Date();
  const startOfWindow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1), 0, 0, 0)
  );
  const startOfPrior = new Date(startOfWindow.getTime() - days * 86400000);

  const [allCheckIns, recentExercises, userJournals, convMessages, screenings] =
    await Promise.all([
      db
        .select({
          id: moodCheckIns.id,
          moodScore: moodCheckIns.moodScore,
          moodLabel: moodCheckIns.moodLabel,
          energyLevel: moodCheckIns.energyLevel,
          sleepHours: moodCheckIns.sleepHours,
          emotions: moodCheckIns.emotions,
          note: moodCheckIns.note,
          createdAt: moodCheckIns.createdAt,
        })
        .from(moodCheckIns)
        .where(eq(moodCheckIns.userId, userId))
        .orderBy(desc(moodCheckIns.createdAt))
        .limit(180),
      db
        .select({
          category: exerciseSessions.category,
          durationSeconds: exerciseSessions.durationSeconds,
          moodBefore: exerciseSessions.moodBefore,
          moodAfter: exerciseSessions.moodAfter,
        })
        .from(exerciseSessions)
        .where(
          and(
            eq(exerciseSessions.userId, userId),
            gte(exerciseSessions.completedAt, startOfWindow)
          )
        ),
      db
        .select({
          cognitiveDistortions: journalEntries.cognitiveDistortions,
          hasReframe: sql<boolean>`${journalEntries.aiReframe} is not null`,
        })
        .from(journalEntries)
        .where(eq(journalEntries.userId, userId))
        .orderBy(desc(journalEntries.createdAt))
        .limit(60),
      db
        .select({
          cognitiveDistortions: messages.cognitiveDistortions,
        })
        .from(messages)
        .innerJoin(conversations, eq(messages.conversationId, conversations.id))
        .where(and(eq(conversations.userId, userId), eq(messages.role, "user")))
        .limit(100),
      db
        .select({
          id: wellnessScreenings.id,
          phq1: wellnessScreenings.phq1,
          phq2: wellnessScreenings.phq2,
          gad1: wellnessScreenings.gad1,
          gad2: wellnessScreenings.gad2,
          phqTotal: wellnessScreenings.phqTotal,
          gadTotal: wellnessScreenings.gadTotal,
          summaryNote: wellnessScreenings.summaryNote,
          createdAt: wellnessScreenings.createdAt,
        })
        .from(wellnessScreenings)
        .where(eq(wellnessScreenings.userId, userId))
        .orderBy(desc(wellnessScreenings.createdAt))
        .limit(8),
    ]);

  const windowCheckIns = allCheckIns.filter((c) => c.createdAt >= startOfWindow);
  const priorCheckIns = allCheckIns.filter(
    (c) => c.createdAt >= startOfPrior && c.createdAt < startOfWindow
  );

  const avg = (nums: number[]) =>
    nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)) : null;

  const averageMood = avg(windowCheckIns.map((c) => c.moodScore));
  const priorMood = avg(priorCheckIns.map((c) => c.moodScore));
  const moodDelta =
    averageMood !== null && priorMood !== null
      ? Number((averageMood - priorMood).toFixed(1))
      : null;
  const averageEnergy = avg(windowCheckIns.map((c) => c.energyLevel));
  const sleepValues = windowCheckIns
    .map((c) => c.sleepHours)
    .filter((v): v is number => typeof v === "number");
  const averageSleep = avg(sleepValues);
  const streak = calculateStreak(allCheckIns.map((c) => c.createdAt));

  // Build day-by-day trend
  const byDay = new Map<string, typeof windowCheckIns>();
  for (const c of windowCheckIns) {
    const key = toDayKey(c.createdAt);
    const list = byDay.get(key) ?? [];
    list.push(c);
    byDay.set(key, list);
  }

  const trend: DailyTrendPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i, 12, 0, 0)
    );
    const key = toDayKey(d);
    const items = byDay.get(key) ?? [];
    const mood = avg(items.map((x) => x.moodScore));
    const energy = avg(items.map((x) => x.energyLevel));
    const sleeps = items
      .map((x) => x.sleepHours)
      .filter((v): v is number => typeof v === "number");
    const sleep = avg(sleeps);
    const emotions = Array.from(new Set(items.flatMap((x) => x.emotions))).slice(0, 3);
    trend.push({
      dayKey: key,
      label: formatShortDate(d),
      mood,
      energy,
      sleep,
      moodLabel: mood !== null ? getMoodOption(mood).label : null,
      emotions,
      count: items.length,
    });
  }

  // Emotion counts
  const emotionMap = new Map<string, number>();
  for (const c of windowCheckIns) {
    for (const e of c.emotions) {
      emotionMap.set(e, (emotionMap.get(e) ?? 0) + 1);
    }
  }
  const emotionCounts = Array.from(emotionMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([emotion, count]) => ({
      emotion,
      count,
      tone: (CALM_EMOTIONS.has(emotion)
        ? "calm"
        : WARM_EMOTIONS.has(emotion)
          ? "warm"
          : "neutral") as "warm" | "calm" | "neutral",
    }));

  // Sleep vs mood buckets
  const bucketDefs = [
    { bucket: "< 6h", test: (h: number) => h < 6 },
    { bucket: "6–6.9h", test: (h: number) => h >= 6 && h < 7 },
    { bucket: "7–7.9h", test: (h: number) => h >= 7 && h < 8 },
    { bucket: "8h+", test: (h: number) => h >= 8 },
  ];
  const sleepBuckets = bucketDefs.map(({ bucket, test }) => {
    const matching = windowCheckIns.filter(
      (c) => typeof c.sleepHours === "number" && test(c.sleepHours)
    );
    return {
      bucket,
      avgMood: avg(matching.map((m) => m.moodScore)) ?? 0,
      count: matching.length,
    };
  });

  // Cognitive distortions from journals + recent user messages
  const distortionMap = new Map<string, number>();
  for (const j of userJournals) {
    for (const d of j.cognitiveDistortions ?? []) {
      distortionMap.set(d, (distortionMap.get(d) ?? 0) + 1);
    }
  }
  for (const m of convMessages) {
    for (const d of m.cognitiveDistortions ?? []) {
      distortionMap.set(d, (distortionMap.get(d) ?? 0) + 1);
    }
  }
  const distortionCounts = Array.from(distortionMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  // Practices
  const totalSeconds = recentExercises.reduce((acc, s) => acc + s.durationSeconds, 0);
  const mindfulMinutes = Math.max(
    recentExercises.length > 0 ? 1 : 0,
    Math.round(totalSeconds / 60)
  );
  const catLabels: Record<string, string> = {
    breathing: "Breathing",
    grounding: "Grounding",
    rest: "Rest & Body",
  };
  const practiceBreakdown = ["breathing", "grounding", "rest"].map((category) => {
    const items = recentExercises.filter((e) => e.category === category);
    return {
      category,
      label: catLabels[category],
      count: items.length,
      minutes: Math.round(items.reduce((a, b) => a + b.durationSeconds, 0) / 60),
    };
  });

  // Data-driven narrative synthesis
  const observations: string[] = [];
  const suggestions: string[] = [];
  let headline = "Start logging check-ins to uncover your personal rhythm.";

  if (windowCheckIns.length > 0 && averageMood !== null) {
    const moodWord = getMoodOption(averageMood).label.toLowerCase();
    if (moodDelta !== null && moodDelta >= 0.3) {
      headline = `Your mood is gently trending upward (+${moodDelta} vs. the prior ${days} days).`;
    } else if (moodDelta !== null && moodDelta <= -0.3) {
      headline = `This stretch has felt a bit heavier (${moodDelta} vs. the prior ${days} days)—extra gentleness counts.`;
    } else {
      headline = `Over the past ${days} days, your emotional baseline averaged ${averageMood}/5 (${moodWord}).`;
    }

    const lowSleep = windowCheckIns.filter(
      (c) => typeof c.sleepHours === "number" && c.sleepHours < 6.5
    );
    const goodSleep = windowCheckIns.filter(
      (c) => typeof c.sleepHours === "number" && c.sleepHours >= 7
    );
    const lowSleepAvg = avg(lowSleep.map((c) => c.moodScore));
    const goodSleepAvg = avg(goodSleep.map((c) => c.moodScore));
    if (lowSleepAvg !== null && goodSleepAvg !== null && goodSleepAvg - lowSleepAvg >= 0.4) {
      observations.push(
        `Rest shows a clear lift: on days with 7+ hours of sleep your mood averaged ${goodSleepAvg}/5, compared with ${lowSleepAvg}/5 after shorter nights.`
      );
      suggestions.push(
        "Protect a 15-minute screen-free buffer tonight and pair it with 4-7-8 Restful Breath when sleep dips below 6.5 hours."
      );
    } else if (averageSleep !== null) {
      observations.push(
        `You averaged ${averageSleep} hours of sleep across ${sleepValues.length} logged check-ins.`
      );
    }

    if (emotionCounts.length > 0) {
      const topTwo = emotionCounts
        .slice(0, 2)
        .map((e) => `${e.emotion} (${e.count}×)`)
        .join(" and ");
      observations.push(`Your most frequently named feelings in this window were ${topTwo}.`);
    }

    if (distortionCounts.length > 0) {
      observations.push(
        `Across your journal and chats, ${distortionCounts[0].name} surfaced most often (${distortionCounts[0].count}×)—a helpful cue to pause and ask for a fuller perspective.`
      );
      suggestions.push(
        `When ${distortionCounts[0].name.toLowerCase()} appears, open a quick Thought Record in Journal to test one balanced alternative.`
      );
    }

    if (recentExercises.length > 0) {
      const withDelta = recentExercises.filter(
        (e) => typeof e.moodBefore === "number" && typeof e.moodAfter === "number"
      );
      if (withDelta.length > 0) {
        const avgLift = (
          withDelta.reduce((sum, e) => sum + ((e.moodAfter ?? 0) - (e.moodBefore ?? 0)), 0) /
          withDelta.length
        ).toFixed(1);
        observations.push(
          `You completed ${recentExercises.length} guided ${
            recentExercises.length === 1 ? "practice" : "practices"
          } (${mindfulMinutes} min total), with an average calm shift of +${avgLift} points afterward.`
        );
      } else {
        observations.push(
          `You set aside ${mindfulMinutes} mindful minutes across ${recentExercises.length} guided practices.`
        );
      }
    } else {
      suggestions.push(
        "Try one 60-second Physiological Sigh or 2-minute Box Breathing session the next time tension climbs."
      );
    }

    if (suggestions.length < 2) {
      suggestions.push(
        "Consider downloading your Care Summary before your next check-in with a counselor, doctor, or trusted friend."
      );
    }
  } else {
    observations.push(
      "Once you save a few daily mood check-ins, Solace maps how sleep, energy, emotions, and coping exercises move together."
    );
    suggestions.push(
      "Record your first quick check-in on the Today page—it takes under 20 seconds."
    );
  }

  return {
    days,
    kpis: {
      averageMood,
      moodDelta,
      averageEnergy,
      averageSleep,
      streak,
      checkInCount: windowCheckIns.length,
      mindfulMinutes,
      practiceCount: recentExercises.length,
      journalCount: userJournals.length,
      reframedCount: userJournals.filter((j) => j.hasReframe).length,
    },
    trend,
    emotionCounts,
    sleepBuckets,
    distortionCounts,
    practiceBreakdown,
    synthesis: {
      headline,
      observations,
      suggestions: suggestions.slice(0, 3),
    },
    recentCheckIns: allCheckIns.slice(0, 12).map((c) => ({
      id: c.id,
      moodScore: c.moodScore,
      moodLabel: c.moodLabel,
      energyLevel: c.energyLevel,
      sleepHours: c.sleepHours,
      emotions: c.emotions,
      note: c.note,
      createdAt: c.createdAt.toISOString(),
    })),
    screenings: screenings.map((s) => ({
      id: s.id,
      phq1: s.phq1,
      phq2: s.phq2,
      gad1: s.gad1,
      gad2: s.gad2,
      phqTotal: s.phqTotal,
      gadTotal: s.gadTotal,
      summaryNote: s.summaryNote,
      createdAt: s.createdAt.toISOString(),
    })),
  };
}

export async function computeHomeSummary(userId: string) {
  const now = new Date();
  const startOf7d = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6, 0, 0, 0)
  );

  const [checkInRows, journalRows, practiceCountRows] = await Promise.all([
    db
      .select({
        id: moodCheckIns.id,
        moodScore: moodCheckIns.moodScore,
        moodLabel: moodCheckIns.moodLabel,
        energyLevel: moodCheckIns.energyLevel,
        sleepHours: moodCheckIns.sleepHours,
        emotions: moodCheckIns.emotions,
        note: moodCheckIns.note,
        aiReflection: moodCheckIns.aiReflection,
        suggestedExercise: moodCheckIns.suggestedExercise,
        crisisFlagged: moodCheckIns.crisisFlagged,
        createdAt: moodCheckIns.createdAt,
      })
      .from(moodCheckIns)
      .where(eq(moodCheckIns.userId, userId))
      .orderBy(desc(moodCheckIns.createdAt))
      .limit(120),
    db
      .select({
        id: journalEntries.id,
        title: journalEntries.title,
        content: sql<string>`left(${journalEntries.content}, 360)`,
        moodTag: journalEntries.moodTag,
        hasReframe: sql<boolean>`${journalEntries.aiReframe} is not null`,
        cognitiveDistortions: journalEntries.cognitiveDistortions,
        createdAt: journalEntries.createdAt,
      })
      .from(journalEntries)
      .where(eq(journalEntries.userId, userId))
      .orderBy(desc(journalEntries.createdAt))
      .limit(1),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(exerciseSessions)
      .where(eq(exerciseSessions.userId, userId)),
  ]);

  const avg = (nums: number[]) =>
    nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)) : null;

  const windowCheckIns = checkInRows.filter((c) => c.createdAt >= startOf7d);
  const byDay = new Map<string, typeof windowCheckIns>();
  for (const c of windowCheckIns) {
    const key = toDayKey(c.createdAt);
    const list = byDay.get(key) ?? [];
    list.push(c);
    byDay.set(key, list);
  }

  const trend: DailyTrendPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i, 12, 0, 0)
    );
    const key = toDayKey(d);
    const items = byDay.get(key) ?? [];
    const mood = avg(items.map((x) => x.moodScore));
    const energy = avg(items.map((x) => x.energyLevel));
    const sleeps = items
      .map((x) => x.sleepHours)
      .filter((v): v is number => typeof v === "number");
    trend.push({
      dayKey: key,
      label: formatShortDate(d),
      mood,
      energy,
      sleep: avg(sleeps),
      moodLabel: mood !== null ? getMoodOption(mood).label : null,
      emotions: Array.from(new Set(items.flatMap((x) => x.emotions))).slice(0, 3),
      count: items.length,
    });
  }

  const recentRows = checkInRows.slice(0, 5);
  const todayKey = toDayKey(now);
  const checkedInToday = recentRows.some((r) => toDayKey(r.createdAt) === todayKey);
  const latest = journalRows[0];

  return {
    trend,
    averageMood: avg(windowCheckIns.map((c) => c.moodScore)),
    streak: calculateStreak(checkInRows.map((c) => c.createdAt)),
    practiceCount: practiceCountRows[0]?.count ?? 0,
    checkedInToday,
    recentCheckIns: recentRows.map((r) => ({
      id: r.id,
      moodScore: r.moodScore,
      moodLabel: r.moodLabel,
      energyLevel: r.energyLevel,
      sleepHours: r.sleepHours,
      emotions: r.emotions,
      note: r.note,
      aiReflection: r.aiReflection,
      suggestedExercise: r.suggestedExercise,
      crisisFlagged: r.crisisFlagged,
      createdAt: r.createdAt.toISOString(),
    })),
    latestJournal: latest
      ? {
          id: latest.id,
          title: latest.title,
          content: latest.content,
          moodTag: latest.moodTag,
          hasReframe: Boolean(latest.hasReframe),
          topDistortion: latest.cognitiveDistortions[0] ?? null,
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
  };
}

export function formatCareSummaryMarkdown(
  displayName: string,
  insights: InsightsPayload
): string {
  const generated = new Date().toISOString().slice(0, 10);
  const latestScreening = insights.screenings[0];

  const lines: string[] = [
    `# Solace · Personal Wellness & Care Summary`,
    `Prepared for: ${displayName}`,
    `Generated: ${generated} · Window: Last ${insights.days} days`,
    ``,
    `> Note: This summary compiles self-reported reflections from Solace for personal awareness or discussion with a licensed healthcare provider. It is not a clinical diagnosis.`,
    ``,
    `## Snapshot`,
    `- **Check-ins logged:** ${insights.kpis.checkInCount} (current streak: ${insights.kpis.streak} days)`,
    `- **Average mood:** ${insights.kpis.averageMood !== null ? `${insights.kpis.averageMood} / 5` : "No data"}${
      insights.kpis.moodDelta !== null
        ? ` (${insights.kpis.moodDelta >= 0 ? "+" : ""}${insights.kpis.moodDelta} vs prior period)`
        : ""
    }`,
    `- **Average energy:** ${insights.kpis.averageEnergy !== null ? `${insights.kpis.averageEnergy} / 5` : "No data"}`,
    `- **Average sleep:** ${insights.kpis.averageSleep !== null ? `${insights.kpis.averageSleep} hrs` : "No data"}`,
    `- **Guided practices completed:** ${insights.kpis.practiceCount} (${insights.kpis.mindfulMinutes} mindful minutes)`,
    `- **Journal entries:** ${insights.kpis.journalCount} (${insights.kpis.reframedCount} with CBT reframes)`,
    ``,
    `## Most Frequent Emotions`,
    ...(insights.emotionCounts.length
      ? insights.emotionCounts.map((e) => `- ${e.emotion}: ${e.count}`)
      : ["- None logged in this window."]),
    ``,
    `## Recurring Thought Patterns (CBT)`,
    ...(insights.distortionCounts.length
      ? insights.distortionCounts.map((d) => `- ${d.name}: ${d.count} reflection(s)`)
      : ["- No recurring patterns flagged."]),
    ``,
    `## Brief Wellness Pulse (PHQ-2 / GAD-2, Non-Diagnostic)`,
    ...(latestScreening
      ? [
          `- **Most recent (${latestScreening.createdAt.slice(0, 10)}):** PHQ-2 = ${latestScreening.phqTotal}/6 · GAD-2 = ${latestScreening.gadTotal}/6`,
          `- ${latestScreening.summaryNote}`,
        ]
      : ["- No PHQ-2 / GAD-2 check completed yet."]),
    ``,
    `## Pattern Observations`,
    `- **${insights.synthesis.headline}**`,
    ...insights.synthesis.observations.map((o) => `- ${o}`),
    ``,
    `## Recent Check-In Notes`,
    ...(insights.recentCheckIns.slice(0, 7).length
      ? insights.recentCheckIns.slice(0, 7).map(
          (c) =>
            `- **${c.createdAt.slice(0, 10)}** — ${c.moodLabel} (${c.moodScore}/5), Energy ${c.energyLevel}/5${
              c.sleepHours ? `, Sleep ${c.sleepHours}h` : ""
            }${c.emotions.length ? ` [${c.emotions.join(", ")}]` : ""}${
              c.note ? `: "${c.note}"` : ""
            }`
        )
      : ["- No recent check-ins."]),
    ``,
    `---`,
    `If you ever need immediate crisis support: Call or text **988** (US/Canada), text **HOME** to **741741**, or visit https://findahelpline.com.`,
  ];

  return lines.join("\n");
}
