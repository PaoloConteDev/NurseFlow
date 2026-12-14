export interface Festivita { id: string; data_inizio: string; data_fine: string; descrizione: string }

/** Domenica di Pasqua (calendario gregoriano, algoritmo di Meeus/Jones/Butcher) in formato AAAA-MM-GG. */
export function pasqua(anno: number) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return `${anno}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;
}

const fisse: [string, string, number?][] = [
  ["01-01", "Capodanno"], ["01-06", "Epifania"], ["04-25", "Festa della Liberazione"], ["05-01", "Festa dei Lavoratori"],
  ["06-02", "Festa della Repubblica"], ["08-15", "Ferragosto (Assunzione di Maria)"], ["10-04", "Festa di San Francesco d'Assisi", 2026], ["11-01", "Tutti i Santi (Ognissanti)"],
  ["12-08", "Immacolata Concezione"], ["12-25", "Natale"], ["12-26", "Santo Stefano"],
];

/** Festività nazionali italiane dell'anno solare, calcolate automaticamente (Pasquetta compresa; Pasqua cade sempre di domenica). */
export function festivitaNazionali(anno: number): Festivita[] {
  const domenica = pasqua(anno);
  const lunedi = new Date(Date.parse(`${domenica}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return [
    ...fisse.filter(([, , dal]) => !dal || anno >= dal).map(([md, nome]) => [`${anno}-${md}`, nome] as const),
    [lunedi, "Lunedì dell'Angelo (Pasquetta)"] as const,
  ].map(([data, descrizione]) => ({ id: `nazionale-${data}`, data_inizio: data, data_fine: data, descrizione })).sort((x, y) => x.data_inizio.localeCompare(y.data_inizio));
}

export const eNazionale = (f: Pick<Festivita, "id">) => f.id.startsWith("nazionale-");

/** Restituisce la festività che comprende la data (AAAA-MM-GG, estremi inclusi): prima quelle inserite in Anagrafica, poi quelle nazionali. */
export function festivitaDelGiorno(data: string, festivita: readonly Festivita[]) {
  return festivita.find((f) => f.data_inizio <= data && data <= f.data_fine) ?? festivitaNazionali(Number(data.slice(0, 4))).find((f) => f.data_inizio === data);
}

export function nomeFestivita(f: Pick<Festivita, "descrizione">) {
  return f.descrizione.trim() || "festività";
}

/** Blocca le lezioni nei giorni festivi, con lo stesso messaggio del database. */
export function validaDataNonFestiva(data: string, festivita: readonly Festivita[]) {
  const festa = festivitaDelGiorno(data, festivita);
  if (festa) throw new Error(`Non si possono programmare lezioni in un giorno festivo (${nomeFestivita(festa)}).`);
}

/** Controlla un nuovo intervallo: date valide, fine non precedente all'inizio, nessuna lezione già programmata. */
export function validaFestivita(inizio: string, fine: string, lezioni: readonly { data: string }[]) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inizio) || !/^\d{4}-\d{2}-\d{2}$/.test(fine)) throw new Error("Indica le date della festività.");
  if (fine < inizio) throw new Error("La data di fine non può precedere quella di inizio.");
  const n = lezioni.filter((l) => inizio <= l.data && l.data <= fine).length;
  if (n) throw new Error(`In queste date ci sono ${n} lezioni già programmate: spostale o eliminale prima di salvare la festività.`);
}

export function contaGiorni(f: Pick<Festivita, "data_inizio" | "data_fine">) {
  return Math.round((Date.parse(`${f.data_fine}T12:00:00Z`) - Date.parse(`${f.data_inizio}T12:00:00Z`)) / 86_400_000) + 1;
}
