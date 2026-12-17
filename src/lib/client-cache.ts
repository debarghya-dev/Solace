"use client";

export type DataDomain =
  | "checkIns"
  | "conversations"
  | "journal"
  | "practices"
  | "insights"
  | "safety";

interface SnapshotEntry<T = unknown> {
  userId: string;
  data: T;
  versionKey: string;
}

const domainVersions: Record<DataDomain, number> = {
  checkIns: 0,
  conversations: 0,
  journal: 0,
  practices: 0,
  insights: 0,
  safety: 0,
};

const snapshots = new Map<string, SnapshotEntry>();

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function getDomainsVersionKey(domains: DataDomain[]): string {
  if (!isBrowser()) return domains.map(() => "0").join(":");
  return domains.map((d) => domainVersions[d]).join(":");
}

export function hasAnyDomainMutation(domains: DataDomain[]): boolean {
  if (!isBrowser()) return false;
  return domains.some((d) => domainVersions[d] > 0);
}

export function markDomainsDirty(domains: DataDomain[]): void {
  if (!isBrowser()) return;
  for (const d of domains) {
    domainVersions[d] += 1;
  }
}

export function getSnapshot<T>(
  userId: string,
  key: string
): { data: T; versionKey: string } | null {
  if (!isBrowser()) return null;
  const entry = snapshots.get(key);
  if (!entry || entry.userId !== userId) return null;
  return { data: entry.data as T, versionKey: entry.versionKey };
}

export function setSnapshot<T>(
  userId: string,
  key: string,
  data: T,
  domains: DataDomain[]
): void {
  if (!isBrowser()) return;
  snapshots.set(key, {
    userId,
    data,
    versionKey: getDomainsVersionKey(domains),
  });
}

export function deleteSnapshot(key: string): void {
  if (!isBrowser()) return;
  snapshots.delete(key);
}

export function isSnapshotStale(
  userId: string,
  key: string,
  domains: DataDomain[]
): boolean {
  if (!isBrowser()) return false;
  const entry = snapshots.get(key);
  if (!entry || entry.userId !== userId) {
    // No client snapshot yet: server-prefetched RSC data is only potentially stale
    // if a mutation occurred in this browser session.
    return hasAnyDomainMutation(domains);
  }
  return entry.versionKey !== getDomainsVersionKey(domains);
}

export function clearClientCache(): void {
  snapshots.clear();
  (Object.keys(domainVersions) as DataDomain[]).forEach((k) => {
    domainVersions[k] = 0;
  });
}
