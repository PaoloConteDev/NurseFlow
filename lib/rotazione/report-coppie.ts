import { idsStudentiCoppia, unitaTirocinio } from "./coppie.ts";
import { dataOggiRoma } from "./motore.ts";
import type { AnnoCorso, CoppiaStudenti, Studente } from "./types";

export type CanaleReport = "A" | "B";

export interface StudenteReportCoppie {
  id: string;
  nominativo: string;
  matricola: string;
  /** Anno o canale, solo quando differiscono da quelli della sezione. */
  differenze: string[];
}

export interface AnnoReportCoppie {
  corso: AnnoCorso;
  etichetta: string;
  coppie: { id: string; componenti: StudenteReportCoppie[]; canaliDiversi: boolean }[];
  singoli: StudenteReportCoppie[];
}

export interface ReportCoppie {
  canale: CanaleReport;
  filtroAnno: string;
  anni: AnnoReportCoppie[];
  coppie: number;
  singoli: number;
  /** Studenti del canale presenti nel report, in coppia o da soli. */
  studenti: number;
  /** Studenti attivi senza canale: non rientrano in nessuno dei due report. */
  senzaCanale: number;
  generatoIl: string;
  nomeFile: string;
}

const anniCorso: AnnoCorso[] = ["1", "2", "3", "X"];
const etichettaAnno = (corso: AnnoCorso) => corso === "X" ? "Fuori corso" : `${corso}° anno`;

/**
 * Coppie e gruppi attivi di un canale, con gli studenti senza coppia, divisi per anno.
 * Una coppia mista compare nel report di ciascun canale dei suoi componenti, una sola
 * volta, nell'anno più basso fra i componenti di quel canale che rispettano il filtro.
 */
export function creaReportCoppie(coppie: CoppiaStudenti[], studenti: Studente[], canale: CanaleReport, corso: AnnoCorso | "tutti" = "tutti", generato = new Date()): ReportCoppie {
  const studentiPerId = new Map(studenti.map((s) => [s.id, s]));
  const anni = anniCorso.filter((a) => corso === "tutti" || a === corso)
    .map((a): AnnoReportCoppie => ({ corso: a, etichetta: etichettaAnno(a), coppie: [], singoli: [] }));
  const idsCanale = new Set<string>();
  for (const unita of unitaTirocinio(coppie, studenti)) {
    if (!unita.attiva) continue;
    const componenti = idsStudentiCoppia(unita).map((id) => studentiPerId.get(id)).filter((s): s is Studente => Boolean(s));
    const delCanale = componenti.filter((s) => s.gruppo === canale);
    const sezione = anni.find((a) => delCanale.some((s) => s.anno_corso === a.corso));
    if (!sezione) continue;
    for (const s of delCanale) idsCanale.add(s.id);
    const righe = componenti.map((s): StudenteReportCoppie => ({
      id: s.id, nominativo: `${s.cognome} ${s.nome}`, matricola: s.matricola || "—",
      differenze: [
        ...(s.gruppo !== canale ? [s.gruppo ? `Canale ${s.gruppo}` : "Senza canale"] : []),
        ...(s.anno_corso !== sezione.corso ? [etichettaAnno(s.anno_corso)] : []),
      ],
    })).sort((a, b) => a.nominativo.localeCompare(b.nominativo, "it") || a.id.localeCompare(b.id));
    if (idsStudentiCoppia(unita).length === 1) sezione.singoli.push(...righe);
    else sezione.coppie.push({ id: unita.id, componenti: righe, canaliDiversi: componenti.some((s) => s.gruppo !== canale) });
  }
  for (const anno of anni) {
    anno.coppie.sort((a, b) => a.componenti[0].nominativo.localeCompare(b.componenti[0].nominativo, "it") || a.id.localeCompare(b.id));
    anno.singoli.sort((a, b) => a.nominativo.localeCompare(b.nominativo, "it") || a.id.localeCompare(b.id));
  }
  return {
    canale, filtroAnno: corso === "tutti" ? "Tutti gli anni di corso" : etichettaAnno(corso),
    anni: anni.filter((a) => a.coppie.length || a.singoli.length),
    coppie: anni.reduce((n, a) => n + a.coppie.length, 0),
    singoli: anni.reduce((n, a) => n + a.singoli.length, 0),
    studenti: idsCanale.size,
    senzaCanale: studenti.filter((s) => s.ctrl_status === 0 && !s.gruppo && (corso === "tutti" || s.anno_corso === corso)).length,
    generatoIl: new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(generato),
    nomeFile: `NurseFlow-Coppie-Canale-${canale}${corso === "tutti" ? "" : corso === "X" ? "-Fuori-corso" : `-Anno-${corso}`}-${dataOggiRoma(generato)}-ore-${new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(generato).replace(":", "-")}.pdf`,
  };
}
