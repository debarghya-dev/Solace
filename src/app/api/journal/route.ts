import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { journalEntries } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { analyzeText } from "@/lib/ai-engine";
import { assessSafety } from "@/lib/safety";

export const dynamic = "force-dynamic";

const createJournalSchema = z.object({
  title: z.string().trim().min(1, "Please give your entry a title.").max(140),
  content: z.string().trim().min(1, "Write a few words before saving.").max(10000),
  moodTag: z.string().trim().min(1).max(32).default("Steady"),
  promptType: z.string().trim().min(1).max(32).default("free"),
});

export async function GET(req: Request) {
  try {
    const { user } = await getActiveSession();
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const filter = (url.searchParams.get("filter") ?? "all").trim().toLowerCase();

    const rows = await db
      .select()
      .from(journalEntries)
      .where(eq(journalEntries.userId, user.id))
      .orderBy(desc(journalEntries.createdAt))
      .limit(100);

    const filtered = rows.filter((entry) => {
      if (filter === "reframed" && !entry.aiReframe) return false;
      if (
        filter !== "all" &&
        filter !== "reframed" &&
        entry.moodTag.toLowerCase() !== filter
      ) {
        return false;
      }
      if (q) {
        const hay = `${entry.title} ${entry.content} ${entry.moodTag}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    return NextResponse.json({ entries: filtered });
  } catch (err) {
    console.error("GET /api/journal failed:", err);
    return NextResponse.json({ error: "Could not load journal entries." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await getActiveSession();
    const body = await req.json().catch(() => null);
    const parsed = createJournalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid journal entry." },
        { status: 400 }
      );
    }

    const { title, content, moodTag, promptType } = parsed.data;
    const safety = assessSafety(`${title}. ${content}`);
    const analysis = analyzeText(`${moodTag} ${title}. ${content}`);

    const [created] = await db
      .insert(journalEntries)
      .values({
        userId: user.id,
        title,
        content,
        moodTag,
        promptType,
        sentimentScore: safety.crisisFlagged ? -0.95 : analysis.sentimentScore,
        cognitiveDistortions: [],
        aiReframe: null,
        crisisFlagged: safety.crisisFlagged,
      })
      .returning();

    return NextResponse.json({ entry: created, safety }, { status: 201 });
  } catch (err) {
    console.error("POST /api/journal failed:", err);
    return NextResponse.json({ error: "Could not save journal entry." }, { status: 500 });
  }
}
