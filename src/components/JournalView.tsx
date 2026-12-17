"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Feather,
  Leaf,
  Lightbulb,
  List,
  Loader2,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { JournalReframe } from "@/db/schema";
import { JOURNAL_MOOD_TAGS, JOURNAL_PROMPTS } from "@/lib/constants";
import { CrisisSupportCard } from "@/components/CrisisSupportCard";
import { useAppShell } from "@/components/AppShell";
import {
  type DataDomain,
  getSnapshot,
  isSnapshotStale,
  markDomainsDirty,
  setSnapshot,
} from "@/lib/client-cache";
import { cn, formatDateTime, formatShortDate } from "@/lib/utils";

const JOURNAL_DOMAINS: DataDomain[] = ["journal"];

export interface SerializedJournalEntry {
  id: string;
  title: string;
  promptType: string;
  content: string;
  moodTag: string;
  sentimentScore: number | null;
  cognitiveDistortions: string[];
  aiReframe: JournalReframe | null;
  crisisFlagged: boolean;
  createdAt: string;
  updatedAt: string;
}

interface JournalViewProps {
  initialEntries: SerializedJournalEntry[];
  initialSelectedId?: string | null;
}

const FILTER_OPTIONS = ["All", "Reframed", "Anxious", "Overwhelmed", "Grateful", "Calm"];

export function JournalView({
  initialEntries,
  initialSelectedId,
}: JournalViewProps) {
  const { session, openCrisisDrawer, showToast } = useAppShell();
  const userId = session.user.id;
  const cachedEntries =
    getSnapshot<SerializedJournalEntry[]>(userId, "journal")?.data ?? null;

  const [entries, setEntries] = useState<SerializedJournalEntry[]>(
    () => cachedEntries ?? initialEntries
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const seed = cachedEntries ?? initialEntries;
    if (initialSelectedId && seed.some((e) => e.id === initialSelectedId)) {
      return initialSelectedId;
    }
    return seed[0]?.id ?? null;
  });
  const [mobilePane, setMobilePane] = useState<"editor" | "list">("editor");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const selectedEntry = entries.find((e) => e.id === selectedId) ?? null;

  const [title, setTitle] = useState(selectedEntry?.title ?? "");
  const [content, setContent] = useState(selectedEntry?.content ?? "");
  const [moodTag, setMoodTag] = useState(selectedEntry?.moodTag ?? "Steady");
  const [promptType, setPromptType] = useState(selectedEntry?.promptType ?? "free");
  const [saving, setSaving] = useState(false);
  const [reframing, setReframing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshReframeId, setFreshReframeId] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const reframeRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);

  const resizeTitle = useCallback(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    resizeTitle();
    window.addEventListener("resize", resizeTitle);
    return () => window.removeEventListener("resize", resizeTitle);
  }, [title, mobilePane, resizeTitle]);

  // Silently sync if a reflection was saved to Journal from Companion
  useEffect(() => {
    if (!isSnapshotStale(userId, "journal", JOURNAL_DOMAINS)) return;
    let cancelled = false;
    fetch("/api/journal", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { entries?: SerializedJournalEntry[] } | null) => {
        if (cancelled || !data?.entries) return;
        setEntries(data.entries);
        setSnapshot(userId, "journal", data.entries, JOURNAL_DOMAINS);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  function loadEntry(entry: SerializedJournalEntry) {
    setSelectedId(entry.id);
    setTitle(entry.title);
    setContent(entry.content);
    setMoodTag(entry.moodTag);
    setPromptType(entry.promptType);
    setConfirmDelete(false);
    setError(null);
    setMobilePane("editor");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function startNewEntry(presetId = "free") {
    const preset = JOURNAL_PROMPTS.find((p) => p.id === presetId) ?? JOURNAL_PROMPTS[0];
    setSelectedId(null);
    setTitle(preset.starterTitle);
    setContent(preset.starterBody);
    setMoodTag("Steady");
    setPromptType(preset.id);
    setConfirmDelete(false);
    setError(null);
    setMobilePane("editor");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function applyPrompt(presetId: string) {
    const preset = JOURNAL_PROMPTS.find((p) => p.id === presetId);
    if (!preset) return;
    setPromptType(preset.id);
    if (!selectedId && !content.trim() && preset.starterBody) {
      setContent(preset.starterBody);
    }
    if (!selectedId && !title.trim() && preset.starterTitle) {
      setTitle(preset.starterTitle);
    }
  }

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter === "Reframed" && !entry.aiReframe) return false;
      if (
        filter !== "All" &&
        filter !== "Reframed" &&
        entry.moodTag.toLowerCase() !== filter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        return `${entry.title} ${entry.content} ${entry.moodTag}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [entries, search, filter]);

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [content]);

  const isDirty = selectedEntry
    ? title !== selectedEntry.title ||
      content !== selectedEntry.content ||
      moodTag !== selectedEntry.moodTag ||
      promptType !== selectedEntry.promptType
    : Boolean(title.trim() || content.trim());

  async function saveEntry(silent = false): Promise<SerializedJournalEntry | null> {
    if (!title.trim() || !content.trim()) {
      setError("Please add both a short title and a few words of reflection.");
      return null;
    }
    setSaving(true);
    setError(null);
    try {
      const isUpdate = Boolean(selectedId);
      const res = await fetch(
        isUpdate ? `/api/journal/${selectedId}` : "/api/journal",
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            content: content.trim(),
            moodTag,
            promptType,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.entry) {
        setError(data.error || "Could not save entry.");
        return null;
      }
      const saved: SerializedJournalEntry = data.entry;
      const nextEntries = isUpdate
        ? entries.map((e) => (e.id === saved.id ? saved : e))
        : [saved, ...entries];
      setEntries(nextEntries);
      setSelectedId(saved.id);
      markDomainsDirty(["journal", "insights"]);
      setSnapshot(userId, "journal", nextEntries, JOURNAL_DOMAINS);
      if (!silent) {
        showToast(isUpdate ? "Journal entry updated." : "Journal entry saved.");
      }
      return saved;
    } catch {
      setError("Network error while saving entry.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateReframe() {
    setError(null);
    let target = selectedEntry;
    if (!target || isDirty) {
      target = await saveEntry(true);
      if (!target) return;
    }

    setReframing(true);
    try {
      const res = await fetch(`/api/journal/${target.id}/reframe`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.entry) {
        setError(data.error || "Could not generate CBT reframe.");
        return;
      }
      const updated: SerializedJournalEntry = data.entry;
      const baseEntries =
        getSnapshot<SerializedJournalEntry[]>(userId, "journal")?.data ?? entries;
      const nextEntries = baseEntries.some((e) => e.id === updated.id)
        ? baseEntries.map((e) => (e.id === updated.id ? updated : e))
        : [updated, ...baseEntries];
      setEntries(nextEntries);
      setFreshReframeId(updated.id);
      markDomainsDirty(["journal", "insights"]);
      setSnapshot(userId, "journal", nextEntries, JOURNAL_DOMAINS);
      showToast("CBT reframe ready.");
      requestAnimationFrame(() => {
        reframeRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    } catch {
      setError("Network error while generating reframe.");
    } finally {
      setReframing(false);
    }
  }

  async function handleDelete() {
    if (!selectedId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/journal/${selectedId}`, { method: "DELETE" });
      if (!res.ok) {
        setError("Could not delete entry.");
        return;
      }
      const remaining = entries.filter((e) => e.id !== selectedId);
      setEntries(remaining);
      markDomainsDirty(["journal", "insights"]);
      setSnapshot(userId, "journal", remaining, JOURNAL_DOMAINS);
      setConfirmDelete(false);
      if (remaining[0]) {
        loadEntry(remaining[0]);
      } else {
        startNewEntry("free");
      }
      showToast("Journal entry deleted.");
    } finally {
      setSaving(false);
    }
  }

  const activePrompt =
    JOURNAL_PROMPTS.find((p) => p.id === promptType) ?? JOURNAL_PROMPTS[0];

  return (
    <div className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B6E5C] sm:text-xs">
            Reflective Journal &amp; CBT
          </p>
          <h1 className="mt-1 font-serif text-2xl font-medium tracking-tight text-[#1C2421] sm:text-3xl">
            Put thoughts gently on paper.
          </h1>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#5C6660] sm:text-sm">
            Write freely, then ask Solace to spot unhelpful thinking loops and offer a balanced perspective.
          </p>
        </div>
        <button
          type="button"
          onClick={() => startNewEntry("free")}
          className="inline-flex min-h-[42px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3B6E5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98] sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          New entry
        </button>
      </div>

      {/* Mobile / Tablet pane switcher */}
      <div
        role="tablist"
        aria-label="Journal view"
        className="grid grid-cols-2 gap-1 rounded-full border border-[#E8E4DC] bg-white p-1 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "editor"}
          onClick={() => setMobilePane("editor")}
          className={cn(
            "inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition active:scale-[0.98]",
            mobilePane === "editor"
              ? "bg-[#3B6E5C] text-white shadow-2xs"
              : "text-[#5C6660] hover:text-[#1C2421]"
          )}
        >
          <PenLine className="h-3.5 w-3.5" />
          {selectedId ? "Current entry" : "New draft"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "list"}
          onClick={() => setMobilePane("list")}
          className={cn(
            "inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold tabular-nums transition active:scale-[0.98]",
            mobilePane === "list"
              ? "bg-[#3B6E5C] text-white shadow-2xs"
              : "text-[#5C6660] hover:text-[#1C2421]"
          )}
        >
          <List className="h-3.5 w-3.5" />
          All entries ({entries.length})
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Left Entry List */}
        <aside
          className={cn(
            "solace-card min-w-0 flex-col rounded-2xl p-4 sm:rounded-3xl lg:sticky lg:top-20 lg:col-span-4 lg:flex lg:max-h-[calc(100dvh-6.5rem)]",
            mobilePane === "list" ? "flex" : "hidden"
          )}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7872]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reflections…"
              aria-label="Search journal entries"
              className="min-h-[40px] w-full rounded-full border border-[#E8E4DC] bg-[#FAF9F6] py-2 pl-9 pr-3.5 text-base text-[#1C2421] placeholder:text-[#7A847D] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={filter === opt}
                onClick={() => setFilter(opt)}
                className={cn(
                  "min-h-[30px] cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95",
                  filter === opt
                    ? "bg-[#1C2421] text-white"
                    : "bg-[#F7F5F0] text-[#5C6660] hover:bg-[#EFECE6]"
                )}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="soft-scroll mt-3 flex-1 overflow-y-auto pr-0.5">
            {filteredEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E0DBD0] px-4 py-10 text-center">
                <BookOpen className="mx-auto h-6 w-6 text-[#9BA39E]" />
                <p className="mt-2 text-xs text-[#5C6660]">
                  {entries.length === 0
                    ? "No journal entries yet. Start your first note to begin."
                    : "No entries match that filter."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 lg:gap-2">
                {filteredEntries.map((entry) => {
                  const active = entry.id === selectedId;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => loadEntry(entry)}
                      className={cn(
                        "w-full min-w-0 cursor-pointer rounded-2xl border p-3.5 text-left transition active:scale-[0.99]",
                        active
                          ? "border-[#3B6E5C]/50 bg-[#E6EFEA]/65"
                          : "border-[#EFECE6] bg-[#FAF9F6] hover:border-[#D6D0C4] hover:bg-white"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-[#E8E4DC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5C6660]">
                          {entry.moodTag}
                        </span>
                        <span
                          suppressHydrationWarning
                          className="shrink-0 text-[11px] tabular-nums text-[#6E7872]"
                        >
                          {formatShortDate(entry.createdAt)}
                        </span>
                      </div>
                      <h3 className="mt-2 truncate font-serif text-sm font-medium text-[#1C2421]">
                        {entry.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C6660]">
                        {entry.content}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        {entry.aiReframe ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3B6E5C]">
                            <Leaf className="h-3 w-3" />
                            CBT reframed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9E4B3B]">
                            <Sparkles className="h-3 w-3" />
                            Ready to reframe
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Writing Desk + CBT Reframe Studio */}
        <div
          ref={editorRef}
          className={cn(
            "min-w-0 scroll-mt-20 space-y-4 sm:space-y-5 lg:col-span-8 lg:block",
            mobilePane === "editor" ? "block" : "hidden"
          )}
        >
          <div className="solace-card rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:p-8">
            {/* Prompt style strip */}
            <div className="flex flex-col gap-2 border-b border-[#EFECE6] pb-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:pb-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <Feather className="mr-0.5 h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
                {JOURNAL_PROMPTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={promptType === p.id}
                    onClick={() => applyPrompt(p.id)}
                    className={cn(
                      "min-h-[32px] cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition active:scale-95 sm:px-3",
                      promptType === p.id
                        ? "bg-[#E6EFEA] font-semibold text-[#2F5A4B]"
                        : "bg-[#FAF9F6] text-[#5C6660] hover:bg-[#F2EFE9] sm:bg-transparent"
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {selectedEntry && (
                <span
                  suppressHydrationWarning
                  className="text-[11px] tabular-nums text-[#6E7872]"
                >
                  {formatDateTime(selectedEntry.createdAt)}
                </span>
              )}
            </div>

            <div className="mt-4 space-y-3.5 sm:mt-5 sm:space-y-4">
              <textarea
                ref={titleRef}
                rows={1}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value.replace(/\r?\n/g, " "))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder="Give this reflection a title…"
                aria-label="Journal entry title"
                className="block w-full resize-none overflow-hidden bg-transparent font-serif text-xl font-medium leading-snug text-[#1C2421] placeholder:text-[#A3ABA6] focus:outline-none sm:text-2xl"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-[#6E7872]">Mood:</span>
                {JOURNAL_MOOD_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={moodTag === tag}
                    onClick={() => setMoodTag(tag)}
                    className={cn(
                      "min-h-[30px] cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition active:scale-95",
                      moodTag === tag
                        ? "border-[#3B6E5C] bg-[#E6EFEA] font-semibold text-[#264A3D]"
                        : "border-[#E8E4DC] bg-[#FAF9F6] text-[#5C6660] hover:text-[#1C2421]"
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <div>
                <textarea
                  rows={7}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={activePrompt.placeholder}
                  aria-label="Journal entry content"
                  className="w-full resize-y rounded-2xl border border-[#EFECE6] bg-[#FAF9F6] p-3.5 text-base leading-relaxed text-[#1C2421] placeholder:text-[#86908A] transition focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:p-4 sm:text-[15px]"
                />
                <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-[#6E7872] tabular-nums">
                  <span>
                    {wordCount} {wordCount === 1 ? "word" : "words"}
                  </span>
                  {isDirty && (
                    <span className="inline-flex items-center gap-1 font-medium text-[#9E4B3B]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C97B5D]" />
                      Unsaved changes
                    </span>
                  )}
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-[#FBECEB] px-3.5 py-2 text-xs font-medium text-[#9E3B33]"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="grid w-full grid-cols-1 gap-2 min-[420px]:flex min-[420px]:w-auto min-[420px]:flex-wrap min-[420px]:items-center sm:gap-2.5">
                  <button
                    type="button"
                    disabled={saving || reframing}
                    onClick={() => saveEntry(false)}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#1C2421] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2F3B36] active:scale-[0.98] disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    {saving ? "Saving…" : selectedId ? "Save changes" : "Save entry"}
                  </button>

                  <button
                    type="button"
                    disabled={reframing || saving || !content.trim() || !title.trim()}
                    onClick={handleGenerateReframe}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#3B6E5C] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {reframing ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        Reframing…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        {selectedEntry?.aiReframe
                          ? "Refresh CBT Reframe"
                          : "Generate CBT Reframe"}
                      </>
                    )}
                  </button>
                </div>

                {selectedId &&
                  (confirmDelete ? (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[36px] cursor-pointer rounded-full px-3 py-1.5 text-xs text-[#5C6660] hover:bg-[#EFECE6]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleDelete}
                        className="min-h-[36px] cursor-pointer rounded-full bg-[#9E3B33] px-3.5 py-1.5 text-xs font-semibold text-white active:scale-[0.98]"
                      >
                        Confirm delete
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 self-end rounded-full px-3 py-1.5 text-xs font-medium text-[#6E7872] transition hover:bg-[#FBECEB] hover:text-[#9E3B33] sm:self-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {selectedEntry?.crisisFlagged && (
            <CrisisSupportCard onOpenSafetyPlan={() => openCrisisDrawer("plan")} />
          )}

          {/* AI CBT Reframe Card */}
          {selectedEntry?.aiReframe ? (
            <section
              ref={reframeRef}
              className={cn(
                "scroll-mt-20 space-y-4 rounded-2xl border border-[#C5D9CE] bg-gradient-to-br from-[#EDF3EF] via-white to-[#FAF7F2] p-4 sm:space-y-5 sm:rounded-3xl sm:p-7",
                freshReframeId === selectedEntry.id && "animate-solace-in"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#3B6E5C] text-white">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg font-medium text-[#1C2421]">
                      CBT Thought Reframe
                    </h2>
                    <p className="text-[11px] text-[#5C6660]">
                      Detected tone: {selectedEntry.aiReframe.detectedEmotion} · Gentle, non-diagnostic reflection
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2EAE5] bg-white/90 p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B6E5C]">
                  What I hear
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#1C2421]">
                  {selectedEntry.aiReframe.empathySummary}
                </p>
              </div>

              {selectedEntry.aiReframe.distortions.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9E4B3B]">
                    Thought patterns noticed
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {selectedEntry.aiReframe.distortions.map((d) => (
                      <div
                        key={d.name}
                        className="rounded-2xl border border-[#E7C7B8] bg-[#FCF6F3] p-3.5 last:odd:sm:col-span-2"
                      >
                        <p className="text-xs font-semibold text-[#9E4B3B]">
                          {d.name}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#4F352C]">
                          {d.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#C5D9CE] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B6E5C]">
                  A more balanced perspective
                </p>
                <p className="mt-1.5 font-serif text-[15px] leading-relaxed text-[#1C2421] sm:text-base">
                  &ldquo;{selectedEntry.aiReframe.balancedThought}&rdquo;
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E8E4DC] bg-[#F7F5F0] p-3.5 sm:p-4">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1C2421]">
                    <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#C97B5D]" />
                    One small next step
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C6660]">
                    {selectedEntry.aiReframe.smallStep}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E8E4DC] bg-[#F7F5F0] p-3.5 sm:p-4">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1C2421]">
                    <Leaf className="h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
                    Question to sit with
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C6660]">
                    {selectedEntry.aiReframe.reflectionQuestion}
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D6D0C4] bg-[#FAF9F6] p-5 text-center sm:rounded-3xl sm:p-6">
              <Sparkles className="mx-auto h-5 w-5 text-[#3B6E5C]" />
              <p className="mt-2 font-serif text-base font-medium text-[#1C2421]">
                Ready for a gentler angle?
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#5C6660]">
                Tap <span className="font-semibold text-[#3B6E5C]">Generate CBT Reframe</span> above to spot common cognitive patterns—like catastrophizing, should-statements, or mind reading—and save a grounded alternative view.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
