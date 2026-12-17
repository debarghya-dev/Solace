"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Check,
  Flame,
  Loader2,
  MessageCircleHeart,
  Moon,
  Sparkles,
  Wind,
  Zap,
} from "lucide-react";
import {
  EMOTION_TAGS,
  EXERCISES,
  MOOD_OPTIONS,
  SLEEP_OPTIONS,
  getExerciseBySlug,
  getMoodOption,
} from "@/lib/constants";
import type { DailyTrendPoint } from "@/lib/insights";
import { MoodGlyph } from "@/components/SolaceLogo";
import { MoodSparkline } from "@/components/MoodSparkline";
import { CrisisSupportCard } from "@/components/CrisisSupportCard";
import { useAppShell } from "@/components/AppShell";
import {
  type DataDomain,
  getSnapshot,
  isSnapshotStale,
  markDomainsDirty,
  setSnapshot,
} from "@/lib/client-cache";
import { cn, formatFullDate, formatRelativeTime, getGreeting } from "@/lib/utils";

const HOME_DOMAINS: DataDomain[] = ["checkIns", "journal", "practices"];

interface HomeSnapshot {
  trend: DailyTrendPoint[];
  averageMood: number | null;
  streak: number;
  practiceCount: number;
  recentCheckIns: SerializedCheckIn[];
  latestJournal: LatestJournalPreview | null;
  checkedInToday: boolean;
}

export interface SerializedCheckIn {
  id: string;
  moodScore: number;
  moodLabel: string;
  energyLevel: number;
  sleepHours: number | null;
  emotions: string[];
  note: string;
  aiReflection: string;
  suggestedExercise: string | null;
  crisisFlagged: boolean;
  createdAt: string;
}

export interface LatestJournalPreview {
  id: string;
  title: string;
  content: string;
  moodTag: string;
  hasReframe: boolean;
  topDistortion: string | null;
  createdAt: string;
}

interface TodayViewProps {
  displayName: string;
  initialTrend: DailyTrendPoint[];
  initialAvgMood: number | null;
  initialStreak: number;
  initialPracticeCount: number;
  initialRecentCheckIns: SerializedCheckIn[];
  latestJournal: LatestJournalPreview | null;
  checkedInToday: boolean;
}

const QUICK_STARTERS = [
  {
    label: "Untangle a racing thought",
    prompt: "I keep worrying about something coming up and can't stop replaying the worst case.",
    mode: "cbt",
  },
  {
    label: "Decompress after a long day",
    prompt: "I'm feeling stretched thin today and could use a quiet place to unpack it.",
    mode: "listen",
  },
  {
    label: "Steady a tight chest",
    prompt: "Everything feels noisy right now and my chest feels tight. Can you help me ground?",
    mode: "ground",
  },
];

const ENERGY_LABELS: Record<number, string> = {
  1: "Depleted",
  2: "Low",
  3: "Moderate",
  4: "Good",
  5: "High",
};

const emptySubscribe = () => () => {};

export function TodayView({
  displayName,
  initialTrend,
  initialAvgMood,
  initialStreak,
  initialPracticeCount,
  initialRecentCheckIns,
  latestJournal,
  checkedInToday,
}: TodayViewProps) {
  const router = useRouter();
  const { session, openCrisisDrawer, showToast } = useAppShell();
  const userId = session.user.id;
  const cachedHome = getSnapshot<HomeSnapshot>(userId, "home")?.data ?? null;

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const greeting = isClient ? getGreeting(new Date().getHours()) : "Welcome back";
  const dateLabel = isClient ? formatFullDate(new Date()) : "";

  const [moodScore, setMoodScore] = useState<number>(4);
  const [energyLevel, setEnergyLevel] = useState<number>(3);
  const [sleepHours, setSleepHours] = useState<number | null>(7);
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedReflection, setSavedReflection] = useState<SerializedCheckIn | null>(
    null
  );

  const [trend, setTrend] = useState(() => cachedHome?.trend ?? initialTrend);
  const [avgMood, setAvgMood] = useState(
    () => (cachedHome ? cachedHome.averageMood : initialAvgMood)
  );
  const [streak, setStreak] = useState(() => cachedHome?.streak ?? initialStreak);
  const [practiceCount, setPracticeCount] = useState(
    () => cachedHome?.practiceCount ?? initialPracticeCount
  );
  const [recentCheckIns, setRecentCheckIns] = useState(
    () => cachedHome?.recentCheckIns ?? initialRecentCheckIns
  );
  const [journalPreview, setJournalPreview] = useState<LatestJournalPreview | null>(
    () => (cachedHome ? cachedHome.latestJournal : latestJournal)
  );
  const [hasToday, setHasToday] = useState(
    () => cachedHome?.checkedInToday ?? checkedInToday
  );

  // Silently sync if another tab (Journal, Practices, Insights) mutated data
  useEffect(() => {
    if (!isSnapshotStale(userId, "home", HOME_DOMAINS)) return;
    let cancelled = false;
    fetch("/api/home", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HomeSnapshot | null) => {
        if (cancelled || !data) return;
        setTrend(data.trend);
        setAvgMood(data.averageMood);
        setStreak(data.streak);
        setPracticeCount(data.practiceCount);
        setRecentCheckIns(data.recentCheckIns);
        setJournalPreview(data.latestJournal);
        setHasToday(data.checkedInToday);
        setSnapshot(userId, "home", data, HOME_DOMAINS);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const moodBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const reflectionRef = useRef<HTMLDivElement | null>(null);

  const firstName = displayName.split(/\s+/)[0] || "Friend";
  const latest = recentCheckIns[0] ?? null;
  const activeMood = getMoodOption(moodScore);
  const recommendedExercise =
    getExerciseBySlug(savedReflection?.suggestedExercise ?? latest?.suggestedExercise) ??
    EXERCISES[0];

  function handleMoodKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (idx + 1) % MOOD_OPTIONS.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (idx - 1 + MOOD_OPTIONS.length) % MOOD_OPTIONS.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setMoodScore(MOOD_OPTIONS[nextIdx].score);
      moodBtnRefs.current[nextIdx]?.focus();
    }
  }

  function toggleEmotion(tag: string) {
    if (selectedEmotions.includes(tag)) {
      setSelectedEmotions((prev) => prev.filter((t) => t !== tag));
      return;
    }
    if (selectedEmotions.length >= 4) {
      showToast("Up to 4 feelings selected — tap one to swap.");
      return;
    }
    setSelectedEmotions((prev) => [...prev, tag]);
  }

  async function handleSaveCheckIn(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/check-ins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moodScore,
          energyLevel,
          sleepHours,
          emotions: selectedEmotions,
          note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save your check-in.");
        return;
      }

      const created: SerializedCheckIn = data.checkIn;
      const nextRecent = [created, ...recentCheckIns].slice(0, 5);
      setSavedReflection(created);
      setRecentCheckIns(nextRecent);
      setHasToday(true);
      setNote("");
      setSelectedEmotions([]);
      markDomainsDirty(["checkIns", "insights"]);
      setSnapshot<HomeSnapshot>(
        userId,
        "home",
        {
          trend,
          averageMood: avgMood,
          streak,
          practiceCount,
          recentCheckIns: nextRecent,
          latestJournal: journalPreview,
          checkedInToday: true,
        },
        HOME_DOMAINS
      );

      requestAnimationFrame(() => {
        reflectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      });

      showToast(`Check-in saved · ${created.moodLabel} (${created.moodScore}/5)`);

      // Refresh 7-day trend and KPIs in the background without delaying the button
      fetch("/api/home", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((summary: HomeSnapshot | null) => {
          if (!summary) return;
          setTrend(summary.trend);
          setAvgMood(summary.averageMood);
          setStreak(summary.streak);
          setPracticeCount(summary.practiceCount);
          setRecentCheckIns(summary.recentCheckIns);
          setJournalPreview(summary.latestJournal);
          setHasToday(summary.checkedInToday);
          setSnapshot(userId, "home", summary, HOME_DOMAINS);
        })
        .catch(() => {});
    } catch {
      setError("Network error while saving. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const companionPromptLine = latest
    ? latest.moodScore <= 2
      ? `You last checked in feeling ${latest.moodLabel.toLowerCase()}. Want a calm, unhurried space to talk it through?`
      : latest.emotions[0]
        ? `Noticing "${latest.emotions[0].toLowerCase()}" in your latest check-in. I'm here to listen, reframe, or help you ground.`
        : "I'm here whenever you want to untangle a thought, vent safely, or pause for a breath."
    : "Start a quiet, judgment-free conversation tailored to listening, CBT reframing, or grounding.";

  const sleepDisplay =
    sleepHours === null ? "Skip" : sleepHours >= 9 ? "9h+" : `${sleepHours}h`;

  return (
    <div className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-5 lg:px-8">
      {/* Editorial Sanctuary Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#F2EFE9] shadow-[0_2px_16px_rgba(28,36,33,0.04)] sm:rounded-3xl">
        <img
          src="/images/sanctuary-hero.webp"
          alt="Sunlit warm plaster wall with gentle olive branch shadows and a matte sage ceramic vase"
          width={1600}
          height={900}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[right_58%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#F7F5F0]/96 via-[#F7F5F0]/90 to-[#F7F5F0]/76 sm:via-[#F7F5F0]/86 sm:to-[#F7F5F0]/45 md:via-[#F7F5F0]/84 md:to-[#F7F5F0]/18 lg:to-transparent"
        />
        <div className="relative z-10 flex flex-col justify-between gap-3.5 px-4 py-5 sm:gap-4 sm:px-8 sm:py-7 md:max-w-[72%] lg:max-w-[66%] lg:px-9">
          <div>
            <p
              suppressHydrationWarning
              className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B6E5C] sm:text-xs"
            >
              {dateLabel || "Your Daily Sanctuary"}
            </p>
            <h1
              suppressHydrationWarning
              className="mt-1 font-serif text-[1.7rem] font-medium leading-[1.15] tracking-tight text-[#1C2421] sm:mt-1.5 sm:text-3xl lg:text-[2.35rem] lg:leading-[1.12]"
            >
              {greeting}, {firstName}.
            </h1>
            <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#46504A] sm:text-[15px]">
              Take one unhurried breath. Check in with how you feel, reflect with Solace, or step into a brief grounding reset.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <Link
              href="/insights"
              prefetch={true}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E0DBD0] bg-white/92 px-3 py-1 text-[11px] font-medium text-[#1C2421] backdrop-blur-xs transition hover:border-[#3B6E5C]/40 active:scale-[0.97] sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#3B6E5C]" />
              <span className="text-[#5C6660]">7-day avg</span>
              <span className="font-semibold tabular-nums">
                {avgMood !== null ? `${avgMood}/5` : "—"}
              </span>
            </Link>
            <Link
              href="/insights"
              prefetch={true}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E0DBD0] bg-white/92 px-3 py-1 text-[11px] font-medium text-[#1C2421] backdrop-blur-xs transition hover:border-[#C97B5D]/50 active:scale-[0.97] sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              <Flame className="h-3.5 w-3.5 shrink-0 text-[#C97B5D]" />
              <span className="font-semibold tabular-nums">{streak}</span>
              <span className="text-[#5C6660]">day streak</span>
            </Link>
            <Link
              href="/practices"
              prefetch={true}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E0DBD0] bg-white/92 px-3 py-1 text-[11px] font-medium text-[#1C2421] backdrop-blur-xs transition hover:border-[#3B6E5C]/40 active:scale-[0.97] sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              <Wind className="h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
              <span className="font-semibold tabular-nums">{practiceCount}</span>
              <span className="text-[#5C6660]">
                {practiceCount === 1 ? "practice" : "practices"}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Primary 12-column Bento Grid */}
      <section className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Daily Mood Check-In (7 cols) */}
        <div className="solace-card flex min-w-0 flex-col justify-between rounded-2xl p-3.5 min-[360px]:p-4 sm:rounded-3xl sm:p-6 lg:col-span-7 lg:p-7">
          <form onSubmit={handleSaveCheckIn} className="space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-serif text-lg font-medium leading-snug text-[#1C2421] sm:text-xl">
                  How are you feeling right now?
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6660]">
                  Moods shift across the day — capture this moment as it is.
                </p>
              </div>
              {hasToday && latest && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#E6EFEA] px-2.5 py-1 text-[11px] font-semibold text-[#3B6E5C] sm:px-3">
                  <Check className="h-3 w-3 shrink-0" />
                  Logged today · {latest.moodLabel}
                </span>
              )}
            </div>

            {/* 5 tactile, keyboard- and touch-responsive mood buttons */}
            <div>
              <div
                role="radiogroup"
                aria-label="Mood score"
                className="grid grid-cols-5 gap-1 min-[360px]:gap-1.5 sm:gap-2.5 lg:gap-3"
              >
                {MOOD_OPTIONS.map((option, idx) => {
                  const selected = moodScore === option.score;
                  return (
                    <button
                      key={option.score}
                      ref={(el) => {
                        moodBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setMoodScore(option.score)}
                      onKeyDown={(e) => handleMoodKeyDown(e, idx)}
                      style={
                        selected
                          ? {
                              backgroundColor: option.bgTint,
                              borderColor: option.color,
                              color: option.color,
                            }
                          : undefined
                      }
                      className={cn(
                        "group flex min-h-[64px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-0.5 py-2.5 text-center transition-all duration-150 active:scale-95 min-[360px]:min-h-[68px] min-[360px]:px-1 sm:min-h-[78px] sm:gap-1.5 sm:rounded-2xl sm:px-2 sm:py-3",
                        selected
                          ? "-translate-y-0.5 shadow-sm ring-1 ring-inset ring-current/25"
                          : "border-[#E8E4DC] bg-[#FAF9F6] text-[#5C6660] hover:border-[#CFC8BA] hover:bg-[#F3F0EA] hover:text-[#1C2421]"
                      )}
                    >
                      <MoodGlyph
                        score={option.score}
                        className={cn(
                          "h-5 w-5 shrink-0 transition-transform duration-150 min-[360px]:h-6 min-[360px]:w-6 sm:h-7 sm:w-7",
                          selected ? "scale-110" : "group-hover:scale-105"
                        )}
                      />
                      <span className="max-w-full whitespace-nowrap text-[10px] font-semibold leading-tight tracking-[-0.015em] min-[360px]:text-[11px] min-[360px]:tracking-normal sm:text-xs">
                        {option.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p
                aria-live="polite"
                className="mt-2 flex items-center gap-1.5 text-[11px] text-[#5C6660] sm:text-xs"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full transition-colors"
                  style={{ backgroundColor: activeMood.color }}
                />
                <span>
                  <span className="font-semibold text-[#1C2421]">
                    {activeMood.label}
                  </span>{" "}
                  — {activeMood.description}
                </span>
              </p>
            </div>

            {/* Energy + Sleep responsive row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              <div className="min-w-0 rounded-2xl bg-[#F7F5F0] px-3 py-2.5 sm:px-3.5">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#1C2421]">
                    <Zap className="h-3.5 w-3.5 shrink-0 text-[#C97B5D]" />
                    Energy
                  </span>
                  <span className="truncate tabular-nums text-[#5C6660]">
                    {energyLevel}/5 · {ENERGY_LABELS[energyLevel]}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      aria-pressed={lvl === energyLevel}
                      onClick={() => setEnergyLevel(lvl)}
                      aria-label={`Energy level ${lvl} of 5`}
                      className={cn(
                        "h-9 min-w-0 cursor-pointer rounded-xl text-xs font-semibold tabular-nums transition-all duration-150 active:scale-95 sm:h-8 sm:rounded-lg",
                        lvl <= energyLevel
                          ? "bg-[#C97B5D] text-white shadow-2xs"
                          : "border border-[#E8E4DC] bg-white text-[#6E7872] hover:border-[#D5CFC3] hover:bg-[#EFECE6]"
                      )}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl bg-[#F7F5F0] px-3 py-2.5 sm:px-3.5">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#1C2421]">
                    <Moon className="h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
                    <span className="truncate">Last night&apos;s sleep</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[#5C6660]">
                    {sleepDisplay}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {SLEEP_OPTIONS.map((opt) => {
                    const active = sleepHours === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSleepHours(active ? null : opt.value)}
                        className={cn(
                          "h-9 min-w-0 cursor-pointer rounded-xl text-xs font-semibold tabular-nums transition-all duration-150 active:scale-95 sm:h-8 sm:rounded-lg",
                          active
                            ? "bg-[#3B6E5C] text-white shadow-2xs"
                            : "border border-[#E8E4DC] bg-white text-[#6E7872] hover:border-[#D5CFC3] hover:bg-[#EFECE6]"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Emotion chips */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#5C6660]">
                  What&apos;s present?{" "}
                  <span className="tabular-nums text-[#6E7872]">
                    ({selectedEmotions.length}/4)
                  </span>
                </p>
                {selectedEmotions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedEmotions([])}
                    className="cursor-pointer text-[11px] font-semibold text-[#3B6E5C] hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {EMOTION_TAGS.map((tag) => {
                  const active = selectedEmotions.includes(tag);
                  const atLimit = !active && selectedEmotions.length >= 4;
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleEmotion(tag)}
                      className={cn(
                        "inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150 active:scale-95",
                        active
                          ? "border-[#3B6E5C] bg-[#E6EFEA] font-semibold text-[#264A3D] shadow-2xs"
                          : atLimit
                            ? "border-[#ECE8E0] bg-[#FAF9F6] text-[#8D9690] opacity-70"
                            : "border-[#E8E4DC] bg-white text-[#5C6660] hover:border-[#CFC8BA] hover:text-[#1C2421]"
                      )}
                    >
                      {active && <Check className="h-3 w-3 shrink-0" />}
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Note + Submit */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Optional note — what's sitting on your mind?"
                aria-label="Optional check-in note"
                className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-2.5 text-base text-[#1C2421] placeholder:text-[#7A847D] transition focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3B6E5C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98] disabled:cursor-wait disabled:opacity-65 sm:w-auto"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? "Saving…" : "Save check-in"}
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-[#FBECEB] px-3.5 py-2 text-xs font-medium text-[#9E3B33]"
              >
                {error}
              </p>
            )}
          </form>

          {/* Instant AI micro-reflection after saving */}
          {savedReflection && (
            <div ref={reflectionRef} className="mt-5 space-y-3 animate-solace-in">
              {savedReflection.crisisFlagged ? (
                <CrisisSupportCard
                  compact
                  onOpenSafetyPlan={() => openCrisisDrawer("plan")}
                />
              ) : (
                <div className="rounded-2xl border border-[#C5D9CE] bg-[#E6EFEA]/70 p-4">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#3B6E5C]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#3B6E5C]">
                        Gentle reflection
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#1C2421]">
                        {savedReflection.aiReflection}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {savedReflection.suggestedExercise && (
                          <Link
                            href={`/practices?exercise=${savedReflection.suggestedExercise}`}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#C5D9CE] bg-white px-3 py-1 text-xs font-semibold text-[#3B6E5C] transition hover:bg-[#F7F5F0] active:scale-[0.98]"
                          >
                            <Wind className="h-3 w-3 shrink-0" />
                            Try{" "}
                            {getExerciseBySlug(savedReflection.suggestedExercise)?.title ??
                              "a reset"}
                          </Link>
                        )}
                        <Link
                          href={`/companion?prompt=${encodeURIComponent(
                            `I just checked in feeling ${savedReflection.moodLabel.toLowerCase()}${
                              savedReflection.emotions.length
                                ? ` (${savedReflection.emotions.join(", ").toLowerCase()})`
                                : ""
                            }. ${savedReflection.note}`.trim()
                          )}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#1C2421] transition hover:text-[#3B6E5C]"
                        >
                          Talk it through
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Stack (2-col on tablet, stacked 5-col on desktop): AI Companion + 7-Day Rhythm */}
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:col-span-5 lg:flex lg:flex-col lg:gap-6">
          <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#D4E2DA] bg-gradient-to-br from-[#EDF3EF] via-white to-[#F7F2EC] p-4 shadow-[0_2px_14px_rgba(28,36,33,0.035)] sm:rounded-3xl sm:p-6">
            <div>
              <div className="flex items-start gap-3 sm:gap-3.5">
                <img
                  src="/images/solace-orb.webp"
                  alt="Solace companion emblem"
                  width={56}
                  height={56}
                  decoding="async"
                  className="h-12 w-12 shrink-0 rounded-2xl border border-[#E2E8E4] object-cover shadow-xs sm:h-14 sm:w-14"
                />
                <div className="min-w-0">
                  <h2 className="font-serif text-lg font-medium text-[#1C2421] sm:text-xl">
                    Talk with Solace
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C6660] sm:text-[13px]">
                    {companionPromptLine}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {QUICK_STARTERS.map((s) => {
                  const href = `/companion?mode=${s.mode}&prompt=${encodeURIComponent(s.prompt)}`;
                  return (
                    <Link
                      key={s.label}
                      href={href}
                      prefetch={false}
                      onMouseEnter={() => router.prefetch(href)}
                      onTouchStart={() => router.prefetch(href)}
                      className="inline-flex min-h-[34px] items-center rounded-full border border-[#DCE5DF] bg-white/90 px-3 py-1.5 text-xs font-medium text-[#1C2421] transition hover:border-[#3B6E5C] hover:bg-[#E6EFEA]/60 active:scale-[0.98]"
                    >
                      {s.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <Link
                href="/companion"
                prefetch={true}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1C2421] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2E3A35] active:scale-[0.98]"
              >
                <MessageCircleHeart className="h-4 w-4 shrink-0 text-[#B8D0C4]" />
                Open AI Companion
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </div>
          </div>

          <div className="solace-card flex min-w-0 flex-1 flex-col justify-between rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-serif text-lg font-medium text-[#1C2421]">
                  7-Day Rhythm
                </h2>
                <p className="text-xs text-[#5C6660]">
                  Daily mood on a 1–5 scale
                </p>
              </div>
              <Link
                href="/insights"
                prefetch={true}
                className="inline-flex shrink-0 items-center gap-1 py-1 text-xs font-semibold text-[#3B6E5C] hover:underline"
              >
                View insights
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <MoodSparkline data={trend} />
          </div>
        </div>
      </section>

      {/* Secondary continuity strip (1-col mobile, balanced 2-col tablet, 3-col desktop) */}
      <section className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {/* Recommended Practice */}
        <Link
          href={`/practices?exercise=${recommendedExercise.slug}`}
          prefetch={false}
          onMouseEnter={() =>
            router.prefetch(`/practices?exercise=${recommendedExercise.slug}`)
          }
          onTouchStart={() =>
            router.prefetch(`/practices?exercise=${recommendedExercise.slug}`)
          }
          className="solace-card solace-card-hover group flex min-w-0 flex-col overflow-hidden rounded-2xl sm:rounded-3xl"
        >
          <div className="relative h-36 w-full overflow-hidden bg-[#EFECE6] sm:h-40 lg:h-36">
            <img
              src={recommendedExercise.image}
              alt={recommendedExercise.title}
              width={960}
              height={600}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <span className="absolute left-3.5 top-3.5 rounded-full bg-white/92 px-2.5 py-1 text-[11px] font-semibold text-[#1C2421] backdrop-blur-xs">
              Suggested · {recommendedExercise.durationLabel}
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
            <div>
              <h3 className="font-serif text-lg font-medium text-[#1C2421]">
                {recommendedExercise.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5C6660]">
                {recommendedExercise.subtitle}
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#3B6E5C]">
              Begin guided reset
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>

        {/* Latest Journal Reflection */}
        <Link
          href={journalPreview ? `/journal?entry=${journalPreview.id}` : "/journal"}
          prefetch={false}
          onMouseEnter={() =>
            router.prefetch(
              journalPreview ? `/journal?entry=${journalPreview.id}` : "/journal"
            )
          }
          onTouchStart={() =>
            router.prefetch(
              journalPreview ? `/journal?entry=${journalPreview.id}` : "/journal"
            )
          }
          className="solace-card solace-card-hover group flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:rounded-3xl sm:p-5"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5C6660]">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
                Journal
              </span>
              {journalPreview && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                    journalPreview.hasReframe
                      ? "bg-[#E6EFEA] text-[#3B6E5C]"
                      : "bg-[#F7EBE5] text-[#9E4B3B]"
                  )}
                >
                  {journalPreview.hasReframe ? "CBT Reframed" : "Ready to reframe"}
                </span>
              )}
            </div>

            {journalPreview ? (
              <>
                <h3 className="mt-3 line-clamp-2 font-serif text-lg font-medium leading-snug text-[#1C2421]">
                  {journalPreview.title}
                </h3>
                <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-[#5C6660]">
                  {journalPreview.content}
                </p>
              </>
            ) : (
              <div className="mt-4">
                <h3 className="font-serif text-lg font-medium text-[#1C2421]">
                  A quiet page for your thoughts
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5C6660]">
                  Write freely or use a guided Thought Record, then invite Solace to offer a gentle CBT reframe.
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE6] pt-3">
            <span
              suppressHydrationWarning
              className="truncate text-[11px] text-[#6E7872]"
            >
              {journalPreview
                ? `${journalPreview.moodTag} · ${formatRelativeTime(journalPreview.createdAt)}`
                : "Private reflection"}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#3B6E5C]">
              {journalPreview ? "Open entry" : "Write now"}
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>

        {/* Recent Check-Ins */}
        <div className="solace-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:rounded-3xl sm:p-5 md:col-span-2 lg:col-span-1">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C6660]">
                Recent Moments
              </h3>
              <Link
                href="/insights"
                prefetch={true}
                className="text-xs font-semibold text-[#3B6E5C] hover:underline"
              >
                All history
              </Link>
            </div>

            {recentCheckIns.length > 0 ? (
              <ul className="mt-3 divide-y divide-[#EFECE6] md:grid md:grid-cols-3 md:gap-3 md:divide-y-0 lg:block lg:divide-y">
                {recentCheckIns.slice(0, 3).map((item) => {
                  const opt = getMoodOption(item.moodScore);
                  return (
                    <li
                      key={item.id}
                      className="min-w-0 py-3 first:pt-1 last:pb-1 md:rounded-2xl md:border md:border-[#EFECE6] md:bg-[#FAF9F6] md:p-3 md:first:pt-3 md:last:pb-3 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:py-3 lg:first:pt-1 lg:last:pb-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: opt.color }}
                          />
                          <span className="shrink-0 text-sm font-semibold text-[#1C2421]">
                            {item.moodLabel}
                          </span>
                          {(() => {
                            const tag = item.emotions.find(
                              (e) => e.toLowerCase() !== item.moodLabel.toLowerCase()
                            );
                            return tag ? (
                              <span className="truncate rounded-full bg-[#F7F5F0] px-2 py-0.5 text-[11px] text-[#5C6660] md:hidden lg:inline">
                                {tag}
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <span
                          suppressHydrationWarning
                          className="shrink-0 text-[11px] tabular-nums text-[#6E7872]"
                        >
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      {(() => {
                        const tag = item.emotions.find(
                          (e) => e.toLowerCase() !== item.moodLabel.toLowerCase()
                        );
                        return tag ? (
                          <span className="mt-1.5 hidden rounded-full border border-[#E8E4DC] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#5C6660] md:inline-block lg:hidden">
                            {tag}
                          </span>
                        ) : null;
                      })()}
                      {item.note && (
                        <p className="mt-1 truncate pl-4 text-xs text-[#5C6660] md:line-clamp-2 md:whitespace-normal md:pl-0 lg:line-clamp-none lg:truncate lg:pl-4">
                          {item.note}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-6 text-xs leading-relaxed text-[#6E7872]">
                Your saved check-ins will appear here so you can trace gentle shifts over time.
              </p>
            )}
          </div>

          <div className="mt-3 border-t border-[#EFECE6] pt-3">
            <Link
              href="/safety"
              prefetch={true}
              className="inline-flex items-center gap-1 py-0.5 text-xs font-medium text-[#5C6660] hover:text-[#1C2421]"
            >
              <span>Personal Safety Plan &amp; trusted contacts</span>
              <ArrowRight className="h-3 w-3 shrink-0" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
