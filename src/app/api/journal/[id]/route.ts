import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { journalEntries } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { analyzeText } from "@/lib/ai-engine";
import { assessSafety } from "@/lib/safety";
import { isValidUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

const updateJournalSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  content: z.string().trim().min(1).max(10000).optional(),
  moodTag: z.string().trim().min(1).max(32).optional(),
  promptType: z.string().trim().min(1).max(32).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid journal entry ID." }, { status: 400 });
    }

    const { user } = await getActiveSession();
    const [entry] = await db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)))
      .limit(1);

    if (!entry) {
      return NextResponse.json({ error: "Journal entry not found." }, { status: 404 });
    }

    return NextResponse.json({ entry });
  } catch (err) {
    console.error("GET /api/journal/[id] failed:", err);
    return NextResponse.json({ error: "Could not load journal entry." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid journal entry ID." }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const parsed = updateJournalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
        { status: 400 }
      );
    }

    const { user } = await getActiveSession();
    const [existing] = await db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Journal entry not found." }, { status: 404 });
    }

    const nextTitle = parsed.data.title ?? existing.title;
    const nextContent = parsed.data.content ?? existing.content;
    const nextMood = parsed.data.moodTag ?? existing.moodTag;
    const nextPrompt = parsed.data.promptType ?? existing.promptType;

    const safety = assessSafety(`${nextTitle}. ${nextContent}`);
    const analysis = analyzeText(`${nextMood} ${nextTitle}. ${nextContent}`);

    const [updated] = await db
      .update(journalEntries)
      .set({
        title: nextTitle,
        content: nextContent,
        moodTag: nextMood,
        promptType: nextPrompt,
        sentimentScore: safety.crisisFlagged ? -0.95 : analysis.sentimentScore,
        crisisFlagged: safety.crisisFlagged,
        updatedAt: new Date(),
      })
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)))
      .returning();

    return NextResponse.json({ entry: updated, safety });
  } catch (err) {
    console.error("PATCH /api/journal/[id] failed:", err);
    return NextResponse.json({ error: "Could not update journal entry." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid journal entry ID." }, { status: 400 });
    }

    const { user } = await getActiveSession();
    const [deleted] = await db
      .delete(journalEntries)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)))
      .returning({ id: journalEntries.id });

    if (!deleted) {
      return NextResponse.json({ error: "Journal entry not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/journal/[id] failed:", err);
    return NextResponse.json({ error: "Could not delete journal entry." }, { status: 500 });
  }
}
