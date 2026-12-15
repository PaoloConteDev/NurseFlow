import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import type { ReportCoppie, StudenteReportCoppie } from "../rotazione/report-coppie";

export function definizionePdfReportCoppie(report: ReportCoppie): TDocumentDefinitions {
  const titolo = `Coppie di tirocinio · Canale ${report.canale}`;
  const content: Content[] = [
    { text: titolo, fontSize: 19, bold: true, color: "#0e7490", margin: [0, 0, 0, 8] },
    { text: report.filtroAnno, fontSize: 11, bold: true, margin: [0, 0, 0, 8] },
    { text: `Coppie e gruppi: ${report.coppie} · Studenti senza coppia: ${report.singoli} · Studenti del canale: ${report.studenti}`, fontSize: 9, margin: [0, 0, 0, 5] },
    { text: `Generato il ${report.generatoIl} (Europe/Rome)`, fontSize: 8, color: "#475569", margin: [0, 0, 0, 14] },
  ];
  const tabella = (intestazione: string, righe: { studenti: StudenteReportCoppie[]; nota?: string }[]): Content => {
    const body: TableCell[][] = [
      [{ text: intestazione, colSpan: 3, bold: true, color: "#ffffff", fillColor: "#0f172a", fontSize: 10 }, {}, {}],
      ["N.", "Studenti", "Matricola"].map((text) => ({ text, bold: true, fillColor: "#e2e8f0", fontSize: 8.5 })),
      ...righe.map(({ studenti, nota }, i): TableCell[] => [
        { text: String(i + 1), fontSize: 8.5 },
        { stack: [
          ...studenti.map((s): Content => ({ text: [{ text: s.nominativo, bold: true }, ...(s.differenze.length ? [{ text: ` (${s.differenze.join(", ")})`, color: "#92400e" }] : [])], fontSize: 8.5, lineHeight: 1.25 })),
          ...(nota ? [{ text: nota, fontSize: 7.5, color: "#92400e" }] : []),
        ] },
        { stack: studenti.map((s): Content => ({ text: s.matricola, fontSize: 8.5, lineHeight: 1.25 })) },
      ]),
    ];
    return {
      margin: [0, 0, 0, 14],
      table: { headerRows: 2, dontBreakRows: true, keepWithHeaderRows: 1, widths: [21, "*", 90], body },
      layout: {
        hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => "#e2e8f0",
        paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 6, paddingBottom: () => 6,
        fillColor: (riga) => riga > 1 && riga % 2 === 0 ? "#f8fafc" : null,
      },
    };
  };
  for (const anno of report.anni) {
    if (anno.coppie.length) content.push(tabella(`${anno.etichetta} · Coppie e gruppi (${anno.coppie.length})`, anno.coppie.map((c) => ({ studenti: c.componenti, nota: c.canaliDiversi ? "Componenti di canali diversi" : undefined }))));
    if (anno.singoli.length) content.push(tabella(`${anno.etichetta} · Studenti senza coppia (${anno.singoli.length})`, anno.singoli.map((s) => ({ studenti: [s] }))));
  }
  if (!report.anni.length) content.push({ text: "Nessuno studente attivo con questi filtri.", color: "#475569" });
  return {
    pageSize: "A4", pageMargins: [32, 50, 32, 40],
    info: { title: titolo, author: "NurseFlow", subject: report.filtroAnno },
    defaultStyle: { font: "Roboto", fontSize: 9, color: "#0f172a" },
    header: { text: "NurseFlow  /  Coppie", fontSize: 10, bold: true, margin: [32, 22, 32, 0] },
    footer: (pagina, totale) => ({ columns: [
      { text: titolo, fontSize: 8, color: "#64748b" },
      { text: `Pagina ${pagina} di ${totale}`, alignment: "right", fontSize: 8, color: "#64748b" },
    ], margin: [32, 12, 32, 0] }),
    content,
  };
}
