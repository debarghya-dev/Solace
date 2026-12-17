import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { JournalView } from "@/components/JournalView";

export const dynamic = "force-dynamic";

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  const [params, { user }] = await Promise.all([searchParams, getActiveSession()]);

  const rows = await db
    .select({
      id: journalEntries.id,
      title: journalEntries.title,
      promptType: journalEntries.promptType,
      content: journalEntries.content,
      moodTag: journalEntries.moodTag,
      sentimentScore: journalEntries.sentimentScore,
      cognitiveDistortions: journalEntries.cognitiveDistortions,
      aiReframe: journalEntries.aiReframe,
      crisisFlagged: journalEntries.crisisFlagged,
      createdAt: journalEntries.createdAt,
      updatedAt: journalEntries.updatedAt,
    })
    .from(journalEntries)
    .where(eq(journalEntries.userId, user.id))
    .orderBy(desc(journalEntries.createdAt))
    .limit(100);

  return (
    <JournalView
      key={`${user.id}-${params.entry ?? "default"}`}
      initialEntries={rows.map((r) => ({
        id: r.id,
        title: r.title,
        promptType: r.promptType,
        content: r.content,
        moodTag: r.moodTag,
        sentimentScore: r.sentimentScore,
        cognitiveDistortions: r.cognitiveDistortions,
        aiReframe: r.aiReframe,
        crisisFlagged: r.crisisFlagged,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }))}
      initialSelectedId={params.entry ?? null}
    />
  );
}
