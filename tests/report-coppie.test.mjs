import assert from "node:assert/strict";
import test from "node:test";
import { creaReportCoppie } from "../lib/rotazione/report-coppie.ts";
import { definizionePdfReportCoppie } from "../lib/pdf/report-coppie-document.ts";

const data = new Date("2026-12-15T23:30:00Z"); // Roma: 16 dicembre
const studente = (id, cognome, anno_corso, gruppo, ctrl_status = 0) => ({ id, cognome, nome: "Anna", matricola: id === "solo" ? null : `M-${id}`, anno_accademico: "2025/2026", anno_corso, gruppo, ctrl_status });
const studenti = [
  studente("a", "Zanetti", "1", "A"), studente("b", "Alberti", "1", "A"), studente("c", "Conti", "2", "A"), studente("d", "Dori", "1", "B"),
  studente("solo", "Esposito", "2", "A"), studente("orfano", "Fusco", "1", "A"), studente("chiuso", "Greco", "1", "A", 1),
  studente("soloB", "Hofer", "3", "B"), studente("x", "Ielo", "X", null),
];
const coppie = [
  { id: "ab", studente_1_id: "a", studente_2_id: "b", attiva: true },
  { id: "mista", studente_1_id: "c", studente_2_id: "d", attiva: true },
  { id: "orfana", studente_1_id: "orfano", studente_2_id: null, attiva: true },
  { id: "vecchia", studente_1_id: "solo", studente_2_id: "chiuso", attiva: false },
];

test("report coppie: coppie attive e studenti senza coppia del canale, per anno", () => {
  const prima = structuredClone({ coppie, studenti });
  const r = creaReportCoppie(coppie, studenti, "A", "tutti", data);
  assert.deepEqual(r.anni.map((a) => [a.etichetta, a.coppie.map((c) => c.id), a.singoli.map((s) => s.id)]), [["1° anno", ["ab"], ["orfano"]], ["2° anno", ["mista"], ["solo"]]]);
  assert.deepEqual(r.anni[0].coppie[0].componenti.map((s) => s.nominativo), ["Alberti Anna", "Zanetti Anna"]);
  assert.deepEqual([r.coppie, r.singoli, r.studenti, r.senzaCanale], [2, 2, 5, 1]);
  assert.equal(r.anni[1].singoli[0].matricola, "—");
  assert.equal(r.nomeFile, "NurseFlow-Coppie-Canale-A-2026-12-16-ore-00-30.pdf");
  assert.deepEqual({ coppie, studenti }, prima);
});

test("report coppie: una coppia mista compare in entrambi i canali, segnalata", () => {
  const a = creaReportCoppie(coppie, studenti, "A", "tutti", data).anni[1].coppie[0];
  assert.equal(a.canaliDiversi, true);
  assert.deepEqual(a.componenti.map((s) => s.differenze), [[], ["Canale B", "1° anno"]]);
  const b = creaReportCoppie(coppie, studenti, "B", "tutti", data);
  assert.deepEqual(b.anni.map((x) => [x.corso, x.coppie.map((c) => c.id), x.singoli.map((s) => s.id)]), [["1", ["mista"], []], ["3", [], ["soloB"]]]);
});

test("report coppie: filtro per anno e report vuoto", () => {
  const r = creaReportCoppie(coppie, studenti, "A", "2", data);
  assert.deepEqual(r.anni.map((a) => a.corso), ["2"]);
  assert.match(r.nomeFile, /Canale-A-Anno-2-/);
  const vuoto = creaReportCoppie(coppie, studenti, "B", "X", data);
  assert.equal(vuoto.anni.length, 0);
  assert.ok(!definizionePdfReportCoppie(vuoto).content.some((c) => c.table));
});

test("PDF report coppie: totali, sezioni e coppie miste", () => {
  const pdf = definizionePdfReportCoppie(creaReportCoppie(coppie, studenti, "A", "tutti", data));
  assert.deepEqual(pdf.content.filter((c) => c.table).map((c) => c.table.body[0][0].text), ["1° anno · Coppie e gruppi (1)", "1° anno · Studenti senza coppia (1)", "2° anno · Coppie e gruppi (1)", "2° anno · Studenti senza coppia (1)"]);
  const testo = JSON.stringify(pdf.content);
  for (const atteso of ["Canale A", "Alberti Anna", "M-a", "Componenti di canali diversi", "16/12/2026", "Studenti senza coppia: 2"]) assert.ok(testo.includes(atteso), atteso);
  assert.ok(!testo.includes("Greco"));
});

test("PDF report coppie: due voci per riga, in ordine e senza spezzare le coppie", () => {
  const tre = ["p", "q", "r"].map((id) => studente(id, id, "3", "A"));
  const { table } = definizionePdfReportCoppie(creaReportCoppie([], tre, "A", "tutti", data)).content.find((c) => c.table);
  assert.equal(table.dontBreakRows, true);
  assert.equal(table.headerRows, 2);
  assert.ok(table.body.every((riga) => riga.length === 4));
  assert.deepEqual(table.body.slice(2).map((riga) => [riga[0].text, riga[2].text]), [["1", "2"], ["3", ""]]);
});
