import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Only the public URL and anon key are used here. The service-role key must never be in the frontend.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const authConfigured = Boolean(url && anon);

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient | null {
  if (!authConfigured) return null;
  client ??= createClient(url as string, anon as string);
  return client;
}
