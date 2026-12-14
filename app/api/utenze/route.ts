import { createClient } from "@supabase/supabase-js";
import { gestisciRichiestaUtenze, rispostaUtenze } from "@/lib/server/utenze";

export const dynamic = "force-dynamic";

function gestisci(request: Request): Promise<Response> | Response {
  if (!request.headers.get("Authorization")) return rispostaUtenze({ errore: "Accesso richiesto." }, 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const pubblica = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const segreta = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !pubblica) return rispostaUtenze({ errore: "Connessione a Supabase da configurare sul server." }, 503);
  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  return gestisciRichiestaUtenze(request,
    (token) => createClient(url, pubblica, { auth, global: { headers: { Authorization: `Bearer ${token}` } } }),
    () => segreta ? createClient(url, segreta, { auth }) : null,
  );
}

export const GET = gestisci;
export const POST = gestisci;
export const DELETE = gestisci;
