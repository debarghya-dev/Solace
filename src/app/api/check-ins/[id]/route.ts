import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { moodCheckIns } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { isValidUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid check-in ID." }, { status: 400 });
    }

    const { user } = await getActiveSession();
    const [deleted] = await db
      .delete(moodCheckIns)
      .where(and(eq(moodCheckIns.id, id), eq(moodCheckIns.userId, user.id)))
      .returning({ id: moodCheckIns.id });

    if (!deleted) {
      return NextResponse.json({ error: "Check-in not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/check-ins/[id] failed:", err);
    return NextResponse.json({ error: "Could not delete check-in." }, { status: 500 });
  }
}
