export type Canale = "A" | "B";
export interface BloccoCorso { id: string; nome: string; codice: string; anno_corso: number }
export interface Materia { id: string; blocco_id: string; settore: string; nome: string }
export interface Docente { id: string; nome: string; cognome: string }
export interface Insegnamento { id: string; materia_id: string; docente_id: string; anno_accademico: string; canale: Canale }
export interface Lezione { id: string; insegnamento_id: string; data: string; ora_inizio: string; ora_fine: string; aula: string }
export interface DatiDidattica { blocchi: BloccoCorso[]; materie: Materia[]; docenti: Docente[]; insegnamenti: Insegnamento[]; lezioni: Lezione[] }

export function limitiAnnoAccademico(anno: string) {
  if (!/^\d{4}\/\d{4}$/.test(anno) || Number(anno.slice(5)) !== Number(anno.slice(0, 4)) + 1) throw new Error("Indica due anni consecutivi, per esempio 2026/2027.");
  return { inizio: `${anno.slice(0, 4)}-11-01`, fine: `${anno.slice(5)}-10-31` };
}

export function filtraLezioni(dati: DatiDidattica, anno: string, canale: Canale, corso: string) {
  return dati.lezioni.filter((lezione) => {
    const incarico = dati.insegnamenti.find((i) => i.id === lezione.insegnamento_id);
    const materia = dati.materie.find((m) => m.id === incarico?.materia_id);
    const blocco = dati.blocchi.find((b) => b.id === materia?.blocco_id);
    return incarico?.anno_accademico === anno && incarico.canale === canale && (corso === "tutti" || String(blocco?.anno_corso) === corso);
  }).sort((a, b) => a.data.localeCompare(b.data) || a.ora_inizio.localeCompare(b.ora_inizio));
}

/** Vero se la data (AAAA-MM-GG) cade di sabato o domenica: nel weekend non si fanno lezioni. */
export function eWeekend(data: string) {
  const giorno = new Date(`${data}T12:00:00Z`).getUTCDay();
  return giorno === 0 || giorno === 6;
}

export function validaDataLezione(data: string) {
  if (eWeekend(data)) throw new Error("Non si possono programmare lezioni di sabato o domenica.");
}
