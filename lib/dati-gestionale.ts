import { recuperaClientSupabase } from "./supabase";
import { calcolaAnnoCorsoDaImmatricolazione } from "./rotazione/motore";
import { puoConsultare } from "./permessi";
import { idsStudentiCoppia } from "./rotazione/coppie";
import type { Assegnazione, CoppiaStudenti, DatiGestionale, PeriodoRotazione, Profilo, Studente, Reparto, RepartoFrequentato, PropostaAssegnazione } from "./rotazione/types";

export function descriviErrore(errore: unknown): string {
  const dettaglio = errore as { code?: string; message?: string };
  if ((dettaglio.code === "PGRST205" || dettaglio.code === "42P01") && /blocchi_corso|materie|docenti|insegnamenti|lezioni/.test(dettaglio.message ?? "")) return "Per attivare Corsi e l’anagrafica didattica, esegui supabase/14_didattica.sql nel SQL Editor dopo le migrazioni 12 e 13, poi ricarica.";
  if ((dettaglio.code === "PGRST202" || dettaglio.code === "PGRST205" || dettaglio.code === "42P01") && /utente_puo_scrivere|log_operazioni|operazione_utenza/.test(dettaglio.message ?? "")) return "Per abilitare Collaboratori e Log, esegui supabase/12_collaboratori_log.sql nel SQL Editor, poi riprova.";
  if (dettaglio.code === "PGRST202" && dettaglio.message?.includes("salva_coppia_gruppo")) return "Per gestire coppie con più studenti, esegui supabase/11_coppie_multiple.sql nel SQL Editor, poi riprova.";
  if (dettaglio.code === "PGRST202" && dettaglio.message?.includes("modifica_coppia")) return "Per modificare le coppie preservando lo storico, esegui supabase/10_modifica_coppia.sql nel SQL Editor, poi premi Riprova.";
  if (dettaglio.code === "PGRST202" && dettaglio.message?.includes("chiudi_studente")) return "Per chiudere uno studente mantenendo il compagno in una coppia orfana, esegui supabase/09_chiusura_studente_coppia_orfana.sql nel SQL Editor, poi premi Riprova.";
  if ((dettaglio.code === "PGRST205" || dettaglio.code === "42P01" || dettaglio.code === "PGRST202") && dettaglio.message?.includes("reparti_frequentati")) return "Per registrare i reparti già frequentati, esegui supabase/08_reparti_frequentati_senza_date.sql nel SQL Editor, poi premi Riprova.";
  if (dettaglio.code === "23502" && dettaglio.message?.includes("studente_2_id")) return "Per creare coppie orfane, esegui supabase/07_coppie_orfane.sql nel SQL Editor, poi riprova.";
  if (dettaglio.code === "23502" && dettaglio.message?.includes("capienza_massima")) return "Per lasciare la capienza senza limite, esegui supabase/04_capienza_facoltativa.sql nel SQL Editor, poi riprova a salvare il reparto.";
  if (dettaglio.code === "PGRST202" && dettaglio.message?.includes("utente_puo_leggere")) return "Per abilitare la sola lettura, l'amministratore deve eseguire supabase/05_accesso_visualizzatori.sql nel SQL Editor. Poi premi Riprova.";
  if (dettaglio.code === "PGRST202") return "Aggiornamento database necessario: esegui supabase/03_immatricolazione_automatica.sql nel SQL Editor, poi premi Riprova. Non occorre ricreare l’utente.";
  if (dettaglio.code === "PGRST205" || dettaglio.code === "42P01") {
    return "Le tabelle del gestionale non sono ancora installate. Esegui supabase/schema.sql nel SQL Editor del progetto.";
  }
  if (dettaglio.code === "PGRST116") return "La riga non è più disponibile o non hai accesso. Ricarica i dati prima di riprovare.";
  if (dettaglio.message?.includes("Invalid login credentials")) return "Email o password non corrette.";
  if (dettaglio.message?.includes("Email not confirmed")) return "L'indirizzo email non risulta confermato.";
  if (dettaglio.message?.includes("Failed to fetch")) return "Connessione a Supabase non disponibile. Riprova tra poco.";
  return dettaglio.message || "Operazione non riuscita. Riprova.";
}

export async function recuperaProfilo(id: string): Promise<Profilo> {
  const { data, error } = await recuperaClientSupabase().from("profili").select("id,nome_completo,ruolo").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || !puoConsultare(data as Profilo)) throw new Error("Questo account non ha un profilo abilitato. Chiedi all'amministratore di associarlo a un profilo amministratore, collaboratore o visualizzatore; il ruolo tutor non è ancora abilitato.");
  if (data.ruolo === "collaboratore") {
    const { data: autorizzato, error: errorePermessi } = await recuperaClientSupabase().rpc("utente_puo_scrivere");
    if (errorePermessi) throw errorePermessi;
    if (!autorizzato) throw new Error("I permessi di scrittura sono stati revocati. Contatta l'amministratore.");
  }
  if (data.ruolo === "visualizzatore" || data.ruolo === "collaboratore") {
    // Su un database non ancora aggiornato evitare una falsa schermata vuota.
    const { data: autorizzato, error: errorePermessi } = await recuperaClientSupabase().rpc("utente_puo_leggere");
    if (errorePermessi) throw errorePermessi;
    if (!autorizzato) throw new Error("L'accesso in lettura è stato revocato. Contatta l'amministratore.");
  }
  return data as Profilo;
}

async function recuperaTutteLeRighe<T>(tabella: string): Promise<T[]> {
  // Supabase normalmente limita la risposta a 1.000 righe: caricare anche lo storico successivo.
  const righe: T[] = [];
  const dimensione = 500;
  for (let inizio = 0; ; inizio += dimensione) {
    const { data, error } = await recuperaClientSupabase().from(tabella).select("*").order("id").range(inizio, inizio + dimensione - 1);
    if (error) throw error;
    righe.push(...(data as T[]));
    if (data.length < dimensione) return righe;
  }
}

export async function recuperaDatiGestionale(): Promise<DatiGestionale> {
  // Impedisce di usare il calcolo nuovo insieme ai vecchi controlli delle rotazioni.
  const { error: erroreSchema } = await recuperaClientSupabase().rpc("calcola_anno_corso_immatricolazione", { p_immatricolazione: "2000/2001" });
  if (erroreSchema) throw erroreSchema;
  const [studenti, coppie, reparti, periodi, assegnazioni, reparti_frequentati] = await Promise.all([
    recuperaTutteLeRighe<Studente>("studenti"),
    recuperaTutteLeRighe<CoppiaStudenti>("coppie_studenti"),
    recuperaTutteLeRighe<Reparto>("reparti"),
    recuperaTutteLeRighe<PeriodoRotazione>("periodi_rotazione"),
    recuperaTutteLeRighe<Assegnazione>("assegnazioni"),
    recuperaTutteLeRighe<RepartoFrequentato>("reparti_frequentati"),
  ]);
  const colori = ["#277da1", "#43aa8b", "#577590", "#f8961e", "#f3722c", "#b14aed"];
  // Eventuali dati legacy non validi devono produrre un errore recuperabile,
  // non un'eccezione durante il rendering dell'intera pagina.
  for (const s of studenti) {
    try { calcolaAnnoCorsoDaImmatricolazione(s.anno_accademico); }
    catch (e) { throw new Error(`Immatricolazione da correggere per ${s.cognome} ${s.nome}: ${descriviErrore(e)}`); }
  }
  studenti.sort((a, b) => a.cognome.localeCompare(b.cognome) || a.nome.localeCompare(b.nome));
  reparti.sort((a, b) => a.nome.localeCompare(b.nome));
  periodi.sort((a, b) => b.data_inizio.localeCompare(a.data_inizio));
  return { studenti, coppie, reparti: reparti.map((r, i) => ({ ...r, colore: colori[i % colori.length] })), periodi, assegnazioni, reparti_frequentati };
}

export async function salvaStudente(studente: Partial<Studente>): Promise<void> {
  const client = recuperaClientSupabase();
  const riga = { ...studente };
  // È il trigger a calcolarlo; mai inviare il valore derivato o storico della UI.
  delete riga.anno_corso;
  const richiesta = riga.id ? client.from("studenti").update(riga).eq("id", riga.id) : client.from("studenti").insert(riga);
  const { error } = await richiesta.select("id").single();
  if (error) throw error;
}

export async function chiudiStudente(id: string): Promise<void> {
  const { error } = await recuperaClientSupabase().rpc("chiudi_studente", { p_studente_id: id });
  if (error) throw error;
}

export async function creaCoppia(studentiIds: string[]): Promise<void> {
  const { error } = await recuperaClientSupabase().rpc("salva_coppia_gruppo", { p_studenti_ids: studentiIds });
  if (error) throw error;
}

export async function modificaCoppia(id: string, studentiIds: string[]): Promise<void> {
  const { error } = await recuperaClientSupabase().rpc("salva_coppia_gruppo", {
    p_coppia_id: id,
    p_studenti_ids: studentiIds,
  });
  if (error) throw error;
}

export async function terminaCoppia(id: string, data: string): Promise<void> {
  const { error } = await recuperaClientSupabase().from("coppie_studenti").update({ attiva: false, data_fine: data }).eq("id", id).select("id").single();
  if (error) throw error;
}

export async function salvaReparto(reparto: Partial<Reparto>): Promise<void> {
  const riga = { ...reparto };
  delete riga.colore;
  const client = recuperaClientSupabase();
  const richiesta = riga.id ? client.from("reparti").update(riga).eq("id", riga.id) : client.from("reparti").insert(riga);
  const { error } = await richiesta.select("id").single();
  if (error) throw error;
}

export async function salvaRepartiFrequentati(studenteId: string, repartoIds: string[]): Promise<void> {
  const { error } = await recuperaClientSupabase().rpc("salva_reparti_frequentati", {
    p_studente_id: studenteId,
    p_reparto_ids: [...new Set(repartoIds)],
  });
  if (error) throw error;
}

export async function creaPeriodo(periodo: Omit<PeriodoRotazione, "id" | "stato">): Promise<PeriodoRotazione> {
  // dividi_canali richiede la migrazione 15: si invia solo quando è attivo, così
  // la creazione dei periodi ordinari funziona anche sui database non aggiornati.
  const { dividi_canali, ...resto } = periodo;
  const riga = dividi_canali ? { ...resto, dividi_canali: true, stato: "bozza" } : { ...resto, stato: "bozza" };
  const { data, error } = await recuperaClientSupabase().from("periodi_rotazione").insert(riga).select().single();
  if (error) throw error;
  return data as PeriodoRotazione;
}

export async function confermaRotazione(periodoId: string, proposte: PropostaAssegnazione[], coppie: CoppiaStudenti[]): Promise<number> {
  const { data, error } = await recuperaClientSupabase().rpc("conferma_rotazione", {
    p_periodo_rotazione_id: periodoId,
    p_assegnazioni: proposte.filter((p) => p.reparto_id).map((p) => {
      const coppia = coppie.find((c) => c.id === p.coppia_id);
      // Studenti singoli: assegnazione individuale, mai l'id dell'unità virtuale.
      const singolo = coppia && idsStudentiCoppia(coppia).length === 1;
      return {
        coppia_id: singolo ? null : p.coppia_id,
        studente_id: singolo ? coppia.studente_1_id : null,
        reparto_id: p.reparto_id,
        tipo_assegnazione: p.tipo_assegnazione ?? "automatica",
        forzatura_regole: p.forzatura_regole ?? false,
        motivo_forzatura: p.motivo_forzatura || null,
      };
    }),
  });
  if (error) throw error;
  return Number(data);
}
