import assert from "node:assert/strict";
import test from "node:test";
import { anniAccademiciReport, creaReportPlanning, intervalloAnnoAccademico } from "../lib/rotazione/planning-report.ts";
import { definizionePdfPlanning } from "../lib/pdf/planning-document.ts";

const data = new Date("2026-11-02T11:00:00Z");
const filtri = { reparto: "tutti", studente: "", anno: "tutti", canale: "tutti", periodo: "oggi" };
const dati = {
  studenti: [
    { id: "s1", nome: "Anna", cognome: "Rossi", matricola: "101", anno_accademico: "2025/2026", anno_corso: "2", gruppo: "A", ctrl_status: 0 },
    { id: "s2", nome: "Luca", cognome: "Verdi", matricola: "102", anno_accademico: "2024/2025", anno_corso: "3", gruppo: "B", ctrl_status: 1 },
  ],
  coppie: [{ id: "c1", studente_1_id: "s1", studente_2_id: "s2", attiva: false }],
  reparti: [{ id: "r1", nome: "Medicina", attivo: false }],
  periodi: [
    { id: "p1", nome: "Corrente", data_inizio: "2026-11-01", data_fine: "2026-12-31", stato: "generata" },
    { id: "p2", nome: "Confine iniziale", data_inizio: "2026-10-01", data_fine: "2026-11-01", stato: "completata" },
    { id: "p3", nome: "Confine finale", data_inizio: "2027-10-31", data_fine: "2027-11-30", stato: "generata" },
    { id: "p4", nome: "Escluso prima", data_inizio: "2026-06-01", data_fine: "2026-10-31", stato: "completata" },
    { id: "p5", nome: "Escluso dopo", data_inizio: "2027-11-01", data_fine: "2027-12-31", stato: "generata" },
    { id: "p6", nome: "Bozza", data_inizio: "2026-11-01", data_fine: "2026-12-31", stato: "bozza" },
  ],
  assegnazioni: Array.from({ length: 6 }, (_, i) => ({ id: `a${i+1}`, reparto_id: "r1", periodo_rotazione_id: `p${i+1}`, coppia_id: "c1", studente_id: null })),
};

test("PDF vista attuale: stessi filtri, righe individuali e conteggi distinti", () => {
  const report = creaReportPlanning(dati, { ...filtri, studente: "101", anno: "2", canale: "A", reparto: "r1" }, "vista", "2026/2027", data);
  assert.equal(report.righe.length, 1); assert.equal(report.studenti, 1);
  assert.equal(report.righe[0].studente, "Rossi Anna");
  assert.equal(report.righe[0].corso, "2° anno");
  assert.equal(report.righe[0].periodo, "Corrente");
  assert.ok(report.criteri.includes("Studente: 101"));
  assert.match(report.generatoIl, /12:00/); // Europe/Rome, non timezone della macchina
  assert.equal(report.nomeFile, "NurseFlow-Planning-vista-2026-11-02.pdf");
});

test("PDF annuale: ignora tutti i filtri, inclusi confini novembre/ottobre", () => {
  const report = creaReportPlanning(dati, { ...filtri, studente: "non esiste", anno: "X", canale: "nessuno", reparto: "assente" }, "annuale", "2026/2027", data);
  assert.equal(report.righe.length, 6); assert.equal(report.studenti, 2);
  assert.deepEqual(new Set(report.righe.map((r) => r.periodo)), new Set(["Corrente", "Confine iniziale", "Confine finale"]));
  const riga = report.righe.find((r) => r.periodo === "Confine iniziale" && r.matricola === "101");
  assert.equal(riga.corso, "1° anno"); // data originale di inizio, non corso di oggi
  assert.equal(riga.date, "01/10/2026 - 01/11/2026"); // non troncare le date
  assert.ok(report.righe.some((r) => r.studente.includes("(chiuso)")));
  assert.equal(dati.studenti[0].anno_corso, "2"); // nessuna mutazione delle anagrafiche
  assert.equal(report.nomeFile, "NurseFlow-Planning-2026-2027.pdf");
});

test("PDF: validazione anno, lista di anni, report vuoto senza tabella invalida", () => {
  assert.throws(() => intervalloAnnoAccademico("2026/2028"), /consecutivi/);
  assert.throws(() => intervalloAnnoAccademico("2026"), /non valido/);
  assert.deepEqual(intervalloAnnoAccademico("2026/2027"), { inizio: "2026-11-01", fine: "2027-10-31" });
  assert.deepEqual(anniAccademiciReport(dati, "2026/2027"), ["2027/2028", "2026/2027", "2025/2026"]);
  const report = creaReportPlanning(dati, { ...filtri, canale: "nessuno" }, "vista", "2026/2027", data);
  assert.equal(report.righe.length, 0);
  const doc = definizionePdfPlanning(report);
  assert.equal(doc.pageOrientation, "landscape");
  assert.ok(doc.content.some((r) => r.text?.includes("Nessuna assegnazione")));
  assert.ok(!doc.content.some((r) => r.table));
});

test("PDF multipagina: intestazione tabella ripetuta e righe non spezzate", () => {
  const report = creaReportPlanning(dati, filtri, "annuale", "2026/2027", data);
  const doc = definizionePdfPlanning(report);
  const tabella = doc.content.find((r) => r.table).table;
  assert.equal(tabella.headerRows, 1); assert.equal(tabella.dontBreakRows, true);
  assert.equal(tabella.body.length, report.righe.length + 1);
  assert.match(doc.footer(2, 3).columns[1].text, /Pagina 2 di 3/);
});
