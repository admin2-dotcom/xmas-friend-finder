import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Server-side Supabase client using the service-role key. Never import in client code. */
export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  }
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

export type Participant = {
  id: string;
  name: string;
  department: string;
  mobile: string;
  email: string;
};

export type Assignment = {
  giver_id: string;
  receiver_id: string;
  revealed_at: string | null;
};
