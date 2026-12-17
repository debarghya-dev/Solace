import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import type { CompanionMode } from "@/lib/constants";
import { CompanionView } from "@/components/CompanionView";

export const dynamic = "force-dynamic";

export default async function CompanionPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string; mode?: string; new?: string }>;
}) {
  const [params, { user }] = await Promise.all([searchParams, getActiveSession()]);
  const startFresh = Boolean(params.prompt || params.new === "1");

  const latestConvId = db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.userId, user.id))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);

  const [convRows, initialMsgRows] = await Promise.all([
    db
      .select({
        id: conversations.id,
        title: conversations.title,
        mode: conversations.mode,
        crisisFlagged: conversations.crisisFlagged,
        createdAt: conversations.createdAt,
        updatedAt: conversations.updatedAt,
      })
      .from(conversations)
      .where(eq(conversations.userId, user.id))
      .orderBy(desc(conversations.updatedAt))
      .limit(50),
    startFresh
      ? Promise.resolve([])
      : db
          .select({
            id: messages.id,
            conversationId: messages.conversationId,
            role: messages.role,
            content: messages.content,
            detectedEmotion: messages.detectedEmotion,
            sentimentScore: messages.sentimentScore,
            cognitiveDistortions: messages.cognitiveDistortions,
            riskLevel: messages.riskLevel,
            crisisFlagged: messages.crisisFlagged,
            suggestedExercise: messages.suggestedExercise,
            engine: messages.engine,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .where(inArray(messages.conversationId, latestConvId))
          .orderBy(asc(messages.createdAt)),
  ]);

  const activeConv = startFresh ? null : convRows[0] ?? null;
  const msgRows = activeConv
    ? initialMsgRows.filter((m) => m.conversationId === activeConv.id)
    : [];

  const validMode: CompanionMode | undefined =
    params.mode === "listen" || params.mode === "cbt" || params.mode === "ground"
      ? params.mode
      : undefined;

  return (
    <CompanionView
      key={`${user.id}-${startFresh ? "new" : "latest"}-${params.prompt ?? ""}-${params.mode ?? ""}`}
      initialConversations={convRows.map((c) => ({
        id: c.id,
        title: c.title,
        mode: c.mode,
        crisisFlagged: c.crisisFlagged,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      }))}
      initialActiveId={activeConv?.id ?? null}
      initialMessages={msgRows.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        role: m.role,
        content: m.content,
        detectedEmotion: m.detectedEmotion,
        sentimentScore: m.sentimentScore,
        cognitiveDistortions: m.cognitiveDistortions,
        riskLevel: m.riskLevel,
        crisisFlagged: m.crisisFlagged,
        suggestedExercise: m.suggestedExercise,
        engine: m.engine,
        createdAt: m.createdAt.toISOString(),
      }))}
      initialPrompt={params.prompt ?? ""}
      initialMode={validMode}
      startFresh={startFresh}
    />
  );
}
