import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { conversations, messages, moodCheckIns } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import {
  analyzeText,
  generateCompanionReply,
  generateConversationTitle,
} from "@/lib/ai-engine";
import type { CompanionMode } from "@/lib/constants";
import { assessSafety } from "@/lib/safety";
import { isValidUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Please enter a message.").max(4000),
  mode: z.enum(["listen", "cbt", "ground"]).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message." },
        { status: 400 }
      );
    }

    const { user } = await getActiveSession();
    const [conversation] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
      .limit(1);

    if (!conversation) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }

    const activeMode = (parsed.data.mode ?? conversation.mode ?? "listen") as CompanionMode;
    const userContent = parsed.data.content;

    const [priorMessages, latestMoodRows] = await Promise.all([
      db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversation.id))
        .orderBy(asc(messages.createdAt)),
      db
        .select()
        .from(moodCheckIns)
        .where(eq(moodCheckIns.userId, user.id))
        .orderBy(desc(moodCheckIns.createdAt))
        .limit(1),
    ]);

    const userSafety = assessSafety(userContent);
    const userAnalysis = analyzeText(userContent);

    const reply = await generateCompanionReply({
      displayName: user.displayName,
      mode: activeMode,
      userMessage: userContent,
      history: priorMessages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      })),
      latestMood: latestMoodRows[0]
        ? {
            moodScore: latestMoodRows[0].moodScore,
            moodLabel: latestMoodRows[0].moodLabel,
            emotions: latestMoodRows[0].emotions,
            sleepHours: latestMoodRows[0].sleepHours,
          }
        : null,
    });

    const userCreatedAt = new Date();
    const assistantCreatedAt = new Date(userCreatedAt.getTime() + 50);

    const [userMessage] = await db
      .insert(messages)
      .values({
        conversationId: conversation.id,
        role: "user",
        content: userContent,
        detectedEmotion: userSafety.crisisFlagged ? "In distress" : userAnalysis.emotion,
        sentimentScore: userSafety.crisisFlagged ? -0.95 : userAnalysis.sentimentScore,
        cognitiveDistortions: userSafety.crisisFlagged ? [] : userAnalysis.distortions,
        riskLevel: userSafety.riskLevel,
        crisisFlagged: userSafety.crisisFlagged,
        createdAt: userCreatedAt,
      })
      .returning();

    const [assistantMessage] = await db
      .insert(messages)
      .values({
        conversationId: conversation.id,
        role: "assistant",
        content: reply.content,
        detectedEmotion: reply.detectedEmotion,
        sentimentScore: reply.sentimentScore,
        cognitiveDistortions: reply.cognitiveDistortions,
        riskLevel: reply.riskLevel,
        crisisFlagged: reply.crisisFlagged,
        suggestedExercise: reply.suggestedExercise,
        engine: reply.engine,
        createdAt: assistantCreatedAt,
      })
      .returning();

    const shouldRename =
      priorMessages.length === 0 &&
      (conversation.title === "New reflection" || conversation.title.trim() === "");

    const [updatedConversation] = await db
      .update(conversations)
      .set({
        title: shouldRename ? generateConversationTitle(userContent) : conversation.title,
        mode: activeMode,
        crisisFlagged: conversation.crisisFlagged || reply.crisisFlagged,
        updatedAt: assistantCreatedAt,
      })
      .where(eq(conversations.id, conversation.id))
      .returning();

    return NextResponse.json(
      {
        conversation: updatedConversation,
        userMessage,
        assistantMessage,
        safety: userSafety,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/conversations/[id]/messages failed:", err);
    return NextResponse.json({ error: "Could not send message." }, { status: 500 });
  }
}
