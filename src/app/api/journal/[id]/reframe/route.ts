import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { generateJournalReframe } from "@/lib/ai-engine";
import { isValidUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(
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

    const result = await generateJournalReframe({
      title: entry.title,
      content: entry.content,
      moodTag: entry.moodTag,
    });

    const [updated] = await db
      .update(journalEntries)
      .set({
        aiReframe: result.reframe,
        sentimentScore: result.sentimentScore,
        cognitiveDistortions: result.cognitiveDistortions,
        crisisFlagged: result.crisisFlagged,
        updatedAt: new Date(),
      })
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)))
      .returning();

    return NextResponse.json({ entry: updated });
  } catch (err) {
    console.error("POST /api/journal/[id]/reframe failed:", err);
    return NextResponse.json({ error: "Could not generate CBT reframe." }, { status: 500 });
  }
}
