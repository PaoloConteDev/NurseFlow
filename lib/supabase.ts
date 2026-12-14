import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let istanza: SupabaseClient | undefined;

export function recuperaClientSupabase(): SupabaseClient {
  if (istanza) return istanza;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chiave) throw new Error("Configurare URL e publishable key Supabase in .env.local.");
  istanza = createClient(url, chiave);
  return istanza;
}
