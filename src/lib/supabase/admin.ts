import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  getSupabaseUrl,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "./env";

let adminClient: SupabaseClient | null = null;

export function createAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) return null;
  if (!adminClient) {
    adminClient = createClient(
      getSupabaseUrl(),
      (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim(),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  }
  return adminClient;
}
