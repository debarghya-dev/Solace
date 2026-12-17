import { getActiveSession } from "@/lib/auth";
import { computeInsights } from "@/lib/insights";
import { InsightsView } from "@/components/InsightsView";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const { user } = await getActiveSession();
  const insights = await computeInsights(user.id, 14);
  return <InsightsView key={user.id} initialInsights={insights} />;
}
