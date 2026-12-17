import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { isValidUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z.enum(["listen", "cbt", "ground"]).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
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

    const thread = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversation.id))
      .orderBy(asc(messages.createdAt));

    return NextResponse.json({ conversation, messages: thread });
  } catch (err) {
    console.error("GET /api/conversations/[id] failed:", err);
    return NextResponse.json({ error: "Could not load conversation." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
    }

    const { user } = await getActiveSession();
    const updates: Partial<typeof conversations.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.mode !== undefined) updates.mode = parsed.data.mode;

    const [updated] = await db
      .update(conversations)
      .set(updates)
      .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }

    return NextResponse.json({ conversation: updated });
  } catch (err) {
    console.error("PATCH /api/conversations/[id] failed:", err);
    return NextResponse.json({ error: "Could not update conversation." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
    }

    const { user } = await getActiveSession();
    const [deleted] = await db
      .delete(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
      .returning({ id: conversations.id });

    if (!deleted) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/conversations/[id] failed:", err);
    return NextResponse.json({ error: "Could not delete conversation." }, { status: 500 });
  }
}
