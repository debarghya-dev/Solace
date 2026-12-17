import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { safetyPlans } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const safetyPlanSchema = z.object({
  warningSigns: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
  copingSteps: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
  reasonsToStay: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
  safeEnvironment: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
  trustedContacts: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        name: z.string().trim().min(1).max(80),
        relationship: z.string().trim().max(80).default(""),
        phone: z.string().trim().min(1).max(40),
      })
    )
    .max(8)
    .default([]),
  professionalContact: z.string().trim().max(240).default(""),
});

export async function GET() {
  try {
    const { user } = await getActiveSession();
    const [plan] = await db
      .select()
      .from(safetyPlans)
      .where(eq(safetyPlans.userId, user.id))
      .limit(1);

    return NextResponse.json({
      plan: plan ?? {
        id: null,
        userId: user.id,
        warningSigns: [],
        copingSteps: [],
        reasonsToStay: [],
        safeEnvironment: [],
        trustedContacts: [],
        professionalContact: "",
        updatedAt: null,
      },
    });
  } catch (err) {
    console.error("GET /api/safety-plan failed:", err);
    return NextResponse.json({ error: "Could not load safety plan." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const { user } = await getActiveSession();
    const body = await req.json().catch(() => null);
    const parsed = safetyPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid safety plan." },
        { status: 400 }
      );
    }

    const now = new Date();
    const [saved] = await db
      .insert(safetyPlans)
      .values({
        userId: user.id,
        ...parsed.data,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: safetyPlans.userId,
        set: {
          ...parsed.data,
          updatedAt: now,
        },
      })
      .returning();

    return NextResponse.json({ plan: saved });
  } catch (err) {
    console.error("PUT /api/safety-plan failed:", err);
    return NextResponse.json({ error: "Could not save safety plan." }, { status: 500 });
  }
}
