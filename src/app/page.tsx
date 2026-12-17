import { getActiveSession } from "@/lib/auth";
import { computeHomeSummary } from "@/lib/insights";
import { TodayView } from "@/components/TodayView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { user } = await getActiveSession();
  const summary = await computeHomeSummary(user.id);

  return (
    <TodayView
      key={user.id}
      displayName={user.displayName}
      initialTrend={summary.trend}
      initialAvgMood={summary.averageMood}
      initialStreak={summary.streak}
      initialPracticeCount={summary.practiceCount}
      initialRecentCheckIns={summary.recentCheckIns}
      latestJournal={summary.latestJournal}
      checkedInToday={summary.checkedInToday}
    />
  );
}
