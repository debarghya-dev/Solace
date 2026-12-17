import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { safetyPlans, users } from "@/db/schema";
import {
  createSession,
  hashPassword,
  setSessionCookie,
  toPublicUser,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  displayName: z.string().trim().min(1, "Please enter your name.").max(60),
  email: z.string().trim().toLowerCase().email("Please enter a valid email.").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
        { status: 400 }
      );
    }

    const { displayName, email, password } = parsed.data;

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with that email already exists." },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(users)
      .values({
        displayName,
        email,
        passwordHash: hashPassword(password),
        isDemo: false,
        preferredMode: "listen",
      })
      .returning();

    // Initialize a clean starter safety plan for the new private space
    await db
      .insert(safetyPlans)
      .values({
        userId: created.id,
        warningSigns: [],
        copingSteps: ["Take 4 slow rounds of Box Breathing", "Step outside for fresh air and water"],
        reasonsToStay: [],
        safeEnvironment: [],
        trustedContacts: [],
        professionalContact: "",
      })
      .onConflictDoNothing();

    const { token, expiresAt } = await createSession(created.id);
    await setSessionCookie(token, expiresAt, req);

    return NextResponse.json(
      {
        user: toPublicUser(created),
        authenticated: true,
        isDemo: false,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/auth/register failed:", err);
    return NextResponse.json({ error: "Could not create account." }, { status: 500 });
  }
}
