import { eq } from "drizzle-orm";
import { db } from "@/db";
import { safetyPlans } from "@/db/schema";
import { getActiveSession } from "@/lib/auth";
import { SafetyPlanView } from "@/components/SafetyPlanView";

export const dynamic = "force-dynamic";

export default async function SafetyPage() {
  const { user } = await getActiveSession();
  const [plan] = await db
    .select({
      warningSigns: safetyPlans.warningSigns,
      copingSteps: safetyPlans.copingSteps,
      reasonsToStay: safetyPlans.reasonsToStay,
      safeEnvironment: safetyPlans.safeEnvironment,
      trustedContacts: safetyPlans.trustedContacts,
      professionalContact: safetyPlans.professionalContact,
    })
    .from(safetyPlans)
    .where(eq(safetyPlans.userId, user.id))
    .limit(1);

  return (
    <SafetyPlanView
      key={user.id}
      initialPlan={{
        warningSigns: plan?.warningSigns ?? [],
        copingSteps: plan?.copingSteps ?? [],
        reasonsToStay: plan?.reasonsToStay ?? [],
        safeEnvironment: plan?.safeEnvironment ?? [],
        trustedContacts: plan?.trustedContacts ?? [],
        professionalContact: plan?.professionalContact ?? "",
      }}
    />
  );
}
