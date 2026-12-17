"use client";

import { ExternalLink, HeartHandshake, MessageSquare, Phone, ShieldCheck } from "lucide-react";

interface CrisisSupportCardProps {
  onOpenSafetyPlan?: () => void;
  compact?: boolean;
  title?: string;
  subtitle?: string;
}

export function CrisisSupportCard({
  onOpenSafetyPlan,
  compact = false,
  title = "You don't have to carry this alone — free human support is here",
  subtitle = "Solace is an AI tool, not an emergency service. Trained, compassionate counselors are available 24/7, free and confidential.",
}: CrisisSupportCardProps) {
  return (
    <div
      role="alert"
      className={`rounded-2xl border border-[#E8B8B4] bg-[#FBECEB] text-[#1C2421] ${
        compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9E3B33] text-white sm:mt-0.5">
          <HeartHandshake className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-[15px] font-medium leading-snug text-[#6F241E] sm:text-base">
            {title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#5B2E2A] sm:text-sm">
            {subtitle}
          </p>

          <div className="mt-3.5 grid grid-cols-1 gap-2 min-[380px]:flex min-[380px]:flex-wrap">
            <a
              href="tel:988"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#9E3B33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#822E27] active:scale-[0.98]"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" />
              Call 988 (US/CA)
            </a>
            <a
              href="sms:988"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#D99B96] bg-white px-3.5 py-2 text-xs font-semibold text-[#7E2B24] transition hover:bg-[#FDF5F4] active:scale-[0.98]"
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              Text 988
            </a>
            <a
              href="sms:741741?body=HOME"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#D99B96] bg-white px-3.5 py-2 text-xs font-semibold text-[#7E2B24] transition hover:bg-[#FDF5F4] active:scale-[0.98]"
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              Text HOME to 741741
            </a>
            {onOpenSafetyPlan && (
              <button
                type="button"
                onClick={onOpenSafetyPlan}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#D99B96] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2421] transition hover:bg-[#FDF5F4] active:scale-[0.98]"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#3B6E5C]" />
                My Safety Plan
              </button>
            )}
            <a
              href="https://findahelpline.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-[#7E2B24] underline underline-offset-2 hover:text-[#5B1D18]"
            >
              International lines
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
