import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import type { Reparto } from "../rotazione/types";

export type OrdineElencoReparti = "anno" | "alfabetico";

export interface ElencoReparti {
  ordine: OrdineElencoReparti;
  includiInattivi: boolean;
  generatoIl: string;
  nomeFile: string;
  totale: number;
  gruppi: { titolo: string | null; reparti: Reparto[] }[];
}

const confronta = (a: Reparto, b: Reparto) => a.nome.localeCompare(b.nome, "it", { sensitivity: "base" });
export const etichettaCapienza = (r: Reparto) => r.capienza_massima === null ? "Senza limite" : String(r.capienza_massima);

export function creaElencoReparti(reparti: Reparto[], ordine: OrdineElencoReparti, includiInattivi: boolean, adesso = new Date()): ElencoReparti {
  const scelti = reparti.filter((r) => includiInattivi || r.attivo).sort(confronta);
  const gruppi = ordine === "alfabetico"
    ? [{ titolo: null, reparti: scelti }]
    : ([1, 2, 3] as const).map((anno) => ({ titolo: `Disponibili dal ${anno}° anno`, reparti: scelti.filter((r) => r.anno_minimo_accesso === anno) })).filter((g) => g.reparti.length);
  const data = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(adesso);
  const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }).format(adesso);
  return { ordine, includiInattivi, generatoIl: ora, nomeFile: `reparti-${ordine === "anno" ? "per-anno" : "alfabetico"}-${data}.pdf`, totale: scelti.length, gruppi };
}

export function definizionePdfElencoReparti(elenco: ElencoReparti): TDocumentDefinitions {
  const content: Content[] = [
    { text: "Elenco dei reparti", fontSize: 19, bold: true, color: "#0e7490", margin: [0, 0, 0, 8] },
    { text: `${elenco.totale} ${elenco.totale === 1 ? "reparto" : "reparti"} · ${elenco.ordine === "anno" ? "Ordinati per anno da cui sono disponibili" : "In ordine alfabetico"} · ${elenco.includiInattivi ? "Inclusi i reparti non attivi" : "Solo reparti attivi"}`, fontSize: 9, margin: [0, 0, 0, 5] },
    { text: `Generato il ${elenco.generatoIl} (Europe/Rome). La capienza massima è espressa in numero di tirocinanti.`, fontSize: 8, color: "#475569", margin: [0, 0, 0, 14] },
  ];
  if (!elenco.totale) content.push({ text: "Nessun reparto da elencare.", fontSize: 10, color: "#475569" });
  for (const gruppo of elenco.gruppi) {
    const colonne = elenco.ordine === "alfabetico" ? 4 : 3;
    const intestazione = elenco.ordine === "alfabetico" ? ["N.", "Reparto", "Disponibile dal", "Capienza massima"] : ["N.", "Reparto", "Capienza massima"];
    const body: TableCell[][] = [];
    if (gruppo.titolo) body.push([{ text: `${gruppo.titolo} · ${gruppo.reparti.length} ${gruppo.reparti.length === 1 ? "reparto" : "reparti"}`, colSpan: colonne, bold: true, color: "#ffffff", fillColor: "#0f172a", fontSize: 10 }, ...Array.from({ length: colonne - 1 }, () => ({}))]);
    body.push(intestazione.map((text, i) => ({ text, bold: true, fillColor: "#e2e8f0", fontSize: 8.5, alignment: i === colonne - 1 ? "right" as const : "left" as const })));
    gruppo.reparti.forEach((r, i) => body.push([
      { text: String(i + 1), fontSize: 8.5 },
      { text: `${r.nome}${r.attivo ? "" : " (non attivo)"}`, bold: true, fontSize: 9, color: r.attivo ? "#0f172a" : "#64748b" },
      ...(elenco.ordine === "alfabetico" ? [{ text: `${r.anno_minimo_accesso}° anno`, fontSize: 8.5 }] : []),
      { text: etichettaCapienza(r), fontSize: 9, bold: r.capienza_massima !== null, alignment: "right" as const, color: r.capienza_massima === null ? "#64748b" : "#0f172a" },
    ]));
    content.push({
      margin: [0, 0, 0, 14],
      table: { headerRows: gruppo.titolo ? 2 : 1, dontBreakRows: true, keepWithHeaderRows: 1, widths: elenco.ordine === "alfabetico" ? [21, "*", 90, 90] : [21, "*", 90], body },
      layout: {
        hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => "#e2e8f0",
        paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 6, paddingBottom: () => 6,
      },
    });
  }
  return {
    pageSize: "A4", pageMargins: [32, 50, 32, 40],
    info: { title: "Elenco dei reparti", author: "NurseFlow", subject: "Reparti e capienza massima di tirocinanti" },
    defaultStyle: { font: "Roboto", fontSize: 9, color: "#0f172a" },
    header: { text: "NurseFlow  /  Reparti", fontSize: 10, bold: true, margin: [32, 22, 32, 0] },
    footer: (pagina, totale) => ({ columns: [
      { text: "Reparti e capienza massima", fontSize: 8, color: "#64748b" },
      { text: `Pagina ${pagina} di ${totale}`, alignment: "right", fontSize: 8, color: "#64748b" },
    ], margin: [32, 12, 32, 0] }),
    content,
  };
}
