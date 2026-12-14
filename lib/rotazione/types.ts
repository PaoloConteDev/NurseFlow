export type AnnoCorso = "1" | "2" | "3" | "X";
export type Gruppo = "A" | "B" | null;

export interface Studente {
  id: string;
  nome: string;
  cognome: string;
  matricola: string | null;
  /** Anno di immatricolazione; nome SQL mantenuto per compatibilità con i dati esistenti. */
  anno_accademico: string;
  /** Valore calcolato alla data di riferimento, non un avanzamento anagrafico manuale. */
  anno_corso: AnnoCorso;
  gruppo: Gruppo;
  ctrl_status: 0 | 1;
  note?: string | null;
}

export interface CoppiaStudenti {
  id: string;
  studente_1_id: string;
  /** Assente per una coppia orfana composta da un solo studente. */
  studente_2_id: string | null;
  /** Componenti oltre i primi due; assente nei dati precedenti alla migrazione 11. */
  studenti_aggiuntivi_ids?: string[];
  attiva: boolean;
  data_creazione: string;
  data_fine: string | null;
  note?: string | null;
}

export interface Reparto {
  id: string;
  nome: string;
  anno_minimo_accesso: 1 | 2 | 3;
  capienza_massima: number | null; // null = nessun limite di studenti
  attivo: boolean;
  colore?: string;
  descrizione?: string | null;
  note?: string | null;
}

export interface PeriodoRotazione {
  id: string;
  nome: string;
  data_inizio: string;
  data_fine: string;
  stato: "bozza" | "generata" | "attiva" | "completata";
  /** Se vero, la capienza di ogni reparto è divisa a metà fra Canale A e Canale B (migrazione 15). */
  dividi_canali?: boolean;
}

/** Studenti per canale già presenti in un reparto. */
export interface OccupazioneCanali {
  A: number;
  B: number;
}

export interface Assegnazione {
  id: string;
  periodo_rotazione_id: string;
  reparto_id: string;
  coppia_id: string | null;
  studente_id: string | null;
  tipo_assegnazione: "automatica" | "manuale";
  forzatura_regole: boolean;
  motivo_forzatura?: string;
}

/** Reparto frequentato prima dell'uso del gestionale, senza date disponibili. */
export interface RepartoFrequentato {
  id: string;
  studente_id: string;
  reparto_id: string;
}

export interface PropostaAssegnazione {
  coppia_id: string;
  reparto_id: string | null;
  stato: "valida" | "non_risolta";
  avvisi: string[];
  tipo_assegnazione?: "automatica" | "manuale";
  forzatura_regole?: boolean;
  motivo_forzatura?: string;
}

export interface Profilo {
  id: string;
  nome_completo: string | null;
  ruolo: "amministratore" | "collaboratore" | "visualizzatore" | "tutor";
}

export interface DatiGestionale {
  studenti: Studente[];
  coppie: CoppiaStudenti[];
  reparti: Reparto[];
  periodi: PeriodoRotazione[];
  assegnazioni: Assegnazione[];
  reparti_frequentati: RepartoFrequentato[];
}

export interface EsitoValidazione {
  valida: boolean;
  violazioni: string[];
}
