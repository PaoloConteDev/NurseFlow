import assert from "node:assert/strict";
import test from "node:test";
import { idsStudentiCoppia, filtraCoppie, ordinaCoppiePerAnnoECanale } from "../lib/rotazione/coppie.ts";
import { calcolaOccupazioneReparti, contestoPeriodo, generaRotazione, storicoRepartiStudente, studentiDisponibiliPerCoppia, validaAssegnazione } from "../lib/rotazione/motore.ts";
import { elencaPresenze } from "../lib/rotazione/presenze.ts";
import { creaReportPlanning } from "../lib/rotazione/planning-report.ts";

const studenti = ["Uno", "Due", "Terzo", "Quarto"].map((nome, i) => ({ id: `s${i+1}`, nome, cognome: "Test", matricola: `m${i+1}`, anno_accademico: "2025/2026", anno_corso: "2", gruppo: "A", ctrl_status: 0 }));
const gruppo = { id: "g", studente_1_id: "s1", studente_2_id: "s2", studenti_aggiuntivi_ids: ["s3", "s4"], attiva: true };
const reparto = { id: "r", nome: "Medicina", anno_minimo_accesso: 2, capienza_massima: 4, attivo: true };
const periodo = { id: "p", nome: "Ottobre", data_inizio: "2026-10-01", data_fine: "2026-10-31", stato: "attiva" };
const assegnazione = { id: "a", periodo_rotazione_id: "p", reparto_id: "r", coppia_id: "g", studente_id: null, tipo_assegnazione: "automatica", forzatura_regole: false };
const dati = { studenti, coppie: [gruppo], reparti: [reparto], periodi: [periodo], assegnazioni: [assegnazione], reparti_frequentati: [] };

test("gruppi: ricerca, disponibilità e ordine includono terzo e quarto componente", () => {
  assert.deepEqual(idsStudentiCoppia(gruppo), ["s1", "s2", "s3", "s4"]);
  assert.equal(filtraCoppie([gruppo], studenti, "Terzo Quarto").length, 1);
  assert.deepEqual(studentiDisponibiliPerCoppia(studenti, [gruppo]), []);
  const altro = { ...gruppo, id: "altro", studenti_aggiuntivi_ids: [] };
  const primoAnno = studenti.map((s) => s.id === "s4" ? { ...s, anno_corso: "1" } : s);
  assert.equal(ordinaCoppiePerAnnoECanale([altro, gruppo], primoAnno)[0].id, gruppo.id);
});

test("gruppi: capienza, anno e reparti pregressi di ogni componente", () => {
  assert.equal(validaAssegnazione(gruppo, reparto, studenti, [gruppo], [], 0).valida, true);
  assert.equal(validaAssegnazione(gruppo, { ...reparto, capienza_massima: 3 }, studenti, [gruppo], [], 0).valida, false);
  const inesperto = studenti.map((s) => s.id === "s3" ? { ...s, anno_corso: "1" } : s);
  assert.equal(validaAssegnazione(gruppo, reparto, inesperto, [gruppo], [], 0).valida, false);
  assert.equal(validaAssegnazione(gruppo, reparto, studenti, [gruppo], [], 0, [{ studente_id: "s4", reparto_id: "r" }]).valida, false);
  assert.equal(validaAssegnazione(gruppo, reparto, studenti.slice(0, 3), [gruppo], [], 0).valida, false);
  const chiusi = studenti.map((s) => s.id === "s4" ? { ...s, ctrl_status: 1 } : s);
  assert.equal(generaRotazione({ coppie: [gruppo], studenti: chiusi, reparti: [reparto], storico: [] }).length, 0);
  assert.equal(generaRotazione({ coppie: [gruppo], studenti: studenti.slice(0, 3), reparti: [reparto], storico: [] }).length, 0);
});

test("gruppi: generazione occupa quattro posti; sovrapposizioni e storico rimangono individuali", () => {
  const singolo = { ...gruppo, id: "singolo", studente_1_id: "s5", studente_2_id: null, studenti_aggiuntivi_ids: [] };
  const esito = generaRotazione({ coppie: [gruppo, singolo], studenti: [...studenti, { ...studenti[0], id: "s5" }], reparti: [reparto], storico: [] });
  assert.equal(esito[0].reparto_id, "r");
  assert.equal(esito[1].reparto_id, null);
  assert.equal(calcolaOccupazioneReparti([reparto], [assegnazione], [gruppo]).get("r"), 4);
  assert.equal(contestoPeriodo(dati, { ...periodo, id: "nuovo" }).occupazione.get("r"), 4);
  assert.equal(storicoRepartiStudente("s4", [{ ...gruppo, attiva: false }], [assegnazione]).has("r"), true);
});

test("gruppi storici: Planning e PDF contengono tutti i componenti", () => {
  const storico = { ...dati, coppie: [{ ...gruppo, attiva: false }] };
  assert.equal(elencaPresenze(storico, "2026-10-09").length, 4);
  const report = creaReportPlanning(storico, { reparto: "tutti", studente: "", anno: "tutti", canale: "tutti", periodo: "tutti" }, "vista", "2026/2027", new Date("2026-10-09T10:00:00Z"));
  assert.equal(report.righe.length, 4);
});
