import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { conversations } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z.enum(["listen", "cbt", "ground"]).default("listen"),
});

export async function GET() {
  try {
    const { user } = await getActiveSession();
    const rows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, user.id))
      .orderBy(desc(conversations.updatedAt))
      .limit(50);

    return NextResponse.json({ conversations: rows });
  } catch (err) {
    console.error("GET /api/conversations failed:", err);
    return NextResponse.json({ error: "Could not load conversations." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await getActiveSession();
    const body = await req.json().catch(() => ({}));
    const parsed = createConversationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid conversation payload." },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(conversations)
      .values({
        userId: user.id,
        title: parsed.data.title || "New reflection",
        mode: parsed.data.mode,
        crisisFlagged: false,
      })
      .returning();

    return NextResponse.json({ conversation: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/conversations failed:", err);
    return NextResponse.json({ error: "Could not create conversation." }, { status: 500 });
  }
}
