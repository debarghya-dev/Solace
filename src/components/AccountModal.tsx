"use client";

import { useEffect, useState } from "react";
import {
  Cpu,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { ActiveSession } from "@/lib/auth";
import type { EngineInfo } from "@/lib/ai-engine";

interface AccountModalProps {
  open: boolean;
  initialTab?: "space" | "about";
  session: ActiveSession;
  engine: EngineInfo;
  onClose: () => void;
  onSessionChanged: (message: string) => void;
}

export function AccountModal({
  open,
  initialTab = "space",
  session,
  engine,
  onClose,
  onSessionChanged,
}: AccountModalProps) {
  const [tab, setTab] = useState<"space" | "about">(initialTab);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);



  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint =
        authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        authMode === "register"
          ? { displayName, email, password }
          : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setDisplayName("");
      setEmail("");
      setPassword("");
      onClose();
      onSessionChanged(
        authMode === "register"
          ? `Welcome, ${data.user.displayName}. Your private sanctuary is ready.`
          : `Welcome back, ${data.user.displayName}.`
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onClose();
      onSessionChanged("Signed out. Viewing the shared demo sanctuary.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetDemo() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not reset demo space.");
        return;
      }
      onClose();
      onSessionChanged("Demo sanctuary restored to its 14-day sample journey.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C2421]/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[#E8E4DC] bg-[#F7F5F0] shadow-2xl animate-solace-sheet sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#E8E4DC] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2
            id="account-modal-title"
            className="font-serif text-lg font-medium text-[#1C2421]"
          >
            Your Solace Space
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#5C6660] transition hover:bg-[#EFECE6] hover:text-[#1C2421] active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="shrink-0 px-4 pt-3.5 sm:px-6 sm:pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[#EFECE6] p-1">
            <button
              type="button"
              onClick={() => setTab("space")}
              aria-pressed={tab === "space"}
              className={`min-h-[36px] cursor-pointer truncate rounded-full px-2 py-1.5 text-[11px] font-semibold transition active:scale-[0.98] sm:text-xs ${
                tab === "space"
                  ? "bg-white text-[#1C2421] shadow-xs"
                  : "text-[#5C6660] hover:text-[#1C2421]"
              }`}
            >
              Workspace &amp; Account
            </button>
            <button
              type="button"
              onClick={() => setTab("about")}
              aria-pressed={tab === "about"}
              className={`min-h-[36px] cursor-pointer truncate rounded-full px-2 py-1.5 text-[11px] font-semibold transition active:scale-[0.98] sm:text-xs ${
                tab === "about"
                  ? "bg-white text-[#1C2421] shadow-xs"
                  : "text-[#5C6660] hover:text-[#1C2421]"
              }`}
            >
              AI &amp; Safety Ethics
            </button>
          </div>
        </div>

        <div className="soft-scroll flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
          {tab === "space" ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1C2421]">
                      {session.user.displayName}
                    </p>
                    <p
                      className={`text-xs text-[#5C6660] ${
                        session.isDemo ? "leading-snug" : "truncate"
                      }`}
                    >
                      {session.isDemo
                        ? "Interactive 14-day demo sanctuary"
                        : session.user.email}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      session.isDemo
                        ? "bg-[#F7EBE5] text-[#9E4B3B]"
                        : "bg-[#E6EFEA] text-[#3B6E5C]"
                    }`}
                  >
                    {session.isDemo ? "Demo Space" : "Private"}
                  </span>
                </div>

                {session.isDemo ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EFECE6] pt-3">
                    <span className="min-w-0 flex-1 text-xs leading-snug text-[#5C6660]">
                      Presenting live? Restore sample data anytime.
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResetDemo}
                      className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#F7F5F0] px-3 py-1.5 text-xs font-semibold text-[#1C2421] transition hover:bg-[#EFECE6] active:scale-[0.98] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset demo
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 border-t border-[#EFECE6] pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleLogout}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#E8E4DC] bg-[#F7F5F0] px-4 py-2 text-xs font-semibold text-[#1C2421] transition hover:bg-[#EFECE6] disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out to demo sanctuary
                    </button>
                  </div>
                )}
              </div>

              {session.isDemo && (
                <form
                  onSubmit={handleAuthSubmit}
                  className="space-y-3.5 rounded-2xl border border-[#E8E4DC] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#1C2421]">
                      {authMode === "register" ? (
                        <>
                          <UserPlus className="h-4 w-4 text-[#3B6E5C]" />
                          Create a private space
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4 text-[#3B6E5C]" />
                          Sign in to your space
                        </>
                      )}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode(authMode === "register" ? "login" : "register");
                        setError(null);
                      }}
                      className="cursor-pointer text-xs font-semibold text-[#3B6E5C] hover:underline"
                    >
                      {authMode === "register" ? "Have an account?" : "Create new"}
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-[#5C6660]">
                    Private accounts keep your check-ins, journal, chats, and safety plan isolated with salted password hashing and HttpOnly sessions.
                  </p>

                  {authMode === "register" && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1C2421]">
                        First name or nickname
                      </label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Jordan"
                        className="min-h-[42px] w-full rounded-xl border border-[#E8E4DC] bg-[#F7F5F0] px-3 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1C2421]">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="min-h-[42px] w-full rounded-xl border border-[#E8E4DC] bg-[#F7F5F0] px-3 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1C2421]">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={authMode === "register" ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        authMode === "register" ? "At least 8 characters" : "Your password"
                      }
                      className="min-h-[42px] w-full rounded-xl border border-[#E8E4DC] bg-[#F7F5F0] px-3 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-sm"
                    />
                  </div>

                  {error && (
                    <p className="rounded-xl bg-[#FBECEB] px-3 py-2 text-xs font-medium text-[#9E3B33]">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full cursor-pointer rounded-full bg-[#3B6E5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B] disabled:opacity-50"
                  >
                    {busy
                      ? "Please wait…"
                      : authMode === "register"
                        ? "Create private sanctuary"
                        : "Sign in"}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-3.5 text-sm text-[#5C6660]">
              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <div className="flex items-center gap-2 text-[#1C2421] font-semibold">
                  <Cpu className="h-4 w-4 text-[#3B6E5C]" />
                  Active Engine: {engine.label}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed">
                  {engine.mode === "live-llm"
                    ? `Connected to ${engine.provider} with clinical-safety system prompts and deterministic local fallback.`
                    : "Running Solace's built-in, zero-latency CBT & emotion-analysis engine with optional plug-and-play support for OpenAI, Gemini, or Anthropic API keys."}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <div className="flex items-center gap-2 text-[#1C2421] font-semibold">
                  <ShieldCheck className="h-4 w-4 text-[#9E3B33]" />
                  Deterministic Crisis Guardrail
                </div>
                <p className="mt-1.5 text-xs leading-relaxed">
                  Every chat message, check-in note, and journal entry passes through a server-side risk screen before AI generation. Self-harm or suicidal ideation bypasses open-ended generation and immediately surfaces verified 24/7 human helplines (988, 741741) and your Personal Safety Plan.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <div className="flex items-center gap-2 text-[#1C2421] font-semibold">
                  <Sparkles className="h-4 w-4 text-[#C97B5D]" />
                  Built to Complement Human Care
                </div>
                <p className="mt-1.5 text-xs leading-relaxed">
                  Solace never diagnoses, prescribes, or claims to replace therapy. It combines daily reflection, CBT cognitive-pattern awareness, somatic resets, a non-diagnostic PHQ-2/GAD-2 pulse, and an exportable Care Summary you can bring directly to a licensed clinician.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
