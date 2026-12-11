export function getSupabaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
}

export function getSupabaseAnonKey(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
}

function looksConfigured(value: string): boolean {
  return Boolean(value) && !value.includes("YOUR_") && value.length > 12;
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  return (
    looksConfigured(url) &&
    url.startsWith("https://") &&
    looksConfigured(key)
  );
}

export function isGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  return Boolean(key) && !key.includes("YOUR_") && key.length > 12;
}

export function isTenorConfigured(): boolean {
  const key = (process.env.TENOR_API_KEY ?? "").trim();
  return Boolean(key) && !key.includes("YOUR_") && key.length > 8;
}

export function isServiceRoleConfigured(): boolean {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return Boolean(key) && !key.includes("YOUR_") && key.length > 20;
}

export function getSiteUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (configured && !configured.includes("YOUR_")) {
    return configured.replace(/\/$/, "");
  }
  return "http://localhost:3000";
}
