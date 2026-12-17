"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { TrustedContact } from "@/db/schema";
import { CRISIS_HELPLINES } from "@/lib/constants";
import { useAppShell } from "@/components/AppShell";
import {
  type DataDomain,
  getSnapshot,
  markDomainsDirty,
  setSnapshot,
} from "@/lib/client-cache";

const SAFETY_DOMAINS: DataDomain[] = ["safety"];

export interface SerializedSafetyPlan {
  warningSigns: string[];
  copingSteps: string[];
  reasonsToStay: string[];
  safeEnvironment: string[];
  trustedContacts: TrustedContact[];
  professionalContact: string;
}

function ListEditor({
  step,
  title,
  subtitle,
  items,
  placeholder,
  onChange,
}: {
  step: string;
  title: string;
  subtitle: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  function addItem() {
    const clean = draft.trim();
    if (!clean || items.length >= 12) return;
    onChange([...items, clean]);
    setDraft("");
  }

  return (
    <div className="solace-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:rounded-3xl sm:p-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B6E5C]">
          {step}
        </p>
        <h2 className="mt-0.5 font-serif text-lg font-medium text-[#1C2421]">
          {title}
        </h2>
        <p className="mt-0.5 text-xs text-[#5C6660]">{subtitle}</p>

        <ul className="mt-4 space-y-2">
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className="flex items-start justify-between gap-2 rounded-2xl border border-[#EFECE6] bg-[#FAF9F6] py-2 pl-3.5 pr-2 text-sm text-[#1C2421]"
            >
              <span className="min-w-0 flex-1 break-words pt-0.5 leading-snug">
                {item}
              </span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#6E7872] transition hover:bg-[#FBECEB] hover:text-[#9E3B33] active:scale-95"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3.5 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="min-h-[40px] min-w-0 flex-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
        />
        <button
          type="button"
          onClick={addItem}
          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#C5D9CE] bg-[#E6EFEA] px-3.5 py-2 text-xs font-semibold text-[#2F5A4B] transition hover:bg-[#DCEBE3] active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>
    </div>
  );
}

function normalizePlan(p: SerializedSafetyPlan): SerializedSafetyPlan {
  return {
    warningSigns: p.warningSigns,
    copingSteps: p.copingSteps,
    reasonsToStay: p.reasonsToStay,
    safeEnvironment: p.safeEnvironment,
    trustedContacts: p.trustedContacts,
    professionalContact: p.professionalContact,
  };
}

export function SafetyPlanView({
  initialPlan,
}: {
  initialPlan: SerializedSafetyPlan;
}) {
  const { session, showToast } = useAppShell();
  const userId = session.user.id;
  const cachedPlan = getSnapshot<SerializedSafetyPlan>(userId, "safety")?.data ?? null;
  const [plan, setPlan] = useState<SerializedSafetyPlan>(() =>
    normalizePlan(cachedPlan ?? initialPlan)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(normalizePlan(cachedPlan ?? initialPlan))
  );
  const [contactName, setContactName] = useState("");
  const [contactRel, setContactRel] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contactCounterRef = useRef(0);

  const isDirty = useMemo(
    () => JSON.stringify(normalizePlan(plan)) !== savedSnapshot,
    [plan, savedSnapshot]
  );

  function addContact() {
    if (!contactName.trim() || !contactPhone.trim()) return;
    contactCounterRef.current += 1;
    const id = `c-${plan.trustedContacts.length + 1}-${contactCounterRef.current}`;
    setPlan((prev) => ({
      ...prev,
      trustedContacts: [
        ...prev.trustedContacts,
        {
          id,
          name: contactName.trim(),
          relationship: contactRel.trim(),
          phone: contactPhone.trim(),
        },
      ],
    }));
    setContactName("");
    setContactRel("");
    setContactPhone("");
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/safety-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizePlan(plan)),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save safety plan.");
        return;
      }
      const next = normalizePlan(data.plan);
      setPlan(next);
      setSavedSnapshot(JSON.stringify(next));
      markDomainsDirty(["safety"]);
      setSnapshot(userId, "safety", next, SAFETY_DOMAINS);
      showToast("Personal safety plan saved.");
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B6E5C] sm:text-xs">
            Stanley-Brown Inspired · Always One Tap Away
          </p>
          <h1 className="mt-1 font-serif text-2xl font-medium tracking-tight text-[#1C2421] sm:text-3xl">
            Personal Safety Plan &amp; Support
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#5C6660] sm:text-sm">
            Write these anchors down on a calm day so they are waiting for you—inside the Need Help Now drawer—whenever a wave hits.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3B6E5C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B] active:scale-[0.98] disabled:opacity-50 sm:w-auto"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          {saving ? "Saving…" : "Save safety plan"}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-2xl bg-[#FBECEB] px-4 py-2.5 text-xs font-medium text-[#9E3B33]"
        >
          {error}
        </p>
      )}

      {/* 24/7 Crisis Banner */}
      <section className="rounded-2xl border border-[#E8B8B4] bg-[#FBECEB]/80 p-4 sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#9E3B33]" />
            <h2 className="font-serif text-base font-medium text-[#6F241E] sm:text-lg">
              24/7 Verified Crisis Helplines
            </h2>
          </div>
          <span className="text-xs text-[#6F241E]">
            In immediate danger, call 911 or local emergency services.
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CRISIS_HELPLINES.slice(0, 6).map((line) => {
            const isExt = line.primaryHref.startsWith("http");
            return (
              <div
                key={line.name}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E8B8B4]/70 bg-white p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1C2421]">{line.name}</p>
                  <p className="text-[11px] text-[#6E7872]">
                    {line.region} · {line.availability}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={line.primaryHref}
                    target={isExt ? "_blank" : undefined}
                    rel={isExt ? "noopener noreferrer" : undefined}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#9E3B33] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#822E27] active:scale-[0.98]"
                  >
                    {isExt ? (
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    ) : line.primaryHref.startsWith("sms:") ? (
                      <MessageSquare className="h-3 w-3 shrink-0" />
                    ) : (
                      <Phone className="h-3 w-3 shrink-0" />
                    )}
                    {line.primaryLabel}
                  </a>
                  {line.secondaryLabel && line.secondaryHref && (
                    <a
                      href={line.secondaryHref}
                      className="inline-flex min-h-[36px] items-center rounded-full border border-[#E8B8B4] bg-[#FBECEB] px-3.5 py-1.5 text-xs font-semibold text-[#7E2B24] transition hover:bg-[#F5DDDB] active:scale-[0.98]"
                    >
                      {line.secondaryLabel}
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Editable Safety Plan Grid */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
        <ListEditor
          step="Step 1"
          title="My Early Warning Signs"
          subtitle="Thoughts, habits, or body cues that tell me a tough stretch is building."
          items={plan.warningSigns}
          placeholder="e.g. Pulling away from friends, sleeping under 5h…"
          onChange={(warningSigns) => setPlan((p) => ({ ...p, warningSigns }))}
        />

        <ListEditor
          step="Step 2"
          title="Internal Coping Steps"
          subtitle="Calming things I can do on my own right away to ride out the wave."
          items={plan.copingSteps}
          placeholder="e.g. Cold water on wrists, 4 rounds of Box Breathing…"
          onChange={(copingSteps) => setPlan((p) => ({ ...p, copingSteps }))}
        />

        <ListEditor
          step="Step 3"
          title="Anchors & Reasons That Matter"
          subtitle="People, moments, hopes, or small comforts worth staying connected to."
          items={plan.reasonsToStay}
          placeholder="e.g. Morning coffee, my dog, Sunday calls with family…"
          onChange={(reasonsToStay) => setPlan((p) => ({ ...p, reasonsToStay }))}
        />

        <ListEditor
          step="Step 4"
          title="Making My Space Safer"
          subtitle="Simple ways to move toward calm, connection, and physical safety."
          items={plan.safeEnvironment}
          placeholder="e.g. Sit in a bright shared space or nearby café…"
          onChange={(safeEnvironment) => setPlan((p) => ({ ...p, safeEnvironment }))}
        />
      </section>

      {/* Trusted Contacts & Professional Care */}
      <section className="solace-card space-y-4 rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3B6E5C]">
            Step 5
          </p>
          <h2 className="font-serif text-lg font-medium text-[#1C2421]">
            Trusted People &amp; Care Provider
          </h2>
          <p className="text-xs text-[#5C6660]">
            People you can call or text for company, distraction, or direct support.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {plan.trustedContacts.map((c) => (
            <div
              key={c.id}
              className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1C2421]">
                  {c.name}
                </p>
                <p className="truncate text-xs text-[#5C6660]">
                  {c.relationship || "Trusted contact"} · {c.phone}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
                  aria-label={`Call ${c.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3B6E5C] text-white transition hover:bg-[#2F5A4B] active:scale-95"
                >
                  <Phone className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  aria-label={`Remove ${c.name}`}
                  onClick={() =>
                    setPlan((p) => ({
                      ...p,
                      trustedContacts: p.trustedContacts.filter((x) => x.id !== c.id),
                    }))
                  }
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E7872] transition hover:bg-[#FBECEB] hover:text-[#9E3B33] active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder="Name (e.g. Sam)"
            className="min-h-[42px] min-w-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 py-2 text-base focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
          />
          <input
            type="text"
            value={contactRel}
            onChange={(e) => setContactRel(e.target.value)}
            placeholder="Relationship (e.g. Friend)"
            className="min-h-[42px] min-w-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 py-2 text-base focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
          />
          <input
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="Phone number"
            className="min-h-[42px] min-w-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 py-2 text-base focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-xs"
          />
          <button
            type="button"
            onClick={addContact}
            className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#C5D9CE] bg-[#E6EFEA] px-4 py-2 text-xs font-semibold text-[#2F5A4B] transition hover:bg-[#DCEBE3] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add contact
          </button>
        </div>

        <div className="border-t border-[#EFECE6] pt-4">
          <label className="mb-1.5 block text-xs font-semibold text-[#1C2421]">
            Therapist, doctor, or local clinic
          </label>
          <input
            type="text"
            value={plan.professionalContact}
            onChange={(e) =>
              setPlan((p) => ({ ...p, professionalContact: e.target.value }))
            }
            placeholder="e.g. Dr. Patel · Counseling Center (555-0100)"
            className="min-h-[42px] w-full max-w-xl rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-2 text-base text-[#1C2421] focus:border-[#3B6E5C] focus:bg-white focus:outline-none sm:text-sm"
          />
        </div>
      </section>

      {/* Sticky unsaved-changes bar */}
      {isDirty && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 rounded-2xl border border-[#C5D9CE] bg-[#1C2421]/95 px-4 py-3 text-white shadow-xl backdrop-blur-md animate-solace-in sm:rounded-full sm:px-5 md:bottom-5">
          <span className="text-xs font-medium text-[#E6EFEA]">
            You have unsaved changes to your safety plan.
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#3B6E5C] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4A806D] active:scale-95 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            {saving ? "Saving…" : "Save now"}
          </button>
        </div>
      )}
    </div>
  );
}
