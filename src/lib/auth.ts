import { cache } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createAdminClient } from "./supabase/admin";
import { isSupabaseConfigured } from "./supabase/env";
import { createClient } from "./supabase/server";
import type { Profile } from "./types";

export interface SessionContext {
  supabase: SupabaseClient;
  user: User;
  profile: Profile;
}

function fallbackName(user: User): string {
  const metadataName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name.trim()
      : "";
  if (metadataName) return metadataName;
  const prefix = user.email?.split("@")[0]?.replace(/[._-]+/g, " ").trim();
  return prefix ? prefix.slice(0, 80) : "Student";
}

/**
 * Returns the signed-in user with a real profile row.
 * The only way to become admin is to match ADMIN_EMAIL on the server.
 */
// cache() dedupes this within one request: the app layout and the page
// both ask for the session, but the auth check + profile read (round
// trips to the database in Sydney) now happen only once per navigation.
export const getSessionContext = cache(
  async (): Promise<SessionContext | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  let { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    const { data: inserted } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        email: user.email ?? null,
        display_name: fallbackName(user),
      })
      .select("*")
      .single();
    profile = inserted;
  }

  if (!profile) return null;

  const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const email = (user.email ?? "").trim().toLowerCase();
  const shouldBeAdmin = Boolean(adminEmail) && email === adminEmail;
  // ADMIN_EMAIL is the source of truth. Removing it must not leave a stale
  // admin behind, so any mismatch is treated as a demotion.
  const shouldBeDemoted = profile.role === "admin" && !shouldBeAdmin;

  if (shouldBeAdmin && profile.role !== "admin") {
    const admin = createAdminClient();
    if (admin) {
      const { data: updated } = await admin
        .from("profiles")
        .update({ role: "admin" })
        .eq("id", user.id)
        .select("*")
        .single();
      if (updated) profile = updated;
    }
  } else if (shouldBeDemoted) {
    const admin = createAdminClient();
    if (admin) {
      const { data: updated } = await admin
        .from("profiles")
        .update({ role: "student" })
        .eq("id", user.id)
        .select("*")
        .single();
      if (updated) profile = updated;
    }
  }

  // ADMIN_EMAIL is the source of truth for this request. A matching email
  // is admin even when the service-role promotion above could not write
  // the row (for example a misconfigured service key), so a broken key
  // cannot lock the owner out of the admin area. Removing the email still
  // demotes a stale admin row below.
  const effectiveProfile = shouldBeAdmin
    ? { ...profile, role: "admin" as const }
    : shouldBeDemoted && profile.role === "admin"
      ? { ...profile, role: "student" as const }
      : profile;

    return {
      supabase,
      user,
      profile: effectiveProfile as Profile,
    };
  },
);

export async function getAdminContext(): Promise<SessionContext | null> {
  const context = await getSessionContext();
  if (!context || context.profile.role !== "admin") return null;
  return context;
}
