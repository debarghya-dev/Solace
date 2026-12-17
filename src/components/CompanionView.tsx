"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  BookmarkPlus,
  Check,
  Info,
  Loader2,
  MessageSquarePlus,
  PanelLeft,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wind,
  X,
} from "lucide-react";
import {
  COGNITIVE_DISTORTION_INFO,
  COMPANION_MODES,
  type CompanionMode,
  getExerciseBySlug,
} from "@/lib/constants";
import { FormattedText } from "@/components/FormattedText";
import { CrisisSupportCard } from "@/components/CrisisSupportCard";
import { useAppShell } from "@/components/AppShell";
import {
  type DataDomain,
  deleteSnapshot,
  getSnapshot,
  markDomainsDirty,
  setSnapshot,
} from "@/lib/client-cache";
import { cn, formatRelativeTime } from "@/lib/utils";

const CONV_DOMAINS: DataDomain[] = ["conversations"];

interface CompanionSnapshot {
  conversations: SerializedConversation[];
  activeId: string | null;
  messages: SerializedMessage[];
}

export interface SerializedConversation {
  id: string;
  title: string;
  mode: string;
  crisisFlagged: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedMessage {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  detectedEmotion: string | null;
  sentimentScore: number | null;
  cognitiveDistortions: string[];
  riskLevel: string;
  crisisFlagged: boolean;
  suggestedExercise: string | null;
  engine: string | null;
  createdAt: string;
}

interface CompanionViewProps {
  initialConversations: SerializedConversation[];
  initialActiveId: string | null;
  initialMessages: SerializedMessage[];
  initialPrompt?: string;
  initialMode?: CompanionMode;
  startFresh?: boolean;
}

const STARTER_PROMPTS = [
  {
    title: "Presentation or exam nerves",
    text: "I keep worrying I'll freeze up during tomorrow's presentation and everyone will think I'm unprepared.",
    mode: "cbt" as CompanionMode,
  },
  {
    title: "Guilt about resting",
    text: "I feel guilty taking a break when my to-do list is huge. I keep telling myself I should be doing more.",
    mode: "listen" as CompanionMode,
  },
  {
    title: "Overwhelmed & tight chest",
    text: "Everything feels noisy right now and my chest feels tight. Can we slow down for a minute?",
    mode: "ground" as CompanionMode,
  },
  {
    title: "Savor a small win",
    text: "I actually had a small win today and want to pause and appreciate it before rushing on.",
    mode: "listen" as CompanionMode,
  },
];

export function CompanionView({
  initialConversations,
  initialActiveId,
  initialMessages,
  initialPrompt = "",
  initialMode,
  startFresh = false,
}: CompanionViewProps) {
  const { session, engine, openCrisisDrawer, openAccountModal, showToast } =
    useAppShell();
  const userId = session.user.id;
  const cachedCompanion = getSnapshot<CompanionSnapshot>(userId, "companion")?.data ?? null;

  const [conversations, setConversations] = useState<SerializedConversation[]>(
    () => cachedCompanion?.conversations ?? initialConversations
  );
  const [activeId, setActiveId] = useState<string | null>(() =>
    startFresh ? null : cachedCompanion ? cachedCompanion.activeId : initialActiveId
  );
  const [messages, setMessages] = useState<SerializedMessage[]>(() =>
    startFresh ? [] : cachedCompanion ? cachedCompanion.messages : initialMessages
  );
  const [mode, setMode] = useState<CompanionMode>(() => {
    if (initialMode) return initialMode;
    const list = cachedCompanion?.conversations ?? initialConversations;
    const targetId = startFresh
      ? null
      : cachedCompanion
        ? cachedCompanion.activeId
        : initialActiveId;
    const found = list.find((c) => c.id === targetId);
    return (found?.mode as CompanionMode) || "listen";
  });
  const [draft, setDraft] = useState(initialPrompt);
  const [sending, setSending] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [expandedDistortion, setExpandedDistortion] = useState<string | null>(null);
  const [savedMsgIds, setSavedMsgIds] = useState<Record<string, boolean>>({});
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [animatedMsgIds, setAnimatedMsgIds] = useState<Record<string, boolean>>({});

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const tempCounterRef = useRef(0);
  const didInitialScrollRef = useRef(false);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [draft, resizeTextarea]);

  // Seed initial thread into client cache for instant back-and-forth switching
  useEffect(() => {
    if (sending || loadingThread) return;
    if (
      activeId &&
      messages.length > 0 &&
      messages[0]?.conversationId === activeId
    ) {
      setSnapshot(userId, `companion:thread:${activeId}`, messages, CONV_DOMAINS);
    }
    if (
      !startFresh &&
      (!activeId || messages.length === 0 || messages[0]?.conversationId === activeId)
    ) {
      setSnapshot<CompanionSnapshot>(
        userId,
        "companion",
        { conversations, activeId, messages },
        CONV_DOMAINS
      );
    }
  }, [userId, conversations, activeId, messages, sending, loadingThread, startFresh]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    el.scrollTo({
      top: el.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, sending]);

  useEffect(() => {
    if (initialPrompt && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [initialPrompt]);

  useEffect(() => {
    if (!mobileListOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileListOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileListOpen]);

  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;

  async function selectConversation(id: string) {
    setActiveId(id);
    setMobileListOpen(false);
    setError(null);
    setExpandedDistortion(null);
    didInitialScrollRef.current = false;

    const known = conversations.find((c) => c.id === id);
    if (known?.mode) setMode(known.mode as CompanionMode);

    const cachedThread = getSnapshot<SerializedMessage[]>(
      userId,
      `companion:thread:${id}`
    )?.data;
    if (cachedThread) {
      setMessages(cachedThread);
      setLoadingThread(false);
      return;
    }

    setMessages([]);
    setLoadingThread(true);
    try {
      const res = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Could not load that conversation.");
        return;
      }
      const data = await res.json();
      setMessages(data.messages);
      setSnapshot(userId, `companion:thread:${id}`, data.messages, CONV_DOMAINS);
      if (data.conversation?.mode) {
        setMode(data.conversation.mode as CompanionMode);
      }
    } catch {
      setError("Network error while loading conversation.");
    } finally {
      setLoadingThread(false);
    }
  }

  function startNewDraft() {
    setActiveId(null);
    setMessages([]);
    setError(null);
    setExpandedDistortion(null);
    setMobileListOpen(false);
    textareaRef.current?.focus();
  }

  async function handleModeChange(nextMode: CompanionMode) {
    setMode(nextMode);
    if (activeId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === activeId ? { ...c, mode: nextMode } : c))
      );
      await fetch(`/api/conversations/${activeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: nextMode }),
      }).catch(() => {});
    }
  }

  async function sendMessage(textOverride?: string, modeOverride?: CompanionMode) {
    const content = (textOverride ?? draft).trim();
    if (!content || sending) return;

    const chosenMode = modeOverride ?? mode;
    if (modeOverride) setMode(modeOverride);

    setSending(true);
    setError(null);
    setDraft("");

    // Optimistic user bubble
    tempCounterRef.current += 1;
    const tempId = `temp-${tempCounterRef.current}`;
    const optimisticUser: SerializedMessage = {
      id: tempId,
      conversationId: activeId ?? "pending",
      role: "user",
      content,
      detectedEmotion: null,
      sentimentScore: null,
      cognitiveDistortions: [],
      riskLevel: "low",
      crisisFlagged: false,
      suggestedExercise: null,
      engine: null,
      createdAt: new Date().toISOString(),
    };
    setAnimatedMsgIds((prev) => ({ ...prev, [tempId]: true }));
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      let targetId = activeId;
      if (!targetId) {
        const createRes = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: chosenMode }),
        });
        const createData = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !createData.conversation) {
          throw new Error(createData.error || "Could not start conversation.");
        }
        targetId = createData.conversation.id as string;
        setActiveId(targetId);
        setConversations((prev) => [createData.conversation, ...prev]);
      }

      const res = await fetch(`/api/conversations/${targetId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, mode: chosenMode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not send message.");
      }

      const nextMessages = [
        ...messages.filter((m) => m.id !== tempId),
        data.userMessage as SerializedMessage,
        data.assistantMessage as SerializedMessage,
      ];
      const updated = data.conversation as SerializedConversation;
      const nextConversations = [
        updated,
        ...conversations.filter((c) => c.id !== updated.id),
      ];
      setAnimatedMsgIds((prev) => ({
        ...prev,
        [(data.assistantMessage as SerializedMessage).id]: true,
      }));
      setMessages(nextMessages);
      setConversations(nextConversations);
      markDomainsDirty(["conversations", "insights"]);
      setSnapshot(userId, `companion:thread:${updated.id}`, nextMessages, CONV_DOMAINS);
      setSnapshot<CompanionSnapshot>(
        userId,
        "companion",
        { conversations: nextConversations, activeId: updated.id, messages: nextMessages },
        CONV_DOMAINS
      );
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(content);
      setError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteConversation(id: string) {
    try {
      const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
      if (!res.ok) return;
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      setConfirmDeleteId(null);
      deleteSnapshot(`companion:thread:${id}`);
      markDomainsDirty(["conversations", "insights"]);
      if (activeId === id) {
        if (remaining[0]) {
          selectConversation(remaining[0].id);
        } else {
          setActiveId(null);
          setMessages([]);
          setSnapshot<CompanionSnapshot>(
            userId,
            "companion",
            { conversations: [], activeId: null, messages: [] },
            CONV_DOMAINS
          );
        }
      }
      showToast("Conversation removed.");
    } catch {
      setError("Could not delete conversation.");
    }
  }

  async function handleSaveToJournal(assistantMsg: SerializedMessage, idx: number) {
    if (savedMsgIds[assistantMsg.id] || savingMsgId === assistantMsg.id) return;
    setSavingMsgId(assistantMsg.id);
    try {
      const prevUser = [...messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === "user");

      const title = activeConversation?.title
        ? `Reflection: ${activeConversation.title}`.slice(0, 120)
        : "Companion reflection";
      const body = prevUser
        ? `What I shared:\n${prevUser.content}\n\nSolace reflection:\n${assistantMsg.content.replace(/\*\*/g, "")}`
        : assistantMsg.content.replace(/\*\*/g, "");

      const res = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          content: body,
          moodTag: assistantMsg.detectedEmotion || "Steady",
          promptType: "free",
        }),
      });
      if (res.ok) {
        setSavedMsgIds((prev) => ({ ...prev, [assistantMsg.id]: true }));
        markDomainsDirty(["journal", "insights"]);
        showToast("Saved to your Journal.");
      }
    } finally {
      setSavingMsgId(null);
    }
  }

  const renderSidebarContent = (isDrawer: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      {isDrawer && (
        <div className="flex items-center justify-between border-b border-[#E8E4DC] bg-white px-4 py-3">
          <span className="font-serif text-base font-medium text-[#1C2421]">
            Conversations
          </span>
          <button
            type="button"
            onClick={() => setMobileListOpen(false)}
            aria-label="Close conversation list"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#5C6660] transition hover:bg-[#EFECE6] hover:text-[#1C2421]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="border-b border-[#E8E4DC] p-3.5">
        <button
          type="button"
          onClick={startNewDraft}
          className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3B6E5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98]"
        >
          <MessageSquarePlus className="h-4 w-4 shrink-0" />
          New reflection
        </button>
      </div>

      <div className="soft-scroll flex-1 space-y-1 overflow-y-auto overscroll-contain p-2.5">
        {conversations.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-[#6E7872]">
            Your past conversations will live here privately.
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeId;
            const modeLabel =
              conv.mode === "cbt"
                ? "CBT"
                : conv.mode === "ground"
                  ? "Ground"
                  : "Listen";
            return (
              <div
                key={conv.id}
                className={cn(
                  "group relative rounded-2xl border px-3 py-2.5 transition",
                  active
                    ? "border-[#C5D9CE] bg-[#E6EFEA]/70"
                    : "border-transparent hover:bg-[#EFECE6]/70"
                )}
              >
                <button
                  type="button"
                  onClick={() => selectConversation(conv.id)}
                  className="w-full cursor-pointer pr-7 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    {conv.crisisFlagged && (
                      <span
                        title="Crisis resources were shared in this chat"
                        className="h-2 w-2 shrink-0 rounded-full bg-[#9E3B33]"
                      />
                    )}
                    <p className="truncate text-xs font-semibold text-[#1C2421]">
                      {conv.title}
                    </p>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-[#6E7872]">
                    <span className="rounded-full border border-[#E8E4DC] bg-white/80 px-2 py-0.5 font-medium text-[#5C6660]">
                      {modeLabel}
                    </span>
                    <span suppressHydrationWarning>
                      {formatRelativeTime(conv.updatedAt)}
                    </span>
                  </div>
                </button>

                {confirmDeleteId === conv.id ? (
                  <div className="mt-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[30px] cursor-pointer rounded-full px-2.5 py-1 text-[11px] text-[#5C6660] hover:bg-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteConversation(conv.id)}
                      className="min-h-[30px] cursor-pointer rounded-full bg-[#9E3B33] px-3 py-1 text-[11px] font-semibold text-white"
                    >
                      Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete conversation ${conv.title}`}
                    onClick={() => setConfirmDeleteId(conv.id)}
                    className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#6E7872] opacity-75 transition hover:bg-white hover:text-[#9E3B33] focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-[#E8E4DC] p-3 text-[11px] leading-relaxed text-[#6E7872]">
        <button
          type="button"
          onClick={() => {
            setMobileListOpen(false);
            openAccountModal("about");
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 py-0.5 font-medium text-[#5C6660] hover:text-[#1C2421]"
        >
          <Info className="h-3 w-3 shrink-0 text-[#3B6E5C]" />
          <span className="truncate">{engine.label} · Safety guard on</span>
        </button>
      </div>
    </div>
  );

  const hasCrisisInThread =
    activeConversation?.crisisFlagged || messages.some((m) => m.crisisFlagged);

  return (
    <div className="mx-auto max-w-[1240px] px-2.5 pt-2.5 sm:px-6 sm:pt-3 md:pt-4 lg:px-8">
      <div className="flex h-[calc(100dvh-8.75rem-env(safe-area-inset-bottom))] min-h-[380px] gap-4 sm:h-[calc(100dvh-9.35rem-env(safe-area-inset-bottom))] md:h-[calc(100dvh-6rem)] md:min-h-[480px]">
        {/* Desktop Sidebar */}
        <aside className="solace-card hidden w-[260px] shrink-0 overflow-hidden rounded-3xl lg:block xl:w-[276px]">
          {renderSidebarContent(false)}
        </aside>

        {/* Mobile/Tablet Sidebar Drawer */}
        {mobileListOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-[#1C2421]/35 backdrop-blur-[2px] lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Conversation history"
            onClick={() => setMobileListOpen(false)}
          >
            <div
              className="flex h-dvh w-[min(20rem,86vw)] flex-col border-r border-[#E8E4DC] bg-[#F7F5F0] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl animate-solace-in"
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent(true)}
            </div>
          </div>
        )}

        {/* Main Chat Studio */}
        <section className="solace-card flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl sm:rounded-3xl">
          {/* Header */}
          <div className="flex flex-col gap-2.5 border-b border-[#E8E4DC] bg-[#FAF9F6] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-3 lg:px-6">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileListOpen(true)}
                  aria-label="Open conversations"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E8E4DC] bg-white text-[#5C6660] transition hover:text-[#1C2421] active:scale-95 lg:hidden"
                >
                  <PanelLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate font-serif text-[15px] font-medium text-[#1C2421] sm:text-lg">
                    {activeConversation
                      ? activeConversation.title
                      : "New reflection with Solace"}
                  </h1>
                  <p className="truncate text-[10.5px] text-[#6E7872] sm:text-[11px]">
                    Supportive AI companion · Not a substitute for licensed therapy
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={startNewDraft}
                aria-label="Start new reflection"
                title="New reflection"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#C5D9CE] bg-[#E6EFEA] text-[#2F5A4B] transition hover:bg-[#DCEBE3] active:scale-95 sm:hidden"
              >
                <MessageSquarePlus className="h-4 w-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div
              role="group"
              aria-label="Support mode"
              className="grid w-full shrink-0 grid-cols-3 gap-1 rounded-full border border-[#E8E4DC] bg-white p-1 sm:flex sm:w-auto sm:items-center"
            >
              {COMPANION_MODES.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={m.shortDesc}
                    aria-pressed={active}
                    onClick={() => handleModeChange(m.id)}
                    className={cn(
                      "min-h-[32px] cursor-pointer truncate whitespace-nowrap rounded-full px-2 py-1 text-center text-[11px] font-semibold transition active:scale-[0.97] sm:px-3 sm:text-xs",
                      active
                        ? "bg-[#3B6E5C] text-white shadow-2xs"
                        : "text-[#5C6660] hover:bg-[#F7F5F0] hover:text-[#1C2421]"
                    )}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pinned subtle crisis bar when thread is flagged */}
          {hasCrisisInThread && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8B8B4] bg-[#FBECEB] px-3.5 py-2 text-[11px] text-[#6F241E] sm:px-6 sm:text-xs">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <ShieldAlert className="h-4 w-4 shrink-0 text-[#9E3B33]" />
                <span>Free, confidential 24/7 support: call or text 988.</span>
              </span>
              <button
                type="button"
                onClick={() => openCrisisDrawer("helplines")}
                className="shrink-0 cursor-pointer font-semibold underline underline-offset-2"
              >
                All resources
              </button>
            </div>
          )}

          {/* Messages */}
          <div
            ref={scrollRef}
            className="soft-scroll flex-1 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8"
          >
            {loadingThread ? (
              <div className="mx-auto max-w-2xl space-y-4">
                <div className="ml-auto h-16 w-2/3 animate-pulse rounded-2xl bg-[#EFECE6]" />
                <div className="h-28 w-4/5 animate-pulse rounded-2xl bg-[#F7F5F0]" />
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-start py-3 text-center sm:justify-center sm:py-6">
                <img
                  src="/images/solace-orb.webp"
                  alt="Solace"
                  width={80}
                  height={80}
                  decoding="async"
                  className="h-16 w-16 rounded-2xl border border-[#E8E4DC] object-cover shadow-xs sm:h-20 sm:w-20 sm:rounded-3xl"
                />
                <h2 className="mt-3 font-serif text-xl font-medium text-[#1C2421] sm:mt-4 sm:text-2xl">
                  I&apos;m here, at your pace.
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#5C6660] sm:text-sm">
                  Choose <span className="font-medium text-[#1C2421]">Listen</span> to feel heard,{" "}
                  <span className="font-medium text-[#1C2421]">CBT Reframe</span> to examine a tough thought, or{" "}
                  <span className="font-medium text-[#1C2421]">Grounding</span> to steady your body.
                </p>

                <div className="mt-5 grid w-full grid-cols-1 gap-2 text-left sm:mt-6 sm:grid-cols-2 sm:gap-2.5">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.title}
                      type="button"
                      onClick={() => sendMessage(starter.text, starter.mode)}
                      className="cursor-pointer rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-3 text-left transition hover:border-[#3B6E5C]/50 hover:bg-[#E6EFEA]/40 active:scale-[0.99] sm:p-3.5"
                    >
                      <p className="text-xs font-semibold text-[#1C2421]">
                        {starter.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C6660]">
                        {starter.text}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-2xl space-y-4 sm:space-y-5">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === "user";
                  const exercise = !isUser
                    ? getExerciseBySlug(msg.suggestedExercise)
                    : undefined;

                  const shouldAnimate = Boolean(animatedMsgIds[msg.id]);

                  if (isUser) {
                    return (
                      <div
                        key={msg.id}
                        className={cn("flex justify-end", shouldAnimate && "animate-solace-in")}
                      >
                        <div className="max-w-[90%] break-words rounded-2xl rounded-br-md bg-[#3B6E5C] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white shadow-xs sm:max-w-[85%] sm:px-4 sm:py-3 sm:text-sm">
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={cn("space-y-2.5", shouldAnimate && "animate-solace-in")}
                    >
                      <div className="flex items-start gap-2.5 sm:gap-3">
                        <img
                          src="/images/solace-orb.webp"
                          alt=""
                          aria-hidden="true"
                          width={32}
                          height={32}
                          decoding="async"
                          className="mt-1 hidden h-8 w-8 shrink-0 rounded-xl border border-[#E8E4DC] object-cover sm:block"
                        />
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="break-words rounded-2xl rounded-bl-md border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 py-3 text-[13.5px] text-[#1C2421] sm:px-5 sm:py-3.5 sm:text-sm">
                            <FormattedText text={msg.content} />
                          </div>

                          {msg.crisisFlagged && (
                            <CrisisSupportCard
                              compact
                              onOpenSafetyPlan={() => openCrisisDrawer("plan")}
                            />
                          )}

                          {/* Structured subtle metadata & actions */}
                          <div className="flex flex-wrap items-center gap-1.5 pl-0.5 sm:pl-1">
                            {msg.detectedEmotion && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFECE6] px-2.5 py-1 text-[11px] font-medium text-[#5C6660]">
                                Tone: {msg.detectedEmotion}
                              </span>
                            )}

                            {msg.cognitiveDistortions.map((d) => {
                              const key = `${msg.id}:${d}`;
                              const open = expandedDistortion === key;
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  aria-expanded={open}
                                  onClick={() =>
                                    setExpandedDistortion(open ? null : key)
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E7C7B8] bg-[#F7EBE5] px-2.5 py-1 text-[11px] font-medium text-[#9E4B3B] transition hover:bg-[#F2DFD5] active:scale-95"
                                >
                                  <Sparkles className="h-2.5 w-2.5 shrink-0" />
                                  {d}
                                </button>
                              );
                            })}

                            {exercise && !msg.crisisFlagged && (
                              <Link
                                href={`/practices?exercise=${exercise.slug}`}
                                prefetch={false}
                                className="inline-flex items-center gap-1 rounded-full border border-[#C5D9CE] bg-[#E6EFEA] px-2.5 py-1 text-[11px] font-semibold text-[#2F5A4B] transition hover:bg-[#D8E7DF] active:scale-95"
                              >
                                <Wind className="h-2.5 w-2.5 shrink-0" />
                                Try {exercise.title} · {exercise.durationLabel}
                              </Link>
                            )}

                            {!msg.crisisFlagged && (
                              <button
                                type="button"
                                onClick={() => handleSaveToJournal(msg, idx)}
                                disabled={
                                  Boolean(savedMsgIds[msg.id]) ||
                                  savingMsgId === msg.id
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#6E7872] transition hover:bg-[#EFECE6] hover:text-[#1C2421] active:scale-95 disabled:text-[#3B6E5C]"
                              >
                                {savedMsgIds[msg.id] ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    Saved
                                  </>
                                ) : savingMsgId === msg.id ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Saving…
                                  </>
                                ) : (
                                  <>
                                    <BookmarkPlus className="h-3 w-3" />
                                    Save to journal
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {msg.cognitiveDistortions.map((d) => {
                            const key = `${msg.id}:${d}`;
                            if (expandedDistortion !== key) return null;
                            const info = COGNITIVE_DISTORTION_INFO[d];
                            if (!info) return null;
                            return (
                              <div
                                key={key}
                                className="rounded-xl border border-[#E7C7B8] bg-[#FCF6F3] px-3.5 py-2.5 text-xs text-[#4F352C] animate-solace-in"
                              >
                                <p className="font-semibold text-[#9E4B3B]">{d}</p>
                                <p className="mt-0.5 leading-relaxed">
                                  {info.explanation}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {sending && (
                  <div className="flex items-center gap-3 animate-solace-in">
                    <img
                      src="/images/solace-orb.webp"
                      alt=""
                      aria-hidden="true"
                      width={32}
                      height={32}
                      decoding="async"
                      className="hidden h-8 w-8 shrink-0 rounded-xl border border-[#E8E4DC] object-cover sm:block"
                    />
                    <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-3 text-xs text-[#5C6660]">
                      <span className="flex items-center gap-1">
                        <span className="breath-dot-1 h-1.5 w-1.5 rounded-full bg-[#3B6E5C]" />
                        <span className="breath-dot-2 h-1.5 w-1.5 rounded-full bg-[#3B6E5C]" />
                        <span className="breath-dot-3 h-1.5 w-1.5 rounded-full bg-[#3B6E5C]" />
                      </span>
                      Solace is reflecting…
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-[#E8E4DC] bg-white px-3 py-2.5 sm:px-6 sm:py-3.5">
            {error && (
              <p
                role="alert"
                className="mx-auto mb-2 max-w-2xl rounded-xl bg-[#FBECEB] px-3 py-1.5 text-xs font-medium text-[#9E3B33]"
              >
                {error}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="mx-auto flex max-w-2xl items-end gap-2 rounded-2xl border border-[#E0DBD0] bg-[#FAF9F6] p-1.5 pl-3.5 transition focus-within:border-[#3B6E5C] focus-within:bg-white sm:gap-2.5 sm:p-2 sm:pl-4"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Share what's on your mind…"
                aria-label="Message Solace"
                className="soft-scroll max-h-36 min-h-[38px] min-w-0 flex-1 resize-none bg-transparent py-2 text-base leading-snug text-[#1C2421] placeholder:text-[#7A847D] focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#3B6E5C] text-white transition hover:bg-[#2F5A4B] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
            <p className="mx-auto mt-1.5 max-w-2xl text-center text-[10.5px] text-[#6E7872] sm:text-[11px]">
              <span className="hidden sm:inline">
                Enter to send · Shift+Enter for new line ·{" "}
              </span>
              In distress? Call or text{" "}
              <a href="tel:988" className="font-semibold text-[#9E3B33] hover:underline">
                988
              </a>{" "}
              or tap Need Help Now.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
