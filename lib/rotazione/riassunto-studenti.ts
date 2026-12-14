import { calcolaAnnoAccademicoCorrente, calcolaAnnoCorsoDaImmatricolazione, dataOggiRoma } from "./motore.ts";
import { elencaPresenze } from "./presenze.ts";
import type { DatiGestionale, Gruppo } from "./types";

export interface StudenteRiassunto {
  id: string;
  nominativo: string;
  matricola: string;
  chiuso: boolean;
  reparti: string[];
}

export interface AnnoRiassunto {
  anno: string;
  etichetta: string;
  canali: { canale: Gruppo; studenti: StudenteRiassunto[] }[];
}

export interface RiassuntoStudenti {
  anni: AnnoRiassunto[];
  annoAccademicoCorrente: string;
  studenti: number;
  reparti: number;
  includiChiusi: boolean;
  generatoIl: string;
  note: string;
  nomeFile: string;
}

export function anniImmatricolazioneRiassunto(dati: DatiGestionale): string[] {
  return [...new Set(dati.studenti.map((s) => s.anno_accademico))].sort().reverse();
}

export function creaRiassuntoStudenti(dati: DatiGestionale, selezionati: string[], includiChiusi = false, generato = new Date()): RiassuntoStudenti {
  const anni = [...new Set(selezionati)].sort().reverse();
  if (!anni.length) throw new Error("Seleziona almeno un anno di immatricolazione.");
  const disponibili = new Set(anniImmatricolazioneRiassunto(dati));
  if (anni.some((anno) => !disponibili.has(anno))) throw new Error("Uno degli anni selezionati non è più presente nell’anagrafica.");
  const oggi = dataOggiRoma(generato);
  const studenti = dati.studenti.filter((s) => anni.includes(s.anno_accademico) && (includiChiusi || s.ctrl_status === 0))
    .sort((a, b) => a.cognome.localeCompare(b.cognome, "it") || a.nome.localeCompare(b.nome, "it") || (a.matricola ?? "").localeCompare(b.matricola ?? "", "it") || a.id.localeCompare(b.id));
  const idsStudenti = new Set(studenti.map((s) => s.id));
  const nomiReparti = new Map(dati.reparti.map((r) => [r.id, r.nome]));
  const repartiPerStudente = new Map<string, Set<string>>();
  function aggiungi(studenteId: string, repartoId: string) {
    if (!idsStudenti.has(studenteId)) return;
    let reparti = repartiPerStudente.get(studenteId);
    if (!reparti) { reparti = new Set(); repartiPerStudente.set(studenteId, reparti); }
    reparti.add(repartoId);
  }
  for (const voce of dati.reparti_frequentati) aggiungi(voce.studente_id, voce.reparto_id);
  for (const presenza of elencaPresenze(dati, oggi)) {
    if (presenza.stato === "conclusa") aggiungi(presenza.studente.id, presenza.reparto.id);
  }
  const sezioni = anni.map((anno): AnnoRiassunto => {
    const corso = calcolaAnnoCorsoDaImmatricolazione(anno, generato);
    const etichetta = corso === "X" ? "Fuori corso" : `Anno ${{ "1": "I", "2": "II", "3": "III" }[corso]}`;
    const iscritti = studenti.filter((s) => s.anno_accademico === anno);
    const canali: Gruppo[] = iscritti.some((s) => s.gruppo === null) ? ["A", "B", null] : ["A", "B"];
    return { anno, etichetta, canali: canali.map((canale) => ({ canale, studenti: iscritti.filter((s) => s.gruppo === canale).map((s) => ({
      id: s.id, nominativo: `${s.cognome} ${s.nome}`, matricola: s.matricola || "—", chiuso: s.ctrl_status !== 0,
      reparti: [...new Set([...(repartiPerStudente.get(s.id) ?? [])].map((id) => nomiReparti.get(id) ?? "Reparto non disponibile"))].sort((a, b) => a.localeCompare(b, "it")),
    })) })) };
  });
  return {
    anni: sezioni, annoAccademicoCorrente: calcolaAnnoAccademicoCorrente(generato), studenti: studenti.length,
    reparti: sezioni.reduce((n, a) => n + a.canali.reduce((totale, c) => totale + c.studenti.reduce((somma, s) => somma + s.reparti.length, 0), 0), 0),
    includiChiusi,
    generatoIl: new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(generato),
    note: "Anno di corso calcolato per l’anno accademico corrente e canale dell’anagrafica attuale. Include i reparti già frequentati e le turnazioni confermate concluse prima del " + oggi.split("-").reverse().join("/") + ". Ogni reparto è elencato una sola volta per studente.",
    nomeFile: `NurseFlow-Riassunto-studenti-${calcolaAnnoAccademicoCorrente(generato).replace("/", "-")}-${[...new Set(sezioni.map((a) => a.etichetta.replaceAll(" ", "-")))].join("_")}.pdf`,
  };
}
