import assert from "node:assert/strict";
import test from "node:test";
import { anniImmatricolazioneRiassunto, creaRiassuntoStudenti } from "../lib/rotazione/riassunto-studenti.ts";
import { definizionePdfRiassuntoStudenti } from "../lib/pdf/riassunto-studenti-document.ts";

const data = new Date("2026-11-09T23:30:00Z"); // Roma: 10 novembre
const studente = (id, cognome, gruppo, anno = "2024/2025", ctrl_status = 0) => ({
  id, cognome, nome: "Anna", matricola: id === "vuoto" ? null : `M-${id}`,
  anno_accademico: anno, anno_corso: "3", gruppo, ctrl_status,
});
const dati = {
  studenti: [studente("z", "Zanetti", "A"), studente("a", "Alberti", "A"), studente("b", "Bianchi", "B"),
    studente("vuoto", "D’Angiò", null), studente("chiuso", "Verdi", "A", "2024/2025", 1),
    studente("nuovo", "Neri", "B", "2025/2026"), studente("soloChiuso", "Rossi", "A", "2023/2024", 1)],
  coppie: [{ id: "gruppo", studente_1_id: "a", studente_2_id: "b", studenti_aggiuntivi_ids: ["nuovo"], attiva: false }],
  reparti: ["Medicina interna", "Cardiologia", "Neurologia", "Pediatria", "Chirurgia", "Urologia"].map((nome, i) => ({
    id: `r${i}`, nome, attivo: i !== 1, anno_minimo_accesso: 1, capienza_massima: null,
  })),
  reparti_frequentati: [{ studente_id: "a", reparto_id: "r0" }, { studente_id: "a", reparto_id: "r0" },
    { studente_id: "chiuso", reparto_id: "r1" }, { studente_id: "nuovo", reparto_id: "r5" }],
  periodi: [
    { id: "passato", data_inizio: "2026-08-01", data_fine: "2026-08-31", stato: "completata" },
    { id: "ieri", data_inizio: "2026-11-01", data_fine: "2026-11-09", stato: "generata" },
    { id: "oggi", data_inizio: "2026-11-01", data_fine: "2026-11-10", stato: "attiva" },
    { id: "futuro", data_inizio: "2026-12-01", data_fine: "2026-12-31", stato: "generata" },
    { id: "bozza", data_inizio: "2026-08-01", data_fine: "2026-08-31", stato: "bozza" },
  ],
  assegnazioni: [
    { id: "g", coppia_id: "gruppo", studente_id: null, reparto_id: "r1", periodo_rotazione_id: "passato" },
    { id: "doppio", coppia_id: null, studente_id: "a", reparto_id: "r0", periodo_rotazione_id: "passato" },
    { id: "i", coppia_id: null, studente_id: "a", reparto_id: "r2", periodo_rotazione_id: "ieri" },
    { id: "o", coppia_id: null, studente_id: "a", reparto_id: "r3", periodo_rotazione_id: "oggi" },
    { id: "f", coppia_id: null, studente_id: "a", reparto_id: "r4", periodo_rotazione_id: "futuro" },
    { id: "b", coppia_id: null, studente_id: "a", reparto_id: "r5", periodo_rotazione_id: "bozza" },
  ],
};

test("riassunto: coorti multiple e canali, ordine italiano, studenti attivi e senza reparti", () => {
  const prima = structuredClone(dati);
  assert.deepEqual(anniImmatricolazioneRiassunto(dati), ["2025/2026", "2024/2025", "2023/2024"]);
  const report = creaRiassuntoStudenti(dati, ["2024/2025", "2025/2026", "2024/2025"], false, data);
  assert.deepEqual(report.anni.map((a) => a.anno), ["2025/2026", "2024/2025"]);
  assert.equal(report.studenti, 5);
  const anno = report.anni[1];
  assert.deepEqual(anno.canali.map((c) => c.canale), ["A", "B", null]);
  assert.deepEqual(anno.canali[0].studenti.map((s) => s.id), ["a", "z"]);
  assert.deepEqual(anno.canali[0].studenti[1].reparti, []);
  assert.equal(anno.canali[2].studenti[0].matricola, "—");
  assert.deepEqual(dati, prima);
});

test("riassunto: unione senza duplicati di pregressi e sole turnazioni concluse, gruppi storici e timezone", () => {
  const report = creaRiassuntoStudenti(dati, ["2024/2025", "2025/2026"], false, data);
  const studenti = report.anni.flatMap((a) => a.canali.flatMap((c) => c.studenti));
  assert.deepEqual(studenti.find((s) => s.id === "a").reparti, ["Cardiologia", "Medicina interna", "Neurologia"]);
  assert.deepEqual(studenti.find((s) => s.id === "b").reparti, ["Cardiologia"]);
  assert.deepEqual(studenti.find((s) => s.id === "nuovo").reparti, ["Cardiologia", "Urologia"]);
  assert.equal(report.reparti, 6);
  assert.match(report.generatoIl, /10\/11\/2026/);
  assert.match(report.generatoIl, /00:30/);
  assert.ok(!studenti.find((s) => s.id === "a").reparti.includes("Pediatria"));
});

test("riassunto: chiusi opzionali, coorte senza attivi, selezioni non valide", () => {
  const report = creaRiassuntoStudenti(dati, ["2024/2025"], true, data);
  const chiuso = report.anni[0].canali[0].studenti.find((s) => s.id === "chiuso");
  assert.equal(chiuso.chiuso, true);
  assert.deepEqual(chiuso.reparti, ["Cardiologia"]);
  assert.equal(creaRiassuntoStudenti(dati, ["2023/2024"], false, data).studenti, 0);
  assert.throws(() => creaRiassuntoStudenti(dati, [], false, data), /Seleziona almeno/);
  assert.throws(() => creaRiassuntoStudenti(dati, ["2099/2100"], false, data), /non è più presente/);
});

test("PDF riassunto: intestazioni anno e canale ripetute, cambio pagina per coorte, righe integre", () => {
  const report = creaRiassuntoStudenti(dati, ["2024/2025", "2025/2026"], false, data);
  const pdf = definizionePdfRiassuntoStudenti(report);
  const tabelle = pdf.content.filter((c) => c.table);
  assert.ok(tabelle.length >= 3);
  for (const { table } of tabelle) {
    assert.equal(table.headerRows, 2);
    assert.equal(table.dontBreakRows, true);
    assert.match(table.body[0][0].text, /Anno (II|III) · Canale/);
  }
  assert.ok(pdf.content.some((c) => c.text === "Anno III" && c.pageBreak === "before"));
  assert.ok(pdf.content.some((c) => c.text === "Anno accademico 2026/2027"));
  assert.doesNotMatch(JSON.stringify(pdf.content), /2024\/2025|2025\/2026|Anno di immatricolazione/);
  assert.match(pdf.footer(2, 3).columns[1].text, /Pagina 2 di 3/);
  assert.ok(JSON.stringify(pdf.content).includes("Nessun reparto registrato"));
  const vuoto = definizionePdfRiassuntoStudenti(creaRiassuntoStudenti(dati, ["2023/2024"], false, data));
  assert.ok(!vuoto.content.some((c) => c.table));
});

test("riassunto: anno di corso corrente in numeri romani e passaggio del 1 novembre in Europe/Rome", () => {
  const prima = creaRiassuntoStudenti(dati, ["2025/2026"], false, new Date("2026-10-31T22:59:59Z"));
  const dopo = creaRiassuntoStudenti(dati, ["2025/2026", "2024/2025", "2023/2024"], true, new Date("2026-10-31T23:00:00Z"));
  assert.equal(prima.annoAccademicoCorrente, "2025/2026");
  assert.equal(prima.anni[0].etichetta, "Anno I");
  assert.equal(dopo.annoAccademicoCorrente, "2026/2027");
  assert.deepEqual(dopo.anni.map((a) => a.etichetta), ["Anno II", "Anno III", "Fuori corso"]);
  assert.equal(dopo.nomeFile, "NurseFlow-Riassunto-studenti-2026-2027-Anno-II_Anno-III_Fuori-corso.pdf");
  const attuali = { ...dati, studenti: [studente("primo", "Rossi", "A", "2026/2027")] };
  assert.equal(creaRiassuntoStudenti(attuali, ["2026/2027"], false, data).anni[0].etichetta, "Anno I");
});
