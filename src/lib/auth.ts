import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, type User } from "@/db/schema";
import { ensureDemoUserSeeded } from "@/db/seed-data";

export const SESSION_COOKIE_NAME = "solace_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  isDemo: boolean;
  preferredMode: string;
}

export interface ActiveSession {
  user: PublicUser;
  authenticated: boolean;
  isDemo: boolean;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    isDemo: user.isDemo,
    preferredMode: user.preferredMode,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function isHttpsRequest(req?: Request): boolean {
  if (!req) return false;
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function createSession(userId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
  req?: Request
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    expires: expiresAt,
  });
}

const SESSION_CACHE_TTL_MS = 30_000;
const SESSION_CACHE_MAX = 500;

interface CachedSessionEntry {
  user: PublicUser;
  expiresAtMs: number;
  cachedUntilMs: number;
}

const globalForAuth = globalThis as typeof globalThis & {
  __solaceSessionCache?: Map<string, CachedSessionEntry>;
};

const sessionCache =
  globalForAuth.__solaceSessionCache ?? new Map<string, CachedSessionEntry>();
globalForAuth.__solaceSessionCache = sessionCache;

export async function clearSessionCookie(req?: Request): Promise<void> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (raw) {
    const tokenHash = hashToken(raw);
    sessionCache.delete(tokenHash);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
}

/**
 * Resolves the active user for either a private authenticated session
 * or the isolated, seeded public demo sanctuary (for seamless hackathon exploration).
 * Deduplicated per request via React `cache()` with a short in-memory lookup cache.
 */
export const getActiveSession = cache(async (): Promise<ActiveSession> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const nowMs = Date.now();
    const cached = sessionCache.get(tokenHash);
    if (cached && cached.cachedUntilMs > nowMs && cached.expiresAtMs > nowMs) {
      return {
        user: cached.user,
        authenticated: true,
        isDemo: cached.user.isDemo,
      };
    }

    const now = new Date(nowMs);
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        isDemo: users.isDemo,
        preferredMode: users.preferredMode,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);

    if (rows[0]) {
      const publicUser: PublicUser = {
        id: rows[0].id,
        email: rows[0].email,
        displayName: rows[0].displayName,
        isDemo: rows[0].isDemo,
        preferredMode: rows[0].preferredMode,
      };
      if (sessionCache.size >= SESSION_CACHE_MAX) {
        const oldestKey = sessionCache.keys().next().value;
        if (oldestKey) sessionCache.delete(oldestKey);
      }
      sessionCache.set(tokenHash, {
        user: publicUser,
        expiresAtMs: rows[0].expiresAt.getTime(),
        cachedUntilMs: nowMs + SESSION_CACHE_TTL_MS,
      });
      return {
        user: publicUser,
        authenticated: true,
        isDemo: publicUser.isDemo,
      };
    }

    sessionCache.delete(tokenHash);
  }

  const demoUser = await ensureDemoUserSeeded();
  return {
    user: toPublicUser(demoUser),
    authenticated: false,
    isDemo: true,
  };
});
