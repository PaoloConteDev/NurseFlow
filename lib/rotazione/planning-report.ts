import { calcolaAnnoAccademicoCorrente, calcolaAnnoCorsoDaImmatricolazione, dataOggiRoma } from "./motore.ts";
import { elencaPresenze, filtraPresenze, type FiltriPresenze } from "./presenze.ts";
import type { DatiGestionale } from "./types";

export type ModalitaReport = "vista" | "annuale";
export interface RigaReportPlanning {
  studente: string;
  matricola: string;
  reparto: string;
  corso: string;
  canale: string;
  periodo: string;
  date: string;
  situazione: string;
}
export interface ReportPlanning {
  modalita: ModalitaReport;
  titolo: string;
  generatoIl: string;
  riferimento: string;
  criteri: string[];
  note: string;
  nomeFile: string;
  studenti: number;
  righe: RigaReportPlanning[];
}
export const formattaDataReport = (data: string) => data.split("-").reverse().join("/");

export function intervalloAnnoAccademico(anno: string) {
  if (!/^\d{4}\/\d{4}$/.test(anno)) throw new Error("Anno accademico non valido.");
  const [inizio, fine] = anno.split("/").map(Number);
  if (fine !== inizio + 1) throw new Error("L'anno accademico deve contenere due anni consecutivi.");
  return { inizio: `${inizio}-11-01`, fine: `${fine}-10-31` };
}

export function anniAccademiciReport(dati: DatiGestionale, corrente: string): string[] {
  const anni = new Set([corrente]);
  for (const p of dati.periodi.filter((periodo) => periodo.stato !== "bozza")) {
    const primo = Number(calcolaAnnoAccademicoCorrente(new Date(`${p.data_inizio}T12:00:00Z`)).slice(0, 4));
    const ultimo = Number(calcolaAnnoAccademicoCorrente(new Date(`${p.data_fine}T12:00:00Z`)).slice(0, 4));
    for (let anno = primo; anno <= ultimo; anno++) anni.add(`${anno}/${anno + 1}`);
  }
  return [...anni].sort().reverse();
}

export function creaReportPlanning(dati: DatiGestionale, filtri: FiltriPresenze, modalita: ModalitaReport, anno: string, generato = new Date()): ReportPlanning {
  const oggi = dataOggiRoma(generato);
  const presenze = elencaPresenze(dati, oggi);
  const intervallo = modalita === "annuale" ? intervalloAnnoAccademico(anno) : null;
  const selezionate = intervallo
    ? presenze.filter((r) => r.periodo.data_inizio <= intervallo.fine && r.periodo.data_fine >= intervallo.inizio)
    : filtraPresenze(presenze, filtri);
  const periodoScelto = dati.periodi.find((p) => p.id === filtri.periodo);
  const riferimento = intervallo
    ? `Anno accademico ${anno}: ${formattaDataReport(intervallo.inizio)} - ${formattaDataReport(intervallo.fine)}`
    : filtri.periodo === "oggi" ? `Periodi in corso al ${formattaDataReport(oggi)}`
      : periodoScelto ? `${periodoScelto.nome}: ${formattaDataReport(periodoScelto.data_inizio)} - ${formattaDataReport(periodoScelto.data_fine)}` : "Tutti i periodi confermati";
  return {
    modalita,
    titolo: modalita === "vista" ? "Planning - Vista attuale" : "Planning - Riepilogo annuale",
    generatoIl: new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(generato),
    riferimento,
    criteri: intervallo ? ["Tutti i reparti, studenti, anni di corso e canali. I filtri del Planning non sono applicati."] : [
      `Reparto: ${filtri.reparto === "tutti" ? "tutti" : dati.reparti.find((r) => r.id === filtri.reparto)?.nome ?? "non disponibile"}`,
      `Studente: ${filtri.studente.trim() || "tutti"}`,
      `Anno di corso: ${filtri.anno === "tutti" ? "tutti" : filtri.anno === "X" ? "fuori corso" : `${filtri.anno}° anno`}`,
      `Canale: ${filtri.canale === "tutti" ? "tutti" : filtri.canale === "nessuno" ? "senza canale" : filtri.canale}`,
    ],
    note: intervallo
      ? "Corso calcolato alla data originale di inizio rotazione. Canale e stato anagrafico attuali: non costituiscono uno storico. Inclusi i periodi che attraversano i confini dell'anno, con le loro date complete. Solo assegnazioni confermate, non presenze effettive."
      : "Anno di corso e canale dell'anagrafica attuale, anche per periodi passati o futuri. Solo assegnazioni confermate, non presenze effettive.",
    nomeFile: `NurseFlow-Planning-${intervallo ? anno.replace("/", "-") : `vista-${oggi}`}.pdf`,
    studenti: new Set(selezionate.map((r) => r.studente.id)).size,
    righe: selezionate.map((r) => {
      const corso = intervallo ? calcolaAnnoCorsoDaImmatricolazione(r.studente.anno_accademico, new Date(`${r.periodo.data_inizio}T12:00:00Z`)) : r.studente.anno_corso;
      return {
        studente: `${r.studente.cognome} ${r.studente.nome}${r.studente.ctrl_status === 1 ? " (chiuso)" : ""}`,
        matricola: r.studente.matricola || "-", reparto: r.reparto.nome,
        corso: corso === "X" ? "Fuori corso" : `${corso}° anno`, canale: r.studente.gruppo || "-",
        periodo: r.periodo.nome,
        date: `${formattaDataReport(r.periodo.data_inizio)} - ${formattaDataReport(r.periodo.data_fine)}`,
        situazione: r.stato === "in_corso" ? "In corso" : r.stato === "programmata" ? "Programmata" : "Conclusa",
      };
    }),
  };
}
