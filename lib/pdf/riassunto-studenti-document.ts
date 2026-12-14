import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import type { RiassuntoStudenti } from "../rotazione/riassunto-studenti";

export function definizionePdfRiassuntoStudenti(report: RiassuntoStudenti): TDocumentDefinitions {
  const content: Content[] = [
    { text: "Riassunto tirocini degli studenti", fontSize: 19, bold: true, color: "#0e7490", margin: [0, 0, 0, 8] },
    { text: `Anno accademico ${report.annoAccademicoCorrente}`, fontSize: 11, bold: true, margin: [0, 0, 0, 8] },
    { text: `${report.studenti} studenti · ${report.reparti} reparti complessivi · ${report.includiChiusi ? "Inclusi gli studenti chiusi" : "Solo studenti attivi"}`, fontSize: 9, margin: [0, 0, 0, 5] },
    { text: `Generato il ${report.generatoIl} (Europe/Rome)`, fontSize: 8, color: "#475569", margin: [0, 0, 0, 8] },
    { text: report.note, fontSize: 8, color: "#475569", margin: [0, 0, 0, 14] },
  ];
  report.anni.forEach((anno, index) => {
    content.push({ text: anno.etichetta, fontSize: 14, bold: true, margin: [0, 0, 0, 10], ...(index ? { pageBreak: "before" as const } : {}) });
    for (const canale of anno.canali) {
      const titolo = `${anno.etichetta} · ${canale.canale ? `Canale ${canale.canale}` : "Canale non assegnato"} · ${canale.studenti.length} studenti`;
      if (!canale.studenti.length) {
        content.push({ text: `${titolo}\nNessuno studente.`, fontSize: 9, color: "#475569", margin: [0, 4, 0, 12] });
        continue;
      }
      const body: TableCell[][] = [
        [{ text: titolo, colSpan: 4, bold: true, color: "#ffffff", fillColor: "#0f172a", fontSize: 10 }, {}, {}, {}],
        ["N.", "Studente", "Matricola", "Reparti frequentati"].map((text) => ({ text, bold: true, fillColor: "#e2e8f0", fontSize: 8.5 })),
        ...canale.studenti.map((studente, i): TableCell[] => [
          { text: String(i + 1), fontSize: 8.5 },
          { text: `${studente.nominativo}${studente.chiuso ? " (chiuso)" : ""}`, bold: true, fontSize: 8.5 },
          { text: studente.matricola, fontSize: 8 },
          { text: studente.reparti.length ? studente.reparti.join("; ") : "Nessun reparto registrato", fontSize: 8.5, color: studente.reparti.length ? "#0f172a" : "#64748b" },
        ]),
      ];
      content.push({
        margin: [0, 0, 0, 14],
        table: { headerRows: 2, dontBreakRows: true, keepWithHeaderRows: 1, widths: [21, 130, 61, "*"], body },
        layout: {
          hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => "#e2e8f0",
          paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 7, paddingBottom: () => 7,
          fillColor: (riga) => riga > 1 && riga % 2 === 0 ? "#f8fafc" : null,
        },
      });
    }
  });
  return {
    pageSize: "A4", pageMargins: [32, 50, 32, 40],
    info: { title: "Riassunto tirocini degli studenti", author: "NurseFlow", subject: `Anno accademico ${report.annoAccademicoCorrente} · ${report.anni.map((a) => a.etichetta).join(", ")}` },
    defaultStyle: { font: "Roboto", fontSize: 9, color: "#0f172a" },
    header: { text: "NurseFlow  /  Anagrafica studenti", fontSize: 10, bold: true, margin: [32, 22, 32, 0] },
    footer: (pagina, totale) => ({ columns: [
      { text: "Riassunto dei reparti frequentati", fontSize: 8, color: "#64748b" },
      { text: `Pagina ${pagina} di ${totale}`, alignment: "right", fontSize: 8, color: "#64748b" },
    ], margin: [32, 12, 32, 0] }),
    content,
  };
}
