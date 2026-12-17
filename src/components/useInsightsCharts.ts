"use client";

import { useEffect, useSyncExternalStore } from "react";

type InsightsChartsModule = typeof import("./InsightsCharts");

let cachedModule: InsightsChartsModule | null = null;
let pendingPromise: Promise<InsightsChartsModule> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getClientSnapshot(): InsightsChartsModule | null {
  return cachedModule;
}

function getServerSnapshot(): InsightsChartsModule | null {
  return null;
}

export function preloadInsightsCharts(): Promise<InsightsChartsModule> {
  if (cachedModule) return Promise.resolve(cachedModule);
  if (!pendingPromise) {
    pendingPromise = import("./InsightsCharts")
      .then((mod) => {
        cachedModule = mod;
        listeners.forEach((fn) => fn());
        return mod;
      })
      .catch((err) => {
        pendingPromise = null;
        throw err;
      });
  }
  return pendingPromise;
}

export function useInsightsCharts(): InsightsChartsModule | null {
  const mod = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    if (!cachedModule) {
      void preloadInsightsCharts().catch(() => {});
    }
  }, []);

  return mod;
}
