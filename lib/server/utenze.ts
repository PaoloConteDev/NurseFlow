// Importare esclusivamente dal server. Le factory permettono test senza account reali.
import type { SupabaseClient } from "@supabase/supabase-js";

export function rispostaUtenze(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", "Vary": "Authorization" } });
}

export async function gestisciRichiestaUtenze(
  request: Request,
  clientUtente: (token: string) => SupabaseClient,
  clientAmministrativo: () => SupabaseClient | null,
): Promise<Response> {
  try {
    const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return rispostaUtenze({ errore: "Accesso richiesto." }, 401);
    const utente = clientUtente(token);
    const { data: autenticazione, error: erroreAuth } = await utente.auth.getUser(token);
    if (erroreAuth || !autenticazione.user) return rispostaUtenze({ errore: "Sessione non valida. Accedi nuovamente." }, 401);
    const { data: profilo, error: erroreProfilo } = await utente.from("profili").select("ruolo").eq("id", autenticazione.user.id).maybeSingle();
    if (erroreProfilo) return rispostaUtenze({ errore: "Verifica dei permessi non disponibile. Riprova." }, 503);
    if (profilo?.ruolo !== "amministratore") return rispostaUtenze({ errore: "Operazione riservata agli amministratori." }, 403);

    if (request.method === "GET") {
      const pagina = Number(new URL(request.url).searchParams.get("pagina") ?? "1");
      if (!Number.isSafeInteger(pagina) || pagina < 1) return rispostaUtenze({ errore: "Pagina non valida." }, 400);
      const admin = clientAmministrativo();
      if (!admin) return rispostaUtenze({ errore: "Gestione utenze da configurare: impostare SUPABASE_SERVICE_ROLE_KEY esclusivamente sul server." }, 503);
      const { data, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: 50 });
      if (error) return rispostaUtenze({ errore: "Caricamento delle utenze non riuscito." }, 502);
      const ids = data.users.map((u) => u.id);
      const profili = ids.length ? await admin.from("profili").select("id,nome_completo,ruolo").in("id", ids) : { data: [], error: null };
      if (profili.error) return rispostaUtenze({ errore: "Caricamento dei profili non riuscito." }, 502);
      const perId = new Map((profili.data ?? []).map((p) => [p.id, p]));
      return rispostaUtenze({
        utenti: data.users.map((u) => ({ id: u.id, email: u.email ?? null, creato_il: u.created_at, ultimo_accesso: u.last_sign_in_at ?? null, nome_completo: perId.get(u.id)?.nome_completo ?? null, ruolo: perId.get(u.id)?.ruolo ?? null })),
        // Calcolarla dalla pagina richiesta: alcune versioni del client Auth
        // troncano i numeri a due cifre durante il parsing dell'header Link.
        utenteCorrenteId: autenticazione.user.id,
        pagina, prossimaPagina: data.users.length === 50 && (!data.total || pagina * 50 < data.total) ? pagina + 1 : null,
        totale: data.total || ((pagina - 1) * 50 + data.users.length),
      });
    }
    if (request.method !== "POST" && request.method !== "DELETE") return rispostaUtenze({ errore: "Metodo non supportato." }, 405);
    let body: unknown;
    try { body = await request.json(); } catch { return rispostaUtenze({ errore: "Dati non validi." }, 400); }
    if (!body || typeof body !== "object") return rispostaUtenze({ errore: "Dati non validi." }, 400);
    async function avvia(azione: string, email: string | null, id: string | null) {
      const { data, error } = await utente.rpc("avvia_operazione_utenza", { p_azione: azione, p_email: email, p_utente_id: id });
      if (error) return { risposta: rispostaUtenze({ errore: error.code === "PGRST202" ? "Aggiornamento database necessario: esegui supabase/12_collaboratori_log.sql nel SQL Editor, poi riprova." : error.message }, error.code === "PGRST202" ? 503 : 409) };
      if (typeof data !== "string") return { risposta: rispostaUtenze({ errore: "Registrazione operazione non disponibile. Nessuna utenza modificata." }, 503) };
      return { id: data };
    }
    async function completa(richiestaId: string, esito: string, id: string | null): Promise<boolean> {
      try {
        const { error } = await utente.rpc("completa_operazione_utenza", { p_richiesta_id: richiestaId, p_esito: esito, p_utente_id: id });
        return !error;
      } catch { return false; }
    }
    const avvisoLog = "Il risultato dell’operazione non è stato collegato alla richiesta nel Log. Gli eventi del database restano registrati; ricarica il Log per verificarli.";
    if (request.method === "DELETE") {
      const { id } = body as Record<string, unknown>;
      if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return rispostaUtenze({ errore: "Identificativo utenza non valido." }, 400);
      if (id.toLowerCase() === autenticazione.user.id.toLowerCase()) return rispostaUtenze({ errore: "Non puoi eliminare l’account con cui sei collegato." }, 409);
      const admin = clientAmministrativo();
      if (!admin) return rispostaUtenze({ errore: "Gestione utenze da configurare: impostare SUPABASE_SERVICE_ROLE_KEY esclusivamente sul server." }, 503);
      const registrazione = await avvia("eliminazione", null, id);
      if (registrazione.risposta) return registrazione.risposta;
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) {
        await completa(registrazione.id!, "errore", id);
        return rispostaUtenze({ errore: "Eliminazione non riuscita. L’account potrebbe essere già stato rimosso o avere dati collegati che ne impediscono la cancellazione." }, 502);
      }
      const registrato = await completa(registrazione.id!, "successo", id);
      return rispostaUtenze({ id, ...(registrato ? {} : { avviso: avvisoLog }) });
    }
    const { email, password, ruolo } = body as Record<string, unknown>;
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      || typeof password !== "string" || password.length < 8 || password.length > 128
      || (ruolo !== "amministratore" && ruolo !== "visualizzatore" && ruolo !== "collaboratore")) {
      return rispostaUtenze({ errore: "Indica email valida, password da 8 a 128 caratteri e un ruolo abilitato." }, 400);
    }
    const admin = clientAmministrativo();
    if (!admin) return rispostaUtenze({ errore: "Gestione utenze da configurare: impostare SUPABASE_SERVICE_ROLE_KEY esclusivamente sul server." }, 503);
    const registrazione = await avvia("creazione", email.trim(), null);
    if (registrazione.risposta) return registrazione.risposta;
    const { data, error } = await admin.auth.admin.createUser({ email: email.trim(), password, email_confirm: true });
    if (error || !data.user) {
      await completa(registrazione.id!, "errore", null);
      const duplicata = error?.code === "email_exists" || error?.code === "user_already_exists";
      return rispostaUtenze({ errore: duplicata ? "Esiste già un account con questa email." : "Creazione non riuscita. Verifica email e requisiti della password del progetto Supabase." }, duplicata ? 409 : 400);
    }
    // Auth e profilo sono due servizi: compensare un errore senza lasciare account incompleti.
    let erroreSalvataggio = false;
    try {
      const { error: erroreInserimento } = await admin.from("profili").insert({ id: data.user.id, ruolo });
      erroreSalvataggio = Boolean(erroreInserimento);
    } catch { erroreSalvataggio = true; }
    if (erroreSalvataggio) {
      try {
        const { error: erroreRollback } = await admin.auth.admin.deleteUser(data.user.id);
        if (!erroreRollback) {
          await completa(registrazione.id!, "annullata", data.user.id);
          return rispostaUtenze({ errore: "Profilo non salvato; creazione annullata. Riprova." }, 502);
        }
      } catch { /* Gestione esplicita sotto: nessuna falsa conferma di rollback. */ }
      await completa(registrazione.id!, "errore", data.user.id);
      return rispostaUtenze({ errore: "Account Auth creato, ma profilo non salvato e annullamento non riuscito. Verifica l'account in Supabase prima di riprovare." }, 502);
    }
    const registrato = await completa(registrazione.id!, "successo", data.user.id);
    return rispostaUtenze({ id: data.user.id, email: data.user.email, ruolo, ...(registrato ? {} : { avviso: avvisoLog }) }, 201);
  } catch {
    return rispostaUtenze({ errore: "Servizio utenze non disponibile. Riprova." }, 503);
  }
}
