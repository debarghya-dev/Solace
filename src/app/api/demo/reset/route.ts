import { NextResponse } from "next/server";
import { getActiveSession, toPublicUser } from "@/lib/auth";
import { ensureDemoUserSeeded } from "@/db/seed-data";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const session = await getActiveSession();
    if (!session.isDemo) {
      return NextResponse.json(
        { error: "Demo reset is only available inside the public demo workspace." },
        { status: 403 }
      );
    }
    const demoUser = await ensureDemoUserSeeded({ forceReset: true });
    return NextResponse.json({
      ok: true,
      user: toPublicUser(demoUser),
    });
  } catch (err) {
    console.error("POST /api/demo/reset failed:", err);
    return NextResponse.json({ error: "Could not reset demo data." }, { status: 500 });
  }
}
