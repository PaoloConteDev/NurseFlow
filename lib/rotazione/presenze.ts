import type { Assegnazione, DatiGestionale, PeriodoRotazione, Reparto, Studente } from "./types";
import { idsStudentiCoppia } from "./coppie.ts";

export interface PresenzaStudente {
  id: string;
  studente: Studente;
  reparto: Reparto;
  periodo: PeriodoRotazione;
  assegnazione: Assegnazione;
  stato: "in_corso" | "programmata" | "conclusa";
}

export interface FiltriPresenze {
  reparto: string;
  studente: string;
  anno: string;
  canale: string;
  periodo: string; // oggi, tutti oppure ID di un periodo
}

// Le presenze sono assegnazioni salvate, non attestazioni di frequenza effettiva.
// Usare anche le coppie terminate: i componenti storici restano quelli originari.
export function elencaPresenze(dati: DatiGestionale, oggi: string): PresenzaStudente[] {
  const studenti = new Map(dati.studenti.map((s) => [s.id, s]));
  const coppie = new Map(dati.coppie.map((c) => [c.id, c]));
  const reparti = new Map(dati.reparti.map((r) => [r.id, r]));
  const periodi = new Map(dati.periodi.map((p) => [p.id, p]));
  return dati.assegnazioni.flatMap((assegnazione) => {
    const reparto = reparti.get(assegnazione.reparto_id);
    const periodo = periodi.get(assegnazione.periodo_rotazione_id);
    if (!reparto || !periodo || periodo.stato === "bozza") return [];
    const coppia = assegnazione.coppia_id ? coppie.get(assegnazione.coppia_id) : undefined;
    const componenti = coppia ? idsStudentiCoppia(coppia) : [assegnazione.studente_id];
    return componenti.flatMap((id): PresenzaStudente[] => {
      const studente = id ? studenti.get(id) : undefined;
      if (!studente) return [];
      return [{
        id: `${assegnazione.id}:${studente.id}`, studente, reparto, periodo, assegnazione,
        stato: oggi < periodo.data_inizio ? "programmata" : oggi > periodo.data_fine ? "conclusa" : "in_corso",
      }];
    });
  }).sort((a, b) => a.reparto.nome.localeCompare(b.reparto.nome, "it")
    || a.studente.cognome.localeCompare(b.studente.cognome, "it")
    || a.studente.nome.localeCompare(b.studente.nome, "it")
    || b.periodo.data_inizio.localeCompare(a.periodo.data_inizio));
}

export function filtraPresenze(presenze: PresenzaStudente[], filtri: FiltriPresenze): PresenzaStudente[] {
  const cerca = filtri.studente.trim().toLocaleLowerCase("it");
  return presenze.filter((p) =>
    (filtri.reparto === "tutti" || p.reparto.id === filtri.reparto)
    && (!cerca || `${p.studente.cognome} ${p.studente.nome} ${p.studente.matricola ?? ""}`.toLocaleLowerCase("it").includes(cerca)
      || `${p.studente.nome} ${p.studente.cognome}`.toLocaleLowerCase("it").includes(cerca))
    && (filtri.anno === "tutti" || p.studente.anno_corso === filtri.anno)
    && (filtri.canale === "tutti" || (p.studente.gruppo ?? "nessuno") === filtri.canale)
    && (filtri.periodo === "tutti" || (filtri.periodo === "oggi" ? p.stato === "in_corso" : p.periodo.id === filtri.periodo))
  );
}
