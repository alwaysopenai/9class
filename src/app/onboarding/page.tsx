import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { getSessionContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const context = await getSessionContext();
  if (!context) redirect("/login");
  if (context.profile.onboarded) redirect("/dashboard");

  return <OnboardingFlow profile={context.profile} />;
}
