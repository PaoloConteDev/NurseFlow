import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import type { ReportPlanning } from "../rotazione/planning-report";

export function definizionePdfPlanning(report: ReportPlanning): TDocumentDefinitions {
  const intestazioni = ["Studente", "Matricola", "Reparto", report.modalita === "annuale" ? "Corso a inizio\nrotazione" : "Corso attuale", "Canale\nattuale", "Periodo e date", "Situazione"];
  const contenuto: Content[] = [
    { text: report.titolo, fontSize: 19, bold: true, color: "#0e7490", margin: [0, 0, 0, 8] },
    { text: report.riferimento, fontSize: 11, bold: true, margin: [0, 0, 0, 5] },
    { text: report.criteri.join("  |  "), fontSize: 9, color: "#475569", margin: [0, 0, 0, 8] },
    { text: `${report.studenti} studenti distinti  |  ${report.righe.length} assegnazioni individuali  |  Generato il ${report.generatoIl} (Europe/Rome)`, fontSize: 9, margin: [0, 0, 0, 8] },
    { text: report.note, fontSize: 8, color: "#475569", margin: [0, 0, 0, 14] },
  ];
  if (report.righe.length) contenuto.push({
    table: {
      headerRows: 1, dontBreakRows: true, keepWithHeaderRows: 1,
      widths: ["*", 48, "*", 64, 35, 172, 67],
      body: [
        intestazioni.map((text) => ({ text, bold: true, color: "#ffffff", fillColor: "#0f172a", fontSize: 8 })),
        ...report.righe.map((r) => [r.studente, r.matricola, r.reparto, r.corso, r.canale, `${r.periodo}\n${r.date}`, r.situazione].map((text) => ({ text, fontSize: 8.5 }))),
      ],
    },
    layout: {
      hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => "#e2e8f0",
      paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 7, paddingBottom: () => 7,
      fillColor: (riga) => riga > 0 && riga % 2 === 0 ? "#f8fafc" : null,
    },
  });
  else contenuto.push({ text: "Nessuna assegnazione confermata corrisponde ai criteri selezionati.", margin: [0, 15, 0, 0], fontSize: 11 });
  return {
    pageSize: "A4", pageOrientation: "landscape", pageMargins: [32, 51, 32, 40],
    info: { title: report.titolo, author: "NurseFlow", subject: report.riferimento },
    defaultStyle: { font: "Roboto", fontSize: 9, color: "#0f172a" },
    header: { text: "NurseFlow  /  Tirocini infermieristici", fontSize: 10, bold: true, color: "#0f172a", margin: [32, 22, 32, 0] },
    footer: (pagina, totale) => ({ columns: [
      { text: "Planning - Assegnazioni confermate", color: "#64748b", fontSize: 8 },
      { text: `Pagina ${pagina} di ${totale}`, alignment: "right", color: "#64748b", fontSize: 8 },
    ], margin: [32, 12, 32, 0] }),
    content: contenuto,
  };
}
