"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ExternalLink,
  HeartHandshake,
  MessageSquare,
  Phone,
  ShieldCheck,
  X,
  ArrowRight,
  Wind,
} from "lucide-react";
import { CRISIS_HELPLINES } from "@/lib/constants";
import type { TrustedContact } from "@/db/schema";

interface SafetyPlanData {
  warningSigns: string[];
  copingSteps: string[];
  reasonsToStay: string[];
  safeEnvironment: string[];
  trustedContacts: TrustedContact[];
  professionalContact: string;
}

interface CrisisDrawerProps {
  open: boolean;
  initialTab?: "helplines" | "plan";
  onClose: () => void;
}

export function CrisisDrawer({
  open,
  initialTab = "helplines",
  onClose,
}: CrisisDrawerProps) {
  const [tab, setTab] = useState<"helplines" | "plan">(initialTab);
  const [plan, setPlan] = useState<SafetyPlanData | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(true);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/safety-plan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.plan) setPlan(data.plan);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPlan(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C2421]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crisis-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-dvh w-full max-w-lg flex-col border-l border-[#E8E4DC] bg-[#F7F5F0] shadow-2xl animate-solace-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[#E8E4DC] bg-[#FBECEB]/80 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:px-6 sm:py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#9E3B33] text-white sm:h-10 sm:w-10">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="crisis-drawer-title"
                  className="font-serif text-lg font-medium leading-snug text-[#1C2421] sm:text-xl"
                >
                  Immediate Support &amp; Safety
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#5B2E2A] sm:text-sm">
                  If you are in immediate physical danger, call 911 or your local emergency number.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close support drawer"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5C6660] transition hover:bg-white/70 hover:text-[#1C2421] active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-full border border-[#E8B8B4]/70 bg-white/80 p-1 sm:mt-4">
            <button
              type="button"
              onClick={() => setTab("helplines")}
              aria-pressed={tab === "helplines"}
              className={`min-h-[36px] cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] ${
                tab === "helplines"
                  ? "bg-[#9E3B33] text-white shadow-xs"
                  : "text-[#5C6660] hover:text-[#1C2421]"
              }`}
            >
              24/7 Helplines
            </button>
            <button
              type="button"
              onClick={() => setTab("plan")}
              aria-pressed={tab === "plan"}
              className={`min-h-[36px] cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] ${
                tab === "plan"
                  ? "bg-[#3B6E5C] text-white shadow-xs"
                  : "text-[#5C6660] hover:text-[#1C2421]"
              }`}
            >
              My Safety Plan
            </button>
          </div>
        </div>

        <div className="soft-scroll flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:space-y-4 sm:px-6 sm:py-5">
          {tab === "helplines" ? (
            <>
              {CRISIS_HELPLINES.map((line) => {
                const isExternal = line.primaryHref.startsWith("http");
                return (
                  <div
                    key={line.name}
                    className="rounded-2xl border border-[#E8E4DC] bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#1C2421]">
                          {line.name}
                        </h3>
                        <p className="text-xs text-[#6E7872]">
                          {line.region} · {line.availability}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#5C6660]">
                      {line.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={line.primaryHref}
                        target={isExternal ? "_blank" : undefined}
                        rel={isExternal ? "noopener noreferrer" : undefined}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#9E3B33] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#822E27] active:scale-[0.98]"
                      >
                        {isExternal ? (
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        ) : line.primaryHref.startsWith("sms:") ? (
                          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                        )}
                        {line.primaryLabel}
                      </a>
                      {line.secondaryLabel && line.secondaryHref && (
                        <a
                          href={line.secondaryHref}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#E8B8B4] bg-[#FBECEB] px-3.5 py-2 text-xs font-semibold text-[#7E2B24] transition hover:bg-[#F5DDDB] active:scale-[0.98]"
                        >
                          {line.secondaryLabel}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}

              <Link
                href="/practices?exercise=54321-grounding"
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#C5D9CE] bg-[#E6EFEA] p-4 transition hover:bg-[#DCEBE3] active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Wind className="h-5 w-5 shrink-0 text-[#3B6E5C]" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1C2421]">
                      Need to steady your breath while waiting?
                    </p>
                    <p className="text-xs text-[#3B6E5C]">
                      Open the guided 5-4-3-2-1 sensory grounding reset
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#3B6E5C]" />
              </Link>
            </>
          ) : loadingPlan ? (
            <div className="space-y-3">
              <div className="h-24 animate-pulse rounded-2xl bg-[#EFECE6]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#EFECE6]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#EFECE6]" />
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#3B6E5C]">
                  <Phone className="h-3.5 w-3.5" />
                  Trusted People I Can Call
                </h3>
                {plan?.trustedContacts.length ? (
                  <div className="mt-3 space-y-2">
                    {plan.trustedContacts.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[#F7F5F0] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#1C2421]">
                            {c.name}
                          </p>
                          <p className="truncate text-xs text-[#5C6660]">
                            {c.relationship || "Trusted contact"} · {c.phone}
                          </p>
                        </div>
                        <a
                          href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
                          className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-full bg-[#3B6E5C] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-95"
                        >
                          Call
                        </a>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#5C6660]">
                    No trusted contacts added yet.
                  </p>
                )}
                {plan?.professionalContact && (
                  <p className="mt-3 border-t border-[#EFECE6] pt-2.5 text-xs text-[#5C6660]">
                    <span className="font-semibold text-[#1C2421]">Care provider:</span>{" "}
                    {plan.professionalContact}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#3B6E5C]">
                  Things That Help Me Steady
                </h3>
                {plan?.copingSteps.length ? (
                  <ul className="mt-2.5 space-y-1.5 text-sm text-[#1C2421]">
                    {plan.copingSteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B6E5C]" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-[#5C6660]">
                    Add gentle grounding steps that work for you.
                  </p>
                )}
              </div>

              {plan?.reasonsToStay && plan.reasonsToStay.length > 0 && (
                <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#C97B5D]">
                    Anchors That Matter to Me
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-[#1C2421]">
                    {plan.reasonsToStay.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C97B5D]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Link
                href="/safety"
                onClick={onClose}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#3B6E5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B]"
              >
                <ShieldCheck className="h-4 w-4" />
                Edit Full Safety Plan
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
