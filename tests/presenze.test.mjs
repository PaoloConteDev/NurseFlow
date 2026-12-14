import assert from "node:assert/strict";
import test from "node:test";
import { elencaPresenze, filtraPresenze } from "../lib/rotazione/presenze.ts";

const studenti = [
  { id: "s1", nome: "Mario", cognome: "Rossi", matricola: "100", anno_corso: "2", gruppo: "A", ctrl_status: 0 },
  { id: "s2", nome: "Anna", cognome: "Verdi", matricola: "101", anno_corso: "3", gruppo: "B", ctrl_status: 1 },
  { id: "s3", nome: "Luca", cognome: "Blu", matricola: "102", anno_corso: "X", gruppo: null, ctrl_status: 0 },
];
const dati = {
  studenti,
  coppie: [{ id: "c1", studente_1_id: "s1", studente_2_id: "s2", attiva: false }],
  reparti: [{ id: "r1", nome: "Medicina", attivo: false }, { id: "r2", nome: "Chirurgia", attivo: true }],
  periodi: [
    { id: "oggi", nome: "Corrente", data_inizio: "2026-10-01", data_fine: "2026-12-31", stato: "generata" },
    { id: "prima", nome: "Precedente", data_inizio: "2026-07-01", data_fine: "2026-09-30", stato: "completata" },
    { id: "dopo", nome: "Futuro", data_inizio: "2027-01-01", data_fine: "2027-03-31", stato: "generata" },
    { id: "bozza", nome: "Bozza", data_inizio: "2026-10-01", data_fine: "2026-12-31", stato: "bozza" },
  ],
  assegnazioni: [
    { id: "a1", periodo_rotazione_id: "oggi", reparto_id: "r1", coppia_id: "c1", studente_id: null },
    ...["prima", "dopo", "bozza"].map((periodo, i) => ({ id: `a${i+2}`, periodo_rotazione_id: periodo, reparto_id: "r2", coppia_id: null, studente_id: "s3" })),
  ],
};
const tutti = { reparto: "tutti", studente: "", anno: "tutti", canale: "tutti", periodo: "tutti" };

test("presenze: espansione coppie storiche e assegnazioni singole, mai bozze", () => {
  const righe = elencaPresenze(dati, "2026-10-01");
  assert.equal(righe.length, 4);
  assert.equal(new Set(righe.map((r) => r.id)).size, 4);
  assert.equal(righe.filter((r) => r.periodo.id === "oggi").length, 2);
  assert.ok(righe.some((r) => r.studente.ctrl_status === 1 && !r.reparto.attivo));
  assert.equal(righe.find((r) => r.periodo.id === "prima").stato, "conclusa");
  assert.equal(righe.find((r) => r.periodo.id === "dopo").stato, "programmata");
  assert.equal(elencaPresenze({ ...dati, assegnazioni: [] }, "2026-10-01").length, 0);
});

test("presenze: periodo in corso inclusivo, anche se non marcato attiva", () => {
  for (const oggi of ["2026-10-01", "2026-12-31"]) {
    assert.equal(filtraPresenze(elencaPresenze(dati, oggi), { ...tutti, periodo: "oggi" }).length, 2);
  }
  assert.equal(filtraPresenze(elencaPresenze(dati, "2027-01-01"), { ...tutti, periodo: "oggi" }).length, 1);
});

test("presenze: filtri combinati per reparto, studente, anno, canale e periodo", () => {
  const righe = elencaPresenze(dati, "2026-10-01");
  assert.equal(filtraPresenze(righe, { reparto: "r1", studente: " MARIO ROSSI ", anno: "2", canale: "A", periodo: "oggi" })[0].studente.id, "s1");
  assert.equal(filtraPresenze(righe, { ...tutti, studente: "101" })[0].studente.id, "s2");
  assert.equal(filtraPresenze(righe, { ...tutti, canale: "nessuno", anno: "X", periodo: "dopo" }).length, 1);
  assert.equal(filtraPresenze(righe, { ...tutti, reparto: "r2", canale: "A" }).length, 0);
  assert.equal(filtraPresenze(righe, { ...tutti, studente: "nessuno" }).length, 0);
});
