"use client";

import type { DailyTrendPoint } from "@/lib/insights";
import { useInsightsCharts } from "@/components/useInsightsCharts";

interface MoodSparklineProps {
  data: DailyTrendPoint[];
}

export function MoodSparkline({ data }: MoodSparklineProps) {
  const charts = useInsightsCharts();
  const hasAny = data.some((d) => d.mood !== null);

  if (!hasAny) {
    return (
      <div className="flex h-[128px] items-center justify-center rounded-2xl border border-dashed border-[#E0DBD0] bg-[#FAF9F6] px-4 text-center text-xs text-[#6E7872]">
        Save your first check-in to see your 7-day emotional rhythm take shape.
      </div>
    );
  }

  return (
    <div className="h-[136px] w-full min-w-0 sm:h-[144px] md:h-[196px] lg:h-[144px]">
      {charts ? (
        <charts.MoodSparklineChart data={data} />
      ) : (
        <div className="h-full w-full animate-pulse rounded-2xl bg-[#F7F5F0]" />
      )}
    </div>
  );
}
