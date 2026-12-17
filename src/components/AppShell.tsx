"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  HeartHandshake,
  MessageCircleHeart,
  Sun,
  Wind,
} from "lucide-react";
import type { ActiveSession } from "@/lib/auth";
import type { EngineInfo } from "@/lib/ai-engine";
import { clearClientCache } from "@/lib/client-cache";
import { SolaceLogo } from "@/components/SolaceLogo";
import { preloadInsightsCharts } from "@/components/useInsightsCharts";
import { cn } from "@/lib/utils";

const loadCrisisDrawer = () => import("@/components/CrisisDrawer");
const loadAccountModal = () => import("@/components/AccountModal");

const CrisisDrawer = dynamic(
  () => loadCrisisDrawer().then((m) => m.CrisisDrawer),
  { ssr: false }
);
const AccountModal = dynamic(
  () => loadAccountModal().then((m) => m.AccountModal),
  { ssr: false }
);

const TOAST_STORAGE_KEY = "solace_pending_toast";
const WARM_IMAGES = [
  "/images/solace-orb.webp",
  "/images/practice-breath.webp",
  "/images/practice-ground.webp",
  "/images/practice-rest.webp",
];

// Retain references so the browser keeps the decoded WebP bitmaps warm in memory
const warmedImageRefs: HTMLImageElement[] = [];

interface AppShellContextValue {
  session: ActiveSession;
  engine: EngineInfo;
  openCrisisDrawer: (tab?: "helplines" | "plan") => void;
  openAccountModal: (tab?: "space" | "about") => void;
  showToast: (message: string) => void;
  refreshSession: () => Promise<void>;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell() {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell must be used inside AppShell");
  }
  return ctx;
}

const NAV_ITEMS = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/companion", label: "Companion", icon: MessageCircleHeart },
  { href: "/journal", label: "Journal", icon: BookOpen },
  { href: "/practices", label: "Practices", icon: Wind },
  { href: "/insights", label: "Insights", icon: BarChart3 },
];

function isRouteActive(currentPath: string, href: string): boolean {
  return href === "/" ? currentPath === "/" : currentPath.startsWith(href);
}

export function AppShell({
  children,
  initialSession,
  initialEngine,
}: {
  children: ReactNode;
  initialSession: ActiveSession;
  initialEngine: EngineInfo;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<ActiveSession>(initialSession);
  const [engine, setEngine] = useState<EngineInfo>(initialEngine);
  const [crisisOpen, setCrisisOpen] = useState(false);
  const [crisisTab, setCrisisTab] = useState<"helplines" | "plan">("helplines");
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<"space" | "about">("space");
  const [toast, setToast] = useState<string | null>(null);
  const [pendingNav, setPendingNav] = useState<{ from: string; to: string } | null>(
    null
  );

  // Optimistic active tab: clears automatically once `pathname` changes (no effect needed)
  const navigatingTo =
    pendingNav && pendingNav.from === pathname && pendingNav.to !== pathname
      ? pendingNav.to
      : null;
  const activePath = navigatingTo ?? pathname;

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  // Restore any toast queued across a session-switch / demo-reset reload
  useEffect(() => {
    let queued: string | null = null;
    try {
      queued = window.sessionStorage.getItem(TOAST_STORAGE_KEY);
      if (queued) window.sessionStorage.removeItem(TOAST_STORAGE_KEY);
    } catch {
      queued = null;
    }
    if (!queued) return;
    const msg = queued;
    const id = window.setTimeout(() => setToast(msg), 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  // Warm lightweight WebP images and the Insights chart bundle on browser idle
  // so switching to Companion, Practices, or Insights renders with zero pop-in.
  useEffect(() => {
    const warm = () => {
      if (warmedImageRefs.length === 0) {
        for (const src of WARM_IMAGES) {
          const img = new window.Image();
          img.decoding = "async";
          img.src = src;
          void img.decode?.().catch(() => {});
          warmedImageRefs.push(img);
        }
      }
      void preloadInsightsCharts();
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(warm, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 350);
    return () => window.clearTimeout(timer);
  }, []);

  const handleNavClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }
      if (!isRouteActive(pathname, href)) {
        setPendingNav({ from: pathname, to: href });
      }
    },
    [pathname]
  );

  const handleNavIntent = useCallback((href: string) => {
    if (href === "/insights") {
      void preloadInsightsCharts();
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSession({
        user: data.user,
        authenticated: data.authenticated,
        isDemo: data.isDemo,
      });
      if (data.engine) setEngine(data.engine);
    }
    router.refresh();
  }, [router]);

  const openCrisisDrawer = useCallback((tab: "helplines" | "plan" = "helplines") => {
    setCrisisTab(tab);
    setCrisisOpen(true);
  }, []);

  const openAccountModal = useCallback((tab: "space" | "about" = "space") => {
    setAccountTab(tab);
    setAccountOpen(true);
  }, []);

  const firstName = session.user.displayName.split(/\s+/)[0] || "Friend";
  const initials = session.user.displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isCompanion = pathname.startsWith("/companion");

  return (
    <AppShellContext.Provider
      value={{
        session,
        engine,
        openCrisisDrawer,
        openAccountModal,
        showToast,
        refreshSession,
      }}
    >
      <div className="flex min-h-dvh flex-col bg-[#F7F5F0]">
        <header className="sticky top-0 z-40 border-b border-[#E8E4DC]/90 bg-[#F7F5F0]/92 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          {navigatingTo && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden"
            >
              <div className="animate-solace-nav h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#3B6E5C] to-transparent" />
            </div>
          )}
          <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-2 px-3.5 sm:h-16 sm:gap-3 sm:px-6 lg:gap-4 lg:px-8">
            <Link
              href="/"
              prefetch={true}
              onClick={(e) => handleNavClick(e, "/")}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl py-1 transition active:scale-[0.98] sm:gap-2.5"
            >
              <SolaceLogo className="h-7 w-7" />
              <span className="font-serif text-lg font-medium tracking-tight text-[#1C2421] sm:text-xl">
                Solace
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden min-w-0 items-center gap-0.5 rounded-full border border-[#E8E4DC] bg-white/85 p-1 shadow-[0_1px_4px_rgba(28,36,33,0.03)] md:flex lg:gap-1"
            >
              {NAV_ITEMS.map((item) => {
                const active = isRouteActive(activePath, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={(e) => handleNavClick(e, item.href)}
                    onMouseEnter={() => handleNavIntent(item.href)}
                    onFocus={() => handleNavIntent(item.href)}
                    aria-current={isRouteActive(pathname, item.href) ? "page" : undefined}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors duration-100 active:scale-[0.97] lg:px-3.5 lg:text-sm",
                      active
                        ? "bg-[#3B6E5C] text-white shadow-xs"
                        : "text-[#5C6660] hover:bg-[#EFECE6]/80 hover:text-[#1C2421]"
                    )}
                  >
                    <Icon className="hidden h-3.5 w-3.5 shrink-0 lg:block" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:gap-2.5">
              <button
                type="button"
                onMouseEnter={() => void loadAccountModal()}
                onFocus={() => void loadAccountModal()}
                onTouchStart={() => void loadAccountModal()}
                onClick={() => openAccountModal("space")}
                className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E8E4DC] bg-white p-1 text-xs font-medium text-[#1C2421] transition hover:border-[#D0C9BC] hover:bg-[#FAF9F6] active:scale-[0.97] sm:px-2.5 sm:py-1.5 md:p-1 lg:gap-2 lg:px-2.5 lg:py-1.5"
                aria-label="Open workspace and account settings"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E6EFEA] text-[11px] font-semibold text-[#3B6E5C]">
                  {initials}
                </span>
                <span className="hidden max-w-[84px] truncate sm:inline md:hidden lg:inline">
                  {firstName}
                </span>
                {session.isDemo && (
                  <span className="hidden rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C6660] xl:inline">
                    Demo
                  </span>
                )}
              </button>

              <button
                type="button"
                onMouseEnter={() => void loadCrisisDrawer()}
                onFocus={() => void loadCrisisDrawer()}
                onTouchStart={() => void loadCrisisDrawer()}
                onClick={() => openCrisisDrawer("helplines")}
                aria-label="Need Help Now"
                className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E8B8B4] bg-[#FBECEB] px-2.5 py-1.5 text-[11px] font-semibold text-[#9E3B33] transition hover:bg-[#F6DCDA] active:scale-[0.97] sm:px-3.5 sm:text-xs md:px-3 lg:px-3.5"
              >
                <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden min-[380px]:inline">Need Help Now</span>
                <span className="min-[380px]:hidden">Help Now</span>
              </button>
            </div>
          </div>
        </header>

        <main
          className={cn(
            "min-w-0 flex-1",
            isCompanion
              ? "pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-4"
              : "pb-6 md:pb-12"
          )}
        >
          {children}
        </main>

        {!isCompanion && (
          <footer className="border-t border-[#E8E4DC] bg-[#F2EFE9]/70 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0">
            <div className="mx-auto flex max-w-[1240px] flex-col gap-3 px-4 py-4 text-[11px] text-[#5C6660] sm:px-6 sm:py-5 sm:text-xs lg:flex-row lg:items-center lg:justify-between lg:px-8">
              <p className="max-w-2xl leading-relaxed">
                Solace offers supportive AI reflection and evidence-informed coping tools. It is not a licensed therapist, medical diagnosis, or emergency service. In crisis, call or text{" "}
                <a
                  href="tel:988"
                  className="font-semibold text-[#9E3B33] underline underline-offset-2"
                >
                  988
                </a>{" "}
                (US/CA) or your local emergency number.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:shrink-0">
                <Link
                  href="/safety"
                  prefetch={true}
                  onClick={(e) => handleNavClick(e, "/safety")}
                  className="py-0.5 font-medium text-[#1C2421] hover:text-[#3B6E5C]"
                >
                  Safety Plan
                </Link>
                <button
                  type="button"
                  onMouseEnter={() => void loadAccountModal()}
                  onClick={() => openAccountModal("about")}
                  className="cursor-pointer py-0.5 font-medium text-[#1C2421] hover:text-[#3B6E5C]"
                >
                  AI &amp; Safety Ethics
                </button>
                <span className="rounded-full border border-[#E0DBD0] bg-white px-2.5 py-0.5 text-[10px] text-[#5C6660] sm:text-[11px]">
                  {engine.label}
                </span>
              </div>
            </div>
          </footer>
        )}

        {/* Mobile bottom tab navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-0.5 border-t border-[#E8E4DC] bg-[#F7F5F0]/95 px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = isRouteActive(activePath, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={(e) => handleNavClick(e, item.href)}
                onTouchStart={() => handleNavIntent(item.href)}
                aria-current={isRouteActive(pathname, item.href) ? "page" : undefined}
                className={cn(
                  "flex min-h-[46px] min-w-fit flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[10px] font-medium tracking-[-0.01em] transition active:scale-95 min-[400px]:text-[11px] min-[400px]:tracking-normal",
                  active
                    ? "bg-[#E6EFEA] font-semibold text-[#2F5A4B]"
                    : "text-[#6E7872] hover:text-[#1C2421]"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active && "stroke-[2.25]")} />
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {crisisOpen && (
          <CrisisDrawer
            key={crisisTab}
            open={crisisOpen}
            initialTab={crisisTab}
            onClose={() => setCrisisOpen(false)}
          />
        )}

        {accountOpen && (
          <AccountModal
            key={accountTab}
            open={accountOpen}
            initialTab={accountTab}
            session={session}
            engine={engine}
            onClose={() => setAccountOpen(false)}
            onSessionChanged={(msg) => {
              // Full reload guarantees Next.js's prefetched client router cache
              // is completely cleared across account switches and demo resets.
              clearClientCache();
              try {
                window.sessionStorage.setItem(TOAST_STORAGE_KEY, msg);
              } catch {
                // Ignore storage quota/privacy mode errors
              }
              window.location.reload();
            }}
          />
        )}

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-50 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-[#C5D9CE] bg-[#1C2421] px-4 py-2.5 text-xs font-medium text-white shadow-lg sm:rounded-full md:bottom-6 md:left-auto md:right-6 md:max-w-md md:translate-x-0 animate-solace-in"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9EC2B0]" />
            <span className="leading-snug">{toast}</span>
          </div>
        )}
      </div>
    </AppShellContext.Provider>
  );
}
