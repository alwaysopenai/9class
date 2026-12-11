import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/settings-form";
import { getSessionContext } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");

  return (
    <SettingsForm
      profile={context.profile}
      aiConfigured={isGeminiConfigured()}
    />
  );
}
