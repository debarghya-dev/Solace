"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Heart,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import {
  EXERCISES,
  type ExerciseCategory,
  type ExerciseDefinition,
  getExerciseBySlug,
} from "@/lib/constants";
import { useAppShell } from "@/components/AppShell";
import {
  type DataDomain,
  getSnapshot,
  isSnapshotStale,
  markDomainsDirty,
  setSnapshot,
} from "@/lib/client-cache";
import { cn, formatDuration, formatRelativeTime } from "@/lib/utils";

const PRACTICES_DOMAINS: DataDomain[] = ["practices"];

interface PracticesSnapshot {
  sessions: SerializedExerciseSession[];
  counts: Record<string, number>;
  totalSessions: number;
  totalMinutes: number;
}

export interface SerializedExerciseSession {
  id: string;
  exerciseSlug: string;
  exerciseTitle: string;
  category: string;
  durationSeconds: number;
  moodBefore: number | null;
  moodAfter: number | null;
  reflectionNote: string;
  completedAt: string;
}

interface PracticesViewProps {
  initialSlug?: string;
  initialSessions: SerializedExerciseSession[];
  initialCounts: Record<string, number>;
  initialTotalSessions: number;
  initialTotalMinutes: number;
}

const SENSORY_STEPS = [
  {
    count: 5,
    sense: "See",
    prompt: "Name 5 ordinary things you can see around you right now.",
    suggestions: ["Sunlight on the wall", "A plant or leaf", "My coffee mug", "A book spine", "A soft shadow"],
  },
  {
    count: 4,
    sense: "Feel",
    prompt: "Notice 4 physical textures or points of contact supporting you.",
    suggestions: ["Feet flat on the floor", "Chair holding my back", "Fabric of my sleeve", "Cool air on my hands"],
  },
  {
    count: 3,
    sense: "Hear",
    prompt: "Listen gently for 3 sounds—near or faintly in the distance.",
    suggestions: ["Soft hum of a fan", "Distant traffic", "My own steady exhale"],
  },
  {
    count: 2,
    sense: "Smell",
    prompt: "Notice 2 subtle scents (or recall two comforting ones).",
    suggestions: ["Warm tea or coffee", "Fresh soap or linen"],
  },
  {
    count: 1,
    sense: "Appreciate",
    prompt: "Notice 1 taste, or 1 small kind thing you appreciate in this moment.",
    suggestions: ["A quiet breath right now"],
  },
];

const MUSCLE_ZONES = [
  {
    zone: "Jaw & Forehead",
    tense: "Gently knit your brow and lightly press your teeth together (no pain).",
    release: "Let your jaw drop open slightly, tongue resting softly, forehead wide and smooth.",
  },
  {
    zone: "Shoulders & Neck",
    tense: "Lift both shoulders slowly up toward your ears and hold steady.",
    release: "Exhale and drop them all the way down, feeling the warmth spread across your upper back.",
  },
  {
    zone: "Hands & Forearms",
    tense: "Curl both hands into loose, firm fists for a few seconds.",
    release: "Unfurl every finger and rest your palms softly open on your lap.",
  },
  {
    zone: "Chest & Belly",
    tense: "Take a full breath in and gently tighten your core muscles.",
    release: "Sigh slowly out and let your belly become completely soft and unguarded.",
  },
  {
    zone: "Legs & Feet",
    tense: "Press your heels gently into the floor and flex your toes upward.",
    release: "Release all effort and notice how steadily the ground holds your full weight.",
  },
];

const COMPASSION_STEPS = [
  {
    title: "1. Mindfulness — Name the moment",
    guidance: "Acknowledge discomfort plainly without shrinking it or turning it into a catastrophe.",
    phrases: [
      "This is a genuinely hard moment.",
      "Stress is here right now, and I can notice it.",
      "It hurts to feel this stretched.",
    ],
  },
  {
    title: "2. Common Humanity — You aren't uniquely broken",
    guidance: "Struggle, doubt, and tiredness are shared parts of being human, not personal flaws.",
    phrases: [
      "Other people feel this exact pressure too.",
      "I'm not alone in having an imperfect day.",
      "Being human includes needing rest and reassurance.",
    ],
  },
  {
    title: "3. Self-Kindness — Offer warmth",
    guidance: "Place a hand softly over your chest or arm, and choose one steady phrase to offer yourself.",
    phrases: [
      "May I give myself the patience I'd offer a close friend.",
      "May I move gently through the next hour.",
      "I am allowed to be a work in progress and still be worthy of care.",
    ],
  },
];

function playSoftChime(freq = 396) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.45);
    setTimeout(() => ctx.close().catch(() => {}), 1600);
  } catch {
    // Ignore autoplay or missing audio context errors
  }
}

export function PracticesView({
  initialSlug,
  initialSessions,
  initialCounts,
  initialTotalSessions,
  initialTotalMinutes,
}: PracticesViewProps) {
  const { session, showToast } = useAppShell();
  const userId = session.user.id;
  const cachedPractices =
    getSnapshot<PracticesSnapshot>(userId, "practices")?.data ?? null;

  const [activeSlug, setActiveSlug] = useState<string>(
    getExerciseBySlug(initialSlug)?.slug ?? EXERCISES[0].slug
  );
  const [categoryFilter, setCategoryFilter] = useState<"all" | ExerciseCategory>("all");
  const [sessions, setSessions] = useState(
    () => cachedPractices?.sessions ?? initialSessions
  );
  const [counts, setCounts] = useState(
    () => cachedPractices?.counts ?? initialCounts
  );
  const [totalSessions, setTotalSessions] = useState(
    () => cachedPractices?.totalSessions ?? initialTotalSessions
  );
  const [totalMinutes, setTotalMinutes] = useState(
    () => cachedPractices?.totalMinutes ?? initialTotalMinutes
  );

  useEffect(() => {
    if (!isSnapshotStale(userId, "practices", PRACTICES_DOMAINS)) return;
    let cancelled = false;
    fetch("/api/exercises", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PracticesSnapshot | null) => {
        if (cancelled || !data?.sessions) return;
        setSessions(data.sessions);
        setCounts(data.counts);
        setTotalSessions(data.totalSessions);
        setTotalMinutes(data.totalMinutes);
        setSnapshot(userId, "practices", data, PRACTICES_DOMAINS);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Shared completion feedback state
  const [moodBefore, setMoodBefore] = useState<number>(3);
  const [moodAfter, setMoodAfter] = useState<number>(4);
  const [reflectionNote, setReflectionNote] = useState("");
  const [showCompleteForm, setShowCompleteForm] = useState(false);
  const [pendingDuration, setPendingDuration] = useState(120);
  const [logging, setLogging] = useState(false);

  // Breathing timer state
  const activeExercise: ExerciseDefinition =
    getExerciseBySlug(activeSlug) ?? EXERCISES[0];
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(
    activeExercise.phases?.[0]?.seconds ?? 4
  );
  const [cycle, setCycle] = useState(1);
  const [targetCycles, setTargetCycles] = useState(activeExercise.defaultCycles ?? 4);
  const [soundOn, setSoundOn] = useState(false);
  const elapsedRef = useRef(0);

  // Sensory 5-4-3-2-1 state
  const [sensoryStep, setSensoryStep] = useState(0);
  const [sensoryItems, setSensoryItems] = useState<string[][]>(
    SENSORY_STEPS.map(() => [])
  );
  const [sensoryInput, setSensoryInput] = useState("");

  // Muscle release state
  const [muscleIdx, setMuscleIdx] = useState(0);
  const [muscleStage, setMuscleStage] = useState<"tense" | "release">("tense");

  // Self-compassion state
  const [compassionIdx, setCompassionIdx] = useState(0);
  const [chosenPhrases, setChosenPhrases] = useState<string[]>(["", "", ""]);

  const studioRef = useRef<HTMLDivElement | null>(null);

  const resetStudio = useCallback((ex: ExerciseDefinition) => {
    setRunning(false);
    setPhaseIdx(0);
    setSecondsLeft(ex.phases?.[0]?.seconds ?? 4);
    setCycle(1);
    setTargetCycles(ex.defaultCycles ?? 4);
    elapsedRef.current = 0;
    setSensoryStep(0);
    setSensoryItems(SENSORY_STEPS.map(() => []));
    setSensoryInput("");
    setMuscleIdx(0);
    setMuscleStage("tense");
    setCompassionIdx(0);
    setChosenPhrases(["", "", ""]);
    setShowCompleteForm(false);
    setReflectionNote("");
  }, []);

  function selectExercise(slug: string) {
    const ex = getExerciseBySlug(slug);
    if (!ex) return;
    setActiveSlug(ex.slug);
    resetStudio(ex);
    studioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Deterministic 1-second breathing tick (no nested state-updater side effects)
  useEffect(() => {
    if (!running || activeExercise.kind !== "breathing" || !activeExercise.phases) {
      return;
    }
    const phases = activeExercise.phases;
    const timer = setTimeout(() => {
      elapsedRef.current += 1;
      if (secondsLeft > 1) {
        setSecondsLeft(secondsLeft - 1);
        return;
      }
      const nextPhase = phaseIdx + 1;
      if (nextPhase < phases.length) {
        setPhaseIdx(nextPhase);
        setSecondsLeft(phases[nextPhase].seconds);
        if (soundOn) playSoftChime(nextPhase % 2 === 0 ? 396 : 330);
        return;
      }
      if (cycle < targetCycles) {
        setCycle(cycle + 1);
        setPhaseIdx(0);
        setSecondsLeft(phases[0].seconds);
        if (soundOn) playSoftChime(432);
        return;
      }
      setRunning(false);
      setPhaseIdx(0);
      setSecondsLeft(phases[0].seconds);
      if (soundOn) playSoftChime(528);
      setPendingDuration(Math.max(30, elapsedRef.current));
      setShowCompleteForm(true);
    }, 1000);

    return () => clearTimeout(timer);
  }, [running, activeExercise, secondsLeft, phaseIdx, cycle, targetCycles, soundOn]);

  async function logCompletion(durationOverride?: number) {
    setLogging(true);
    try {
      const durationSeconds = Math.max(
        15,
        durationOverride ?? pendingDuration ?? activeExercise.defaultDurationSeconds
      );
      const res = await fetch("/api/exercises/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseSlug: activeExercise.slug,
          durationSeconds,
          moodBefore,
          moodAfter,
          reflectionNote,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.session) {
        showToast(data.error || "Could not log session.");
        return;
      }
      const created: SerializedExerciseSession = data.session;
      const nextSessions = [created, ...sessions].slice(0, 12);
      const nextCounts = {
        ...counts,
        [created.exerciseSlug]: (counts[created.exerciseSlug] ?? 0) + 1,
      };
      const nextTotalSessions = totalSessions + 1;
      const nextTotalMinutes =
        totalMinutes + Math.max(1, Math.round(durationSeconds / 60));
      setSessions(nextSessions);
      setCounts(nextCounts);
      setTotalSessions(nextTotalSessions);
      setTotalMinutes(nextTotalMinutes);
      markDomainsDirty(["practices", "insights"]);
      setSnapshot<PracticesSnapshot>(
        userId,
        "practices",
        {
          sessions: nextSessions,
          counts: nextCounts,
          totalSessions: nextTotalSessions,
          totalMinutes: nextTotalMinutes,
        },
        PRACTICES_DOMAINS
      );
      setShowCompleteForm(false);
      setReflectionNote("");
      showToast(`Logged ${activeExercise.title} · nicely done.`);
    } finally {
      setLogging(false);
    }
  }

  function addSensoryItem(value: string) {
    const clean = value.trim();
    if (!clean) return;
    const max = SENSORY_STEPS[sensoryStep].count;
    setSensoryItems((prev) => {
      const copy = prev.map((arr) => [...arr]);
      if (copy[sensoryStep].length < max && !copy[sensoryStep].includes(clean)) {
        copy[sensoryStep].push(clean);
      }
      return copy;
    });
    setSensoryInput("");
  }

  function removeSensoryItem(value: string) {
    setSensoryItems((prev) => {
      const copy = prev.map((arr) => [...arr]);
      copy[sensoryStep] = copy[sensoryStep].filter((item) => item !== value);
      return copy;
    });
  }

  const currentPhase = activeExercise.phases?.[phaseIdx];
  const visibleExercises =
    categoryFilter === "all"
      ? EXERCISES
      : EXERCISES.filter((e) => e.category === categoryFilter);

  return (
    <div className="mx-auto max-w-[1240px] space-y-6 px-3.5 pt-4 sm:space-y-8 sm:px-6 sm:pt-6 lg:px-8">
      {/* Header + stats */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B6E5C] sm:text-xs">
            Guided Practices
          </p>
          <h1 className="mt-1 font-serif text-2xl font-medium tracking-tight text-[#1C2421] sm:text-3xl">
            Small resets for your nervous system.
          </h1>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#5C6660] sm:text-sm">
            Evidence-informed breathing, sensory grounding, and somatic pauses—from 60 seconds to 4 minutes.
          </p>
        </div>
        <div className="grid w-full shrink-0 grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:items-center sm:gap-3">
          <div className="rounded-2xl border border-[#E8E4DC] bg-white px-4 py-2.5 text-center">
            <p className="font-serif text-xl font-medium tabular-nums text-[#1C2421]">
              {totalSessions}
            </p>
            <p className="text-[11px] text-[#6E7872]">Completed</p>
          </div>
          <div className="rounded-2xl border border-[#E8E4DC] bg-white px-4 py-2.5 text-center">
            <p className="font-serif text-xl font-medium tabular-nums text-[#3B6E5C]">
              {totalMinutes}
            </p>
            <p className="text-[11px] text-[#6E7872]">Mindful min</p>
          </div>
        </div>
      </div>

      {/* Interactive Featured Studio */}
      <section
        ref={studioRef}
        className="scroll-mt-20 overflow-hidden rounded-2xl border border-[#D4E2DA] bg-gradient-to-br from-[#EEF4F0] via-white to-[#F7F2EC] p-4 shadow-[0_4px_20px_rgba(28,36,33,0.04)] sm:rounded-3xl sm:p-6 lg:p-9"
      >
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left info */}
          <div className="min-w-0 space-y-3.5 sm:space-y-4 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#E6EFEA] px-3 py-1 text-xs font-semibold text-[#2F5A4B]">
                {activeExercise.categoryLabel}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#5C6660]">
                <Clock className="h-3.5 w-3.5" />
                {activeExercise.durationLabel}
              </span>
              {(counts[activeExercise.slug] ?? 0) > 0 && (
                <span className="text-xs tabular-nums text-[#6E7872]">
                  · Done {counts[activeExercise.slug]}×
                </span>
              )}
            </div>

            <h2 className="font-serif text-2xl font-medium text-[#1C2421] sm:text-3xl">
              {activeExercise.title}
            </h2>
            <p className="text-sm leading-relaxed text-[#5C6660]">
              {activeExercise.subtitle}
            </p>

            <div className="rounded-2xl border border-[#E2EAE5] bg-white/85 p-3.5 text-xs leading-relaxed text-[#5C6660] sm:p-4">
              <p className="font-semibold text-[#1C2421]">
                Best for: {activeExercise.bestFor}
              </p>
              <p className="mt-1">{activeExercise.evidenceNote}</p>
            </div>

            {!showCompleteForm && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1 sm:gap-3">
                <span className="text-xs text-[#5C6660]">Calm level before:</span>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={moodBefore === n}
                      aria-label={`Calm level before: ${n} of 5`}
                      onClick={() => setMoodBefore(n)}
                      className={cn(
                        "h-9 w-9 cursor-pointer rounded-full text-xs font-semibold tabular-nums transition active:scale-95 sm:h-8 sm:w-8",
                        moodBefore === n
                          ? "bg-[#3B6E5C] text-white shadow-2xs"
                          : "border border-[#E0DBD0] bg-white text-[#5C6660] hover:bg-[#EFECE6]"
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right interactive canvas */}
          <div className="min-w-0 lg:col-span-7">
            {showCompleteForm ? (
              <div className="mx-auto max-w-md rounded-2xl border border-[#C5D9CE] bg-white p-5 text-center shadow-xs animate-solace-in sm:rounded-3xl sm:p-6">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#3B6E5C]" />
                <h3 className="mt-3 font-serif text-lg font-medium text-[#1C2421] sm:text-xl">
                  Lovely pause. How do you feel now?
                </h3>
                <p className="mt-1 text-xs text-[#5C6660]">
                  Save this {formatDuration(pendingDuration)} session to track what helps you most.
                </p>

                <div className="mt-4 flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={moodAfter === n}
                      aria-label={`Calm level after: ${n} of 5`}
                      onClick={() => setMoodAfter(n)}
                      className={cn(
                        "h-10 w-10 cursor-pointer rounded-2xl text-sm font-semibold tabular-nums transition active:scale-95 sm:h-11 sm:w-11",
                        moodAfter === n
                          ? "bg-[#3B6E5C] text-white shadow-xs"
                          : "border border-[#E8E4DC] bg-[#FAF9F6] text-[#5C6660] hover:bg-[#EFECE6]"
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-[#6E7872]">
                  1 = Still tense · 5 = Deeply calm (started at {moodBefore}/5)
                </p>

                <input
                  type="text"
                  value={reflectionNote}
                  onChange={(e) => setReflectionNote(e.target.value)}
                  placeholder="Optional note (e.g. shoulders softened)…"
                  className="mt-4 min-h-[42px] w-full rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
                />

                <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-center sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => resetStudio(activeExercise)}
                    className="min-h-[40px] cursor-pointer rounded-full border border-[#E8E4DC] px-4 py-2 text-xs font-semibold text-[#5C6660] transition hover:bg-[#F7F5F0] active:scale-[0.98]"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    disabled={logging}
                    onClick={() => logCompletion()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#3B6E5C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98] disabled:opacity-50"
                  >
                    {logging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {logging ? "Saving…" : "Save completed session"}
                  </button>
                </div>
              </div>
            ) : activeExercise.kind === "breathing" && currentPhase ? (
              <div className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#E4EBE6] bg-white/80 px-4 py-6 text-center sm:rounded-3xl sm:px-6 sm:py-8">
                {/* Animated concentric breathing orb */}
                <div className="relative flex h-44 w-44 items-center justify-center sm:h-56 sm:w-56">
                  <div
                    className="absolute h-32 w-32 rounded-full bg-[#3B6E5C]/10 transition-transform ease-in-out will-change-transform motion-reduce:transition-none sm:h-44 sm:w-44"
                    style={{
                      transform: `scale(${running ? currentPhase.scale * 1.06 : 0.96})`,
                      transitionDuration: `${running ? currentPhase.seconds * 950 : 500}ms`,
                    }}
                  />
                  <div
                    className="absolute h-28 w-28 rounded-full bg-[#3B6E5C]/18 transition-transform ease-in-out will-change-transform motion-reduce:transition-none sm:h-36 sm:w-36"
                    style={{
                      transform: `scale(${running ? currentPhase.scale : 0.95})`,
                      transitionDuration: `${running ? currentPhase.seconds * 950 : 500}ms`,
                    }}
                  />
                  <div
                    className="relative flex h-24 w-24 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#4A806D] to-[#2F5A4B] text-white shadow-lg transition-transform ease-in-out will-change-transform motion-reduce:transition-none sm:h-28 sm:w-28"
                    style={{
                      transform: `scale(${running ? 0.86 + (currentPhase.scale - 0.8) * 0.6 : 0.95})`,
                      transitionDuration: `${running ? currentPhase.seconds * 950 : 500}ms`,
                    }}
                  >
                    <span className="font-serif text-2xl font-medium tabular-nums sm:text-3xl">
                      {secondsLeft}
                    </span>
                    <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#DCEBE3] sm:text-[11px]">
                      {running ? currentPhase.label : "Ready"}
                    </span>
                  </div>
                </div>

                {/* Phase indicator pills */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {activeExercise.phases?.map((p, idx) => {
                    const isCurrent = running && idx === phaseIdx;
                    return (
                      <span
                        key={`${p.label}-${idx}`}
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[10.5px] font-medium tabular-nums transition",
                          isCurrent
                            ? "bg-[#3B6E5C] font-semibold text-white"
                            : "bg-[#F2EFE9] text-[#6E7872]"
                        )}
                      >
                        {p.label} {p.seconds}s
                      </span>
                    );
                  })}
                </div>

                <p
                  aria-live="polite"
                  className="mt-3 min-h-[20px] max-w-sm text-xs font-medium text-[#1C2421] sm:text-sm"
                >
                  {running
                    ? currentPhase.instruction
                    : "Press start and follow the gentle rhythm of the circle."}
                </p>
                <p className="mt-1 text-xs tabular-nums text-[#6E7872]">
                  Cycle {cycle} of {targetCycles}
                </p>

                <div className="mt-5 grid w-full max-w-sm grid-cols-2 gap-2 sm:flex sm:w-auto sm:max-w-none sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!running && soundOn) playSoftChime(432);
                      setRunning((r) => !r);
                    }}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3B6E5C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                  >
                    {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {running ? "Pause" : "Start"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunning(false);
                      setPendingDuration(
                        elapsedRef.current >= 20
                          ? elapsedRef.current
                          : activeExercise.defaultDurationSeconds
                      );
                      setShowCompleteForm(true);
                    }}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-full border border-[#C5D9CE] bg-[#E6EFEA]/70 px-3.5 py-2.5 text-xs font-semibold text-[#2F5A4B] transition hover:bg-[#DCEBE3] active:scale-[0.98] sm:order-last"
                  >
                    Finish &amp; log
                  </button>
                  <button
                    type="button"
                    onClick={() => resetStudio(activeExercise)}
                    aria-label="Reset timer"
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#E0DBD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5C6660] transition hover:text-[#1C2421] active:scale-[0.98]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                  <button
                    type="button"
                    aria-pressed={soundOn}
                    onClick={() => setSoundOn((s) => !s)}
                    aria-label={soundOn ? "Mute chime" : "Enable soft chime"}
                    className={cn(
                      "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition active:scale-[0.98]",
                      soundOn
                        ? "border-[#3B6E5C] bg-[#E6EFEA] text-[#2F5A4B]"
                        : "border-[#E0DBD0] bg-white text-[#5C6660]"
                    )}
                  >
                    {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    Chime
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-1.5 text-xs text-[#6E7872]">
                  <span>Cycles:</span>
                  {[2, 4, 6].map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={running}
                      aria-pressed={targetCycles === c}
                      onClick={() => setTargetCycles(c)}
                      className={cn(
                        "min-h-[30px] min-w-[32px] cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition active:scale-95 disabled:opacity-50",
                        targetCycles === c
                          ? "bg-[#1C2421] text-white"
                          : "bg-[#EFECE6] text-[#5C6660] hover:bg-[#E4DFD5]"
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            ) : activeExercise.kind === "sensory" ? (
              <div className="rounded-2xl border border-[#E4EBE6] bg-white/90 p-4 sm:rounded-3xl sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    {SENSORY_STEPS.map((st, i) => (
                      <button
                        key={st.sense}
                        type="button"
                        aria-pressed={i === sensoryStep}
                        aria-label={`Step ${st.count}: ${st.sense}`}
                        onClick={() => setSensoryStep(i)}
                        className={cn(
                          "h-9 w-9 cursor-pointer rounded-full text-xs font-semibold tabular-nums transition active:scale-95",
                          i === sensoryStep
                            ? "bg-[#3B6E5C] text-white"
                            : sensoryItems[i].length > 0
                              ? "bg-[#E6EFEA] text-[#3B6E5C]"
                              : "bg-[#EFECE6] text-[#6E7872]"
                        )}
                      >
                        {st.count}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-medium tabular-nums text-[#5C6660]">
                    {sensoryItems[sensoryStep].length} / {SENSORY_STEPS[sensoryStep].count} noted
                  </span>
                </div>

                <h3 className="mt-4 font-serif text-lg font-medium text-[#1C2421] sm:text-xl">
                  {SENSORY_STEPS[sensoryStep].count} things you can{" "}
                  {SENSORY_STEPS[sensoryStep].sense.toLowerCase()}
                </h3>
                <p className="mt-1 text-xs text-[#5C6660]">
                  {SENSORY_STEPS[sensoryStep].prompt}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {SENSORY_STEPS[sensoryStep].suggestions.map((sug) => {
                    const added = sensoryItems[sensoryStep].includes(sug);
                    return (
                      <button
                        key={sug}
                        type="button"
                        onClick={() =>
                          added ? removeSensoryItem(sug) : addSensoryItem(sug)
                        }
                        className={cn(
                          "min-h-[34px] cursor-pointer rounded-full border px-3 py-1 text-xs transition active:scale-95",
                          added
                            ? "border-[#C5D9CE] bg-[#E6EFEA] font-medium text-[#2F5A4B]"
                            : "border-[#E8E4DC] bg-[#FAF9F6] text-[#5C6660] hover:border-[#3B6E5C]"
                        )}
                      >
                        {added ? `✓ ${sug}` : `+ ${sug}`}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addSensoryItem(sensoryInput);
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    type="text"
                    value={sensoryInput}
                    onChange={(e) => setSensoryInput(e.target.value)}
                    placeholder="Or type something in your room…"
                    className="min-h-[40px] min-w-0 flex-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] shrink-0 cursor-pointer rounded-full bg-[#1C2421] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2F3B36] active:scale-95"
                  >
                    Add
                  </button>
                </form>

                {sensoryItems[sensoryStep].length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {sensoryItems[sensoryStep].map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => removeSensoryItem(item)}
                        aria-label={`Remove ${item}`}
                        className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-full bg-[#3B6E5C] px-3 py-1 text-xs font-medium text-white transition hover:bg-[#2F5A4B]"
                      >
                        <span>{item}</span>
                        <X className="h-3 w-3 opacity-80" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-4 sm:mt-6">
                  <button
                    type="button"
                    disabled={sensoryStep === 0}
                    onClick={() => setSensoryStep((s) => Math.max(0, s - 1))}
                    className="min-h-[38px] cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-[#5C6660] hover:bg-[#F7F5F0] disabled:opacity-40"
                  >
                    Back
                  </button>
                  {sensoryStep < SENSORY_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setSensoryStep((s) => s + 1)}
                      className="min-h-[40px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Next sense →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDuration(activeExercise.defaultDurationSeconds);
                        setShowCompleteForm(true);
                      }}
                      className="min-h-[40px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Complete grounding
                    </button>
                  )}
                </div>
              </div>
            ) : activeExercise.kind === "muscle" ? (
              <div className="rounded-2xl border border-[#E4EBE6] bg-white/90 p-4 text-center sm:rounded-3xl sm:p-6">
                <div className="flex items-center justify-center gap-1.5">
                  {MUSCLE_ZONES.map((z, i) => (
                    <button
                      key={z.zone}
                      type="button"
                      aria-label={`Jump to ${z.zone}`}
                      onClick={() => {
                        setMuscleIdx(i);
                        setMuscleStage("tense");
                      }}
                      className={cn(
                        "h-2 cursor-pointer rounded-full transition-all",
                        i === muscleIdx
                          ? "w-7 bg-[#3B6E5C]"
                          : i < muscleIdx
                            ? "w-2 bg-[#9EC2B0]"
                            : "w-2 bg-[#E0DBD0]"
                      )}
                    />
                  ))}
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider tabular-nums text-[#3B6E5C]">
                  Area {muscleIdx + 1} of {MUSCLE_ZONES.length}
                </p>
                <h3 className="mt-1.5 font-serif text-xl font-medium text-[#1C2421] sm:text-2xl">
                  {MUSCLE_ZONES[muscleIdx].zone}
                </h3>

                <div
                  className={cn(
                    "mx-auto mt-4 max-w-md rounded-2xl border p-4 transition sm:mt-5 sm:p-5",
                    muscleStage === "tense"
                      ? "border-[#E7C7B8] bg-[#FCF6F3]"
                      : "border-[#C5D9CE] bg-[#EDF3EF]"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block rounded-full px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider",
                      muscleStage === "tense"
                        ? "bg-[#C97B5D] text-white"
                        : "bg-[#3B6E5C] text-white"
                    )}
                  >
                    {muscleStage === "tense" ? "Hold gently · 5 sec" : "Soften & release · 10 sec"}
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-[#1C2421]">
                    {muscleStage === "tense"
                      ? MUSCLE_ZONES[muscleIdx].tense
                      : MUSCLE_ZONES[muscleIdx].release}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6">
                  {(muscleIdx > 0 || muscleStage === "release") && (
                    <button
                      type="button"
                      onClick={() => {
                        if (muscleStage === "release") {
                          setMuscleStage("tense");
                        } else {
                          setMuscleIdx((i) => Math.max(0, i - 1));
                          setMuscleStage("tense");
                        }
                      }}
                      className="min-h-[40px] cursor-pointer rounded-full border border-[#E0DBD0] bg-white px-4 py-2 text-xs font-semibold text-[#5C6660] hover:text-[#1C2421]"
                    >
                      Back
                    </button>
                  )}
                  {muscleStage === "tense" ? (
                    <button
                      type="button"
                      onClick={() => setMuscleStage("release")}
                      className="min-h-[42px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Exhale &amp; release →
                    </button>
                  ) : muscleIdx < MUSCLE_ZONES.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMuscleIdx((i) => i + 1);
                        setMuscleStage("tense");
                      }}
                      className="min-h-[42px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Next body area →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDuration(activeExercise.defaultDurationSeconds);
                        setShowCompleteForm(true);
                      }}
                      className="min-h-[42px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Complete release
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E4EBE6] bg-white/90 p-4 sm:rounded-3xl sm:p-6">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#C97B5D]">
                  <Heart className="h-4 w-4" />
                  Step {compassionIdx + 1} of 3
                </div>
                <h3 className="mt-2 font-serif text-lg font-medium text-[#1C2421] sm:text-xl">
                  {COMPASSION_STEPS[compassionIdx].title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5C6660]">
                  {COMPASSION_STEPS[compassionIdx].guidance}
                </p>

                <div className="mt-4 space-y-2">
                  {COMPASSION_STEPS[compassionIdx].phrases.map((phrase) => {
                    const selected = chosenPhrases[compassionIdx] === phrase;
                    return (
                      <button
                        key={phrase}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setChosenPhrases((prev) => {
                            const next = [...prev];
                            next[compassionIdx] = phrase;
                            return next;
                          })
                        }
                        className={cn(
                          "w-full cursor-pointer rounded-2xl border px-4 py-3 text-left font-serif text-sm transition active:scale-[0.99]",
                          selected
                            ? "border-[#3B6E5C] bg-[#E6EFEA] text-[#1C2421]"
                            : "border-[#E8E4DC] bg-[#FAF9F6] text-[#5C6660] hover:border-[#CFC8BA]"
                        )}
                      >
                        &ldquo;{phrase}&rdquo;
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={compassionIdx === 0}
                    onClick={() => setCompassionIdx((i) => Math.max(0, i - 1))}
                    className="min-h-[38px] cursor-pointer rounded-full px-3 text-xs font-semibold text-[#5C6660] hover:bg-[#F7F5F0] disabled:opacity-40"
                  >
                    Back
                  </button>
                  {compassionIdx < 2 ? (
                    <button
                      type="button"
                      onClick={() => setCompassionIdx((i) => i + 1)}
                      className="min-h-[40px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Continue →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReflectionNote(chosenPhrases[2] || "");
                        setPendingDuration(activeExercise.defaultDurationSeconds);
                        setShowCompleteForm(true);
                      }}
                      className="min-h-[40px] cursor-pointer rounded-full bg-[#3B6E5C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
                    >
                      Complete pause
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Practice Library Grid */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <h2 className="font-serif text-xl font-medium text-[#1C2421]">
            All Practices
          </h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter practices">
            {(
              [
                { id: "all", label: "All" },
                { id: "breathing", label: "Breathing" },
                { id: "grounding", label: "Grounding" },
                { id: "rest", label: "Rest & Body" },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={categoryFilter === cat.id}
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  "min-h-[36px] cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95",
                  categoryFilter === cat.id
                    ? "bg-[#1C2421] text-white"
                    : "border border-[#E8E4DC] bg-white text-[#5C6660] hover:text-[#1C2421]"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {visibleExercises.map((ex) => {
            const active = ex.slug === activeSlug;
            const count = counts[ex.slug] ?? 0;
            return (
              <button
                key={ex.slug}
                type="button"
                aria-pressed={active}
                onClick={() => selectExercise(ex.slug)}
                className={cn(
                  "solace-card solace-card-hover group flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl text-left sm:rounded-3xl",
                  active && "ring-2 ring-[#3B6E5C]"
                )}
              >
                <div className="relative h-36 w-full overflow-hidden bg-[#EFECE6]">
                  <img
                    src={ex.image}
                    alt={ex.title}
                    width={960}
                    height={600}
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-white/92 px-2.5 py-0.5 text-[11px] font-semibold text-[#1C2421]">
                    {ex.durationLabel}
                  </span>
                  {count > 0 && (
                    <span className="absolute right-3 top-3 rounded-full bg-[#3B6E5C]/92 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                      {count}× done
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B6E5C]">
                        {ex.categoryLabel}
                      </p>
                      {active && (
                        <span className="rounded-full bg-[#E6EFEA] px-2 py-0.5 text-[10px] font-semibold text-[#2F5A4B]">
                          Open
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-serif text-lg font-medium text-[#1C2421]">
                      {ex.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#5C6660]">
                      {ex.subtitle}
                    </p>
                  </div>
                  <p className="mt-3 text-[11px] font-medium text-[#6E7872]">
                    {ex.bestFor}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Completed Sessions */}
      <section className="solace-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[#3B6E5C]" />
          <h2 className="font-serif text-lg font-medium text-[#1C2421]">
            Recent Completed Sessions
          </h2>
        </div>
        {sessions.length === 0 ? (
          <p className="mt-3 text-xs text-[#6E7872]">
            Complete any practice above to record your mindful minutes and before/after calm shift.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sessions.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="min-w-0 rounded-2xl border border-[#EFECE6] bg-[#FAF9F6] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-[#1C2421]">
                    <Wind className="h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
                    <span className="truncate">{s.exerciseTitle}</span>
                  </span>
                  <span
                    suppressHydrationWarning
                    className="shrink-0 text-[11px] text-[#6E7872]"
                  >
                    {formatRelativeTime(s.completedAt)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs tabular-nums text-[#5C6660]">
                  <span>{formatDuration(s.durationSeconds)}</span>
                  {s.moodBefore !== null && s.moodAfter !== null && (
                    <span className="rounded-full bg-[#E6EFEA] px-2 py-0.5 text-[11px] font-semibold text-[#2F5A4B]">
                      Calm {s.moodBefore} → {s.moodAfter}
                    </span>
                  )}
                </div>
                {s.reflectionNote && (
                  <p className="mt-1.5 line-clamp-2 text-xs text-[#5C6660]">
                    &ldquo;{s.reflectionNote}&rdquo;
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
