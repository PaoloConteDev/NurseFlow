import type { CoppiaStudenti, Studente } from "./types.ts";

/** Unico punto di lettura dei componenti, compatibile con le coppie legacy. */
export function idsStudentiCoppia(coppia: CoppiaStudenti): string[] {
  return [coppia.studente_1_id, coppia.studente_2_id, ...(coppia.studenti_aggiuntivi_ids ?? [])]
    .filter((id): id is string => Boolean(id));
}

const PREFISSO_SINGOLO = "singolo:";

/** Vero per le unità create solo nell'app: il loro id non esiste nel database. */
export function eUnitaVirtuale(id: string): boolean {
  return id.startsWith(PREFISSO_SINGOLO);
}

/** Coppie salvate più un'unità individuale per ogni studente attivo che non è in una coppia attiva. */
export function unitaTirocinio(coppie: CoppiaStudenti[], studenti: Studente[]): CoppiaStudenti[] {
  const occupati = new Set(coppie.filter((c) => c.attiva).flatMap(idsStudentiCoppia));
  return [...coppie, ...studenti.filter((s) => s.ctrl_status === 0 && !occupati.has(s.id)).map((s) => ({
    id: PREFISSO_SINGOLO + s.id, studente_1_id: s.id, studente_2_id: null, attiva: true, data_creazione: "", data_fine: null,
  }))];
}

function normalizzaRicerca(testo: string): string {
  return testo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase().trim().replace(/\s+/g, " ");
}

export interface FiltriCoppie {
  /** "coppie" nasconde gli studenti singoli attivi; "singoli" mostra soltanto loro, mai lo storico. */
  mostra?: "tutti" | "coppie" | "singoli";
  corso?: string;
  canale?: string;
}

/** Ricerca per nome/cognome dei componenti, anche nello storico. Anno e canale devono corrispondere in almeno uno studente dell'unità. */
export function filtraCoppie(coppie: CoppiaStudenti[], studenti: Studente[], ricerca: string, mostraTerminate = false, { mostra = "tutti", corso = "tutti", canale = "tutti" }: FiltriCoppie = {}): CoppiaStudenti[] {
  const termini = normalizzaRicerca(ricerca).split(" ").filter(Boolean);
  const studentiPerId = new Map(studenti.map((s) => [s.id, s]));
  const nomi = new Map(studenti.map((s) => [s.id, normalizzaRicerca(`${s.cognome} ${s.nome}`)]));
  return coppie.filter((c) => {
    if (!c.attiva && !mostraTerminate) return false;
    const singolo = c.attiva && idsStudentiCoppia(c).length === 1;
    if ((mostra === "coppie" && singolo) || (mostra === "singoli" && !singolo)) return false;
    if ((corso !== "tutti" || canale !== "tutti") && !idsStudentiCoppia(c).some((id) => {
      const s = studentiPerId.get(id);
      return s && (corso === "tutti" || s.anno_corso === corso) && (canale === "tutti" || s.gruppo === canale);
    })) return false;
    const componenti = idsStudentiCoppia(c)
      .map((id) => nomi.get(id) ?? "");
    return termini.every((termine) => componenti.some((n) => n.includes(termine)));
  });
}

/** Ordina le coppie per anno di corso, canale e infine per nome degli studenti. */
export function ordinaCoppiePerAnnoECanale(coppie: CoppiaStudenti[], studenti: Studente[]): CoppiaStudenti[] {
  const studentiPerId = new Map(studenti.map((s) => [s.id, s]));
  const ordineAnno = new Map<Studente["anno_corso"], number>([["1", 1], ["2", 2], ["3", 3], ["X", 4]]);

  const chiave = (coppia: CoppiaStudenti) => {
    const componenti = idsStudentiCoppia(coppia)
      .map((id) => studentiPerId.get(id))
      .filter((s): s is Studente => Boolean(s));
    const anno = Math.min(...componenti.map((s) => ordineAnno.get(s.anno_corso) ?? 5), 5);
    const canale = componenti.map((s) => s.gruppo).filter((g): g is "A" | "B" => g === "A" || g === "B").sort()[0] ?? "Z";
    const nominativi = componenti.map((s) => `${s.cognome} ${s.nome}`).sort((a, b) => a.localeCompare(b, "it")).join(" ");
    return { anno, canale, nominativi };
  };

  return [...coppie].sort((a, b) => {
    const prima = chiave(a);
    const seconda = chiave(b);
    return prima.anno - seconda.anno
      || prima.canale.localeCompare(seconda.canale, "it")
      || prima.nominativi.localeCompare(seconda.nominativi, "it")
      || a.id.localeCompare(b.id, "it");
  });
}
