import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { getSessionContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const context = await getSessionContext();
  if (!context) redirect("/login");
  if (!context.profile.onboarded) redirect("/onboarding");

  return <AppShell profile={context.profile}>{children}</AppShell>;
}
