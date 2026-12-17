"use client";

import { useEffect, useState } from "react";
import {
  ClipboardCheck,
  Download,
  Flame,
  Loader2,
  Moon,
  Printer,
  Sparkles,
  Trash2,
  TrendingUp,
  Wind,
} from "lucide-react";
import type { InsightsPayload } from "@/lib/insights";
import {
  SCREENING_OPTIONS,
  SCREENING_QUESTIONS,
  getMoodOption,
} from "@/lib/constants";
import { useAppShell } from "@/components/AppShell";
import { useInsightsCharts } from "@/components/useInsightsCharts";
import {
  type DataDomain,
  getSnapshot,
  isSnapshotStale,
  markDomainsDirty,
  setSnapshot,
} from "@/lib/client-cache";
import { cn, formatDateTime, formatShortDate } from "@/lib/utils";

const INSIGHTS_DOMAINS: DataDomain[] = [
  "insights",
  "checkIns",
  "journal",
  "practices",
  "conversations",
];

interface InsightsViewProps {
  initialInsights: InsightsPayload;
}

export function InsightsView({ initialInsights }: InsightsViewProps) {
  const { session, showToast } = useAppShell();
  const userId = session.user.id;
  const charts = useInsightsCharts();

  const initialKey = `insights:${initialInsights.days}`;
  const cachedInitial = getSnapshot<InsightsPayload>(userId, initialKey)?.data ?? null;

  const [insights, setInsights] = useState<InsightsPayload>(
    () => cachedInitial ?? initialInsights
  );
  const [days, setDays] = useState<number>(initialInsights.days);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // PHQ-2 / GAD-2 screening state
  const [answers, setAnswers] = useState<{
    phq1: number;
    phq2: number;
    gad1: number;
    gad2: number;
  }>({ phq1: 0, phq2: 0, gad1: 0, gad2: 0 });
  const [submittingPulse, setSubmittingPulse] = useState(false);
  const [showPulseForm, setShowPulseForm] = useState(false);

  // Seed initial range snapshot or silently refresh if another tab mutated data
  useEffect(() => {
    const key = `insights:${initialInsights.days}`;
    if (!isSnapshotStale(userId, key, INSIGHTS_DOMAINS)) {
      if (!getSnapshot(userId, key)) {
        setSnapshot(userId, key, initialInsights, INSIGHTS_DOMAINS);
      }
      return;
    }
    let cancelled = false;
    fetch(`/api/insights?days=${initialInsights.days}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((fresh: InsightsPayload | null) => {
        if (cancelled || !fresh) return;
        setInsights(fresh);
        setSnapshot(userId, key, fresh, INSIGHTS_DOMAINS);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, initialInsights]);

  async function changeRange(nextDays: number, force = false) {
    setDays(nextDays);
    const key = `insights:${nextDays}`;
    const cached = getSnapshot<InsightsPayload>(userId, key);
    if (cached && !force) {
      setInsights(cached.data);
      if (!isSnapshotStale(userId, key, INSIGHTS_DOMAINS)) {
        return;
      }
    }
    setLoading(!cached || force);
    try {
      const res = await fetch(`/api/insights?days=${nextDays}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const fresh: InsightsPayload = await res.json();
        setInsights(fresh);
        setSnapshot(userId, key, fresh, INSIGHTS_DOMAINS);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteCheckIn(id: string) {
    if (deletingId) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/check-ins/${id}`, { method: "DELETE" });
      if (res.ok) {
        markDomainsDirty(["checkIns", "insights"]);
        showToast("Check-in removed.");
        await changeRange(days, true);
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSubmitScreening(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingPulse(true);
    try {
      const res = await fetch("/api/screenings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(answers),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.screening) {
        const nextInsights: InsightsPayload = {
          ...insights,
          screenings: [data.screening, ...insights.screenings].slice(0, 8),
        };
        setInsights(nextInsights);
        markDomainsDirty(["insights"]);
        setSnapshot(userId, `insights:${days}`, nextInsights, INSIGHTS_DOMAINS);
        setShowPulseForm(false);
        showToast("Wellness pulse saved to your summary.");
      }
    } finally {
      setSubmittingPulse(false);
    }
  }

  const { kpis, trend, emotionCounts, sleepBuckets, distortionCounts, synthesis } =
    insights;
  const hasTrendData = trend.some((t) => t.mood !== null);
  const hasSleepData = sleepBuckets.some((b) => b.count > 0);
  const latestScreening = insights.screenings[0] ?? null;
  const previewPhq = answers.phq1 + answers.phq2;
  const previewGad = answers.gad1 + answers.gad2;

  return (
    <div className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8">
      {/* Header + Range + Export */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B6E5C] sm:text-xs">
            Emotional Insights
          </p>
          <h1 className="mt-1 font-serif text-2xl font-medium tracking-tight text-[#1C2421] sm:text-3xl">
            Patterns, not judgment.
          </h1>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#5C6660] sm:text-sm">
            Notice how rest, daily mood, thought loops, and coping pauses connect—and export a summary for your care provider.
          </p>
        </div>

        <div className="no-print flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div
            role="group"
            aria-label="Date range"
            className="grid w-full grid-cols-3 rounded-full border border-[#E8E4DC] bg-white p-1 sm:flex sm:w-auto"
          >
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => changeRange(d)}
                className={cn(
                  "min-h-[34px] cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold tabular-nums transition active:scale-[0.97] sm:min-h-[30px] sm:px-3",
                  days === d
                    ? "bg-[#3B6E5C] text-white shadow-2xs"
                    : "text-[#5C6660] hover:text-[#1C2421]"
                )}
              >
                {d}d
              </button>
            ))}
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <a
              href={`/api/insights/export?days=${days}`}
              download
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1C2421] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2F3B36] active:scale-[0.98] sm:min-h-[38px] sm:flex-initial"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>Export Care Summary</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print care summary"
              className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2421] transition hover:bg-[#EFECE6] active:scale-[0.98] sm:min-h-[38px]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Calm KPI Tiles */}
      <section
        className={cn(
          "grid grid-cols-2 gap-3 transition-opacity sm:gap-4 lg:grid-cols-4",
          loading && "opacity-60"
        )}
      >
        <div className="solace-card min-w-0 rounded-2xl p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#5C6660] sm:text-xs">
            <span className="truncate">Average mood</span>
            <TrendingUp className="h-4 w-4 shrink-0 text-[#3B6E5C]" />
          </div>
          <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[#1C2421] sm:mt-2 sm:text-3xl">
            {kpis.averageMood !== null ? kpis.averageMood : "—"}
            <span className="font-sans text-sm font-normal text-[#6E7872] sm:text-base"> / 5</span>
          </p>
          <p className="mt-1 truncate text-[11px] tabular-nums text-[#5C6660] sm:text-xs">
            {kpis.moodDelta !== null
              ? `${kpis.moodDelta >= 0 ? "+" : ""}${kpis.moodDelta} vs prior ${days}d`
              : `${kpis.checkInCount} check-ins logged`}
          </p>
        </div>

        <div className="solace-card min-w-0 rounded-2xl p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#5C6660] sm:text-xs">
            <span className="truncate">Check-in streak</span>
            <Flame className="h-4 w-4 shrink-0 text-[#C97B5D]" />
          </div>
          <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[#1C2421] sm:mt-2 sm:text-3xl">
            {kpis.streak}
            <span className="font-sans text-sm font-normal text-[#6E7872] sm:text-base"> days</span>
          </p>
          <p className="mt-1 truncate text-[11px] tabular-nums text-[#5C6660] sm:text-xs">
            {kpis.checkInCount} in the last {days} days
          </p>
        </div>

        <div className="solace-card min-w-0 rounded-2xl p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#5C6660] sm:text-xs">
            <span className="truncate">Average sleep</span>
            <Moon className="h-4 w-4 shrink-0 text-[#3B6E5C]" />
          </div>
          <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[#1C2421] sm:mt-2 sm:text-3xl">
            {kpis.averageSleep !== null ? kpis.averageSleep : "—"}
            <span className="font-sans text-sm font-normal text-[#6E7872] sm:text-base"> hrs</span>
          </p>
          <p className="mt-1 truncate text-[11px] tabular-nums text-[#5C6660] sm:text-xs">
            Avg energy {kpis.averageEnergy !== null ? `${kpis.averageEnergy}/5` : "—"}
          </p>
        </div>

        <div className="solace-card min-w-0 rounded-2xl p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#5C6660] sm:text-xs">
            <span className="truncate">Mindful minutes</span>
            <Wind className="h-4 w-4 shrink-0 text-[#3B6E5C]" />
          </div>
          <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[#1C2421] sm:mt-2 sm:text-3xl">
            {kpis.mindfulMinutes}
            <span className="font-sans text-sm font-normal text-[#6E7872] sm:text-base"> min</span>
          </p>
          <p className="mt-1 truncate text-[11px] tabular-nums text-[#5C6660] sm:text-xs">
            {kpis.practiceCount} sessions · {kpis.reframedCount} reframes
          </p>
        </div>
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="solace-card min-w-0 rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
            <div>
              <h2 className="font-serif text-base font-medium text-[#1C2421] sm:text-lg">
                Mood &amp; Energy Trajectory
              </h2>
              <p className="text-xs text-[#5C6660]">
                Daily averages over the last {days} days
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#5C6660]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3B6E5C]" />
                Mood
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#C97B5D]" />
                Energy
              </span>
            </div>
          </div>

          {hasTrendData ? (
            <div className="h-[210px] w-full min-w-0 sm:h-[260px]">
              {charts ? (
                <charts.MoodEnergyChart trend={trend} />
              ) : (
                <div className="h-full w-full animate-pulse rounded-2xl bg-[#F7F5F0]" />
              )}
            </div>
          ) : (
            <div className="flex h-[200px] items-center justify-center rounded-2xl border border-dashed border-[#E0DBD0] bg-[#FAF9F6] px-4 text-center text-xs text-[#6E7872] sm:h-[240px]">
              No check-ins recorded in this window yet.
            </div>
          )}
        </div>

        <div className="solace-card min-w-0 rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-4">
          <h2 className="font-serif text-base font-medium text-[#1C2421] sm:text-lg">
            Most Named Feelings
          </h2>
          <p className="mb-3 text-xs text-[#5C6660] sm:mb-4">
            Frequency across your recent check-ins
          </p>

          {emotionCounts.length > 0 ? (
            <div className="h-[220px] w-full min-w-0 sm:h-[260px]">
              {charts ? (
                <charts.EmotionFrequencyChart emotionCounts={emotionCounts} />
              ) : (
                <div className="h-full w-full animate-pulse rounded-2xl bg-[#F7F5F0]" />
              )}
            </div>
          ) : (
            <div className="flex h-[200px] items-center justify-center rounded-2xl border border-dashed border-[#E0DBD0] bg-[#FAF9F6] px-4 text-center text-xs text-[#6E7872] sm:h-[240px]">
              Tag emotions during check-ins to see them here.
            </div>
          )}
        </div>
      </section>

      {/* AI Pattern Synthesis + Sleep Correlation */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 rounded-2xl border border-[#C5D9CE] bg-gradient-to-br from-[#EDF3EF] via-white to-[#FAF7F2] p-4 sm:rounded-3xl sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#3B6E5C] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-serif text-base font-medium text-[#1C2421] sm:text-lg">
                AI Pattern Synthesis
              </h2>
              <p className="text-[11px] text-[#5C6660]">
                Computed directly from your logged reflections
              </p>
            </div>
          </div>

          <p className="font-serif text-base leading-snug text-[#1C2421] sm:text-lg">
            {synthesis.headline}
          </p>

          <ul className="space-y-2 text-[13.5px] leading-relaxed text-[#46504A] sm:text-sm">
            {synthesis.observations.map((obs, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B6E5C]" />
                <span>{obs}</span>
              </li>
            ))}
          </ul>

          {distortionCounts.length > 0 && (
            <div className="pt-1">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9E4B3B]">
                Recurring CBT thought patterns
              </p>
              <div className="flex flex-wrap gap-1.5">
                {distortionCounts.map((d) => (
                  <span
                    key={d.name}
                    className="rounded-full border border-[#E7C7B8] bg-[#FCF6F3] px-3 py-1 text-xs font-medium tabular-nums text-[#9E4B3B]"
                  >
                    {d.name} · {d.count}×
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#DCE5DF] bg-white/90 p-3.5 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B6E5C]">
              Gentle suggestions for the days ahead
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#5C6660]">
              {synthesis.suggestions.map((sug, i) => (
                <li key={i}>• {sug}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="solace-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-5">
          <div>
            <h2 className="font-serif text-base font-medium text-[#1C2421] sm:text-lg">
              Sleep &amp; Mood Connection
            </h2>
            <p className="mb-3 text-xs text-[#5C6660] sm:mb-4">
              Average mood (1–5) grouped by prior night&apos;s sleep
            </p>

            {hasSleepData ? (
              <div className="h-[205px] w-full min-w-0 sm:h-[250px]">
                {charts ? (
                  <charts.SleepMoodChart sleepBuckets={sleepBuckets} />
                ) : (
                  <div className="h-full w-full animate-pulse rounded-2xl bg-[#F7F5F0]" />
                )}
              </div>
            ) : (
              <div className="flex h-[180px] items-center justify-center rounded-2xl border border-dashed border-[#E0DBD0] bg-[#FAF9F6] px-4 text-center text-xs text-[#6E7872]">
                Include sleep hours in check-ins to explore this link.
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#EFECE6] pt-4">
            {insights.practiceBreakdown.map((p) => (
              <div
                key={p.category}
                className="min-w-0 rounded-2xl bg-[#F7F5F0] px-2 py-2.5 text-center sm:px-3"
              >
                <p className="text-sm font-semibold tabular-nums text-[#1C2421]">
                  {p.count}×
                </p>
                <p className="truncate text-[10.5px] text-[#5C6660] sm:text-[11px]">
                  {p.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Brief Wellness Pulse (PHQ-2 & GAD-2) */}
      <section className="solace-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E6EFEA] text-[#3B6E5C]">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-medium leading-snug text-[#1C2421] sm:text-xl">
                Brief Wellness Pulse (PHQ-2 &amp; GAD-2)
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5C6660]">
                Validated 4-question reflection covering the past 2 weeks ·{" "}
                <span className="font-medium text-[#1C2421]">Non-diagnostic</span> — designed to help you track shifts and talk with a clinician.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-expanded={showPulseForm}
            onClick={() => setShowPulseForm((s) => !s)}
            className="no-print min-h-[40px] w-full shrink-0 cursor-pointer rounded-full bg-[#3B6E5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98] sm:w-auto"
          >
            {showPulseForm ? "Close check" : "Take 1-min pulse"}
          </button>
        </div>

        {showPulseForm && (
          <form
            onSubmit={handleSubmitScreening}
            className="mt-5 space-y-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 animate-solace-in sm:p-5"
          >
            <p className="text-xs font-medium text-[#5C6660]">
              Over the <span className="font-semibold text-[#1C2421]">last 2 weeks</span>, how often have you been bothered by the following?
            </p>
            <div className="space-y-4">
              {SCREENING_QUESTIONS.map((q) => (
                <div key={q.key} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#3B6E5C]">
                      {q.domain}
                    </span>
                    <span className="text-sm font-medium text-[#1C2421]">
                      {q.text}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 lg:grid-cols-4">
                    {SCREENING_OPTIONS.map((opt) => {
                      const active = answers[q.key] === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.key]: opt.value }))
                          }
                          className={cn(
                            "min-h-[42px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-medium transition active:scale-[0.98] min-[400px]:text-center",
                            active
                              ? "border-[#3B6E5C] bg-[#3B6E5C] text-white shadow-2xs"
                              : "border-[#E8E4DC] bg-white text-[#5C6660] hover:border-[#CFC8BA]"
                          )}
                        >
                          {opt.label} ({opt.value})
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-3 border-t border-[#E8E4DC] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs tabular-nums text-[#5C6660]">
                Preview:{" "}
                <span className="font-semibold text-[#1C2421]">
                  PHQ-2 {previewPhq}/6
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-[#1C2421]">
                  GAD-2 {previewGad}/6
                </span>
              </p>
              <button
                type="submit"
                disabled={submittingPulse}
                className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#1C2421] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2F3B36] active:scale-[0.98] disabled:opacity-50 sm:w-auto"
              >
                {submittingPulse && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submittingPulse ? "Saving…" : "Save wellness pulse"}
              </button>
            </div>
          </form>
        )}

        {latestScreening ? (
          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:gap-4 lg:grid-cols-12">
            <div className="grid grid-cols-2 gap-3 lg:col-span-4">
              <div
                className={cn(
                  "min-w-0 rounded-2xl border p-3.5 sm:p-4",
                  latestScreening.phqTotal >= 3
                    ? "border-[#E7C7B8] bg-[#FCF6F3]"
                    : "border-[#DCE5DF] bg-[#F2F7F4]"
                )}
              >
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C6660] sm:text-[11px]">
                  PHQ-2 Mood
                </p>
                <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#1C2421]">
                  {latestScreening.phqTotal}
                  <span className="font-sans text-sm text-[#6E7872]"> / 6</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#5C6660]">
                  {latestScreening.phqTotal >= 3 ? "Follow-up suggested" : "Lower range"}
                </p>
              </div>
              <div
                className={cn(
                  "min-w-0 rounded-2xl border p-3.5 sm:p-4",
                  latestScreening.gadTotal >= 3
                    ? "border-[#E7C7B8] bg-[#FCF6F3]"
                    : "border-[#DCE5DF] bg-[#F2F7F4]"
                )}
              >
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C6660] sm:text-[11px]">
                  GAD-2 Anxiety
                </p>
                <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#1C2421]">
                  {latestScreening.gadTotal}
                  <span className="font-sans text-sm text-[#6E7872]"> / 6</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#5C6660]">
                  {latestScreening.gadTotal >= 3 ? "Follow-up suggested" : "Lower range"}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#EFECE6] bg-[#FAF9F6] p-3.5 sm:p-4 lg:col-span-8">
              <p className="text-xs leading-relaxed text-[#46504A]">
                {latestScreening.summaryNote}
              </p>
              {insights.screenings.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E8E4DC] pt-2.5 text-[11px] tabular-nums text-[#6E7872] sm:gap-2">
                  <span>History:</span>
                  {insights.screenings.slice(0, 4).map((s) => (
                    <span
                      key={s.id}
                      suppressHydrationWarning
                      className="rounded-full border border-[#E8E4DC] bg-white px-2.5 py-0.5"
                    >
                      {formatShortDate(s.createdAt)}: PHQ {s.phqTotal} · GAD {s.gadTotal}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[#6E7872]">
            No pulse recorded yet. Take the 4-question check whenever you want a structured two-week snapshot.
          </p>
        )}
      </section>

      {/* Recent Check-In Log (Cards on mobile, Table on md+ & print) */}
      <section className="solace-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <h2 className="font-serif text-lg font-medium text-[#1C2421]">
          Check-In History
        </h2>
        {insights.recentCheckIns.length === 0 ? (
          <p className="mt-3 text-xs text-[#6E7872]">No check-ins saved yet.</p>
        ) : (
          <>
            {/* Mobile card list */}
            <div className="mt-3.5 space-y-2.5 md:hidden print:hidden">
              {insights.recentCheckIns.slice(0, 10).map((row) => {
                const opt = getMoodOption(row.moodScore);
                const isDeleting = deletingId === row.id;
                return (
                  <div
                    key={row.id}
                    className="rounded-2xl border border-[#EFECE6] bg-[#FAF9F6] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: opt.color }}
                          />
                          <span className="text-sm font-semibold text-[#1C2421]">
                            {row.moodLabel} ({row.moodScore}/5)
                          </span>
                        </div>
                        <p
                          suppressHydrationWarning
                          className="mt-0.5 text-[11px] tabular-nums text-[#6E7872]"
                        >
                          {formatDateTime(row.createdAt)} · Energy {row.energyLevel}/5
                          {row.sleepHours !== null ? ` · Sleep ${row.sleepHours}h` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDeleteCheckIn(row.id)}
                        aria-label={`Delete check-in from ${row.createdAt}`}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#6E7872] transition hover:bg-[#FBECEB] hover:text-[#9E3B33] disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    {row.emotions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {row.emotions.map((e) => (
                          <span
                            key={e}
                            className="rounded-full border border-[#E8E4DC] bg-white px-2 py-0.5 text-[11px] text-[#5C6660]"
                          >
                            {e}
                          </span>
                        ))}
                      </div>
                    )}
                    {row.note && (
                      <p className="mt-2 break-words text-xs leading-relaxed text-[#46504A]">
                        {row.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tablet / Desktop table */}
            <div className="mt-4 hidden overflow-x-auto md:block print:block">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EFECE6] text-[11px] uppercase tracking-wider text-[#6E7872]">
                    <th className="pb-2.5 pr-3 font-semibold">When</th>
                    <th className="pb-2.5 pr-3 font-semibold">Mood</th>
                    <th className="pb-2.5 pr-3 font-semibold">Energy</th>
                    <th className="pb-2.5 pr-3 font-semibold">Sleep</th>
                    <th className="pb-2.5 pr-3 font-semibold">Feelings</th>
                    <th className="pb-2.5 pr-3 font-semibold">Note</th>
                    <th className="no-print pb-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EFE9]">
                  {insights.recentCheckIns.slice(0, 10).map((row) => {
                    const opt = getMoodOption(row.moodScore);
                    const isDeleting = deletingId === row.id;
                    return (
                      <tr key={row.id} className="hover:bg-[#FAF9F6]">
                        <td
                          suppressHydrationWarning
                          className="whitespace-nowrap py-3 pr-3 tabular-nums text-[#5C6660]"
                        >
                          {formatDateTime(row.createdAt)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C2421]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: opt.color }}
                            />
                            {row.moodLabel} ({row.moodScore})
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 tabular-nums text-[#5C6660]">
                          {row.energyLevel}/5
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 tabular-nums text-[#5C6660]">
                          {row.sleepHours !== null ? `${row.sleepHours}h` : "—"}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {row.emotions.slice(0, 2).map((e) => (
                              <span
                                key={e}
                                className="rounded-full bg-[#EFECE6] px-2 py-0.5 text-[11px] text-[#5C6660]"
                              >
                                {e}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="max-w-[200px] truncate py-3 pr-3 text-[#5C6660] lg:max-w-[280px]">
                          {row.note || "—"}
                        </td>
                        <td className="no-print py-3 text-right">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteCheckIn(row.id)}
                            aria-label={`Delete check-in from ${row.createdAt}`}
                            className="cursor-pointer rounded-lg p-1.5 text-[#6E7872] transition hover:bg-[#FBECEB] hover:text-[#9E3B33] disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
