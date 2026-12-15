import assert from "node:assert/strict";
import test from "node:test";

import {
  calcolaAnnoAccademicoCorrente,
  calcolaAnnoCorsoDaImmatricolazione,
  aggiornaCorsiStudenti,
  contestoPeriodo,
  generaRotazione,
  rivalidaProposte,
  storicoRepartiStudente,
  studentiDisponibiliPerCoppia,
  validaAssegnazione,
} from "../lib/rotazione/motore.ts";

import { eUnitaVirtuale, unitaTirocinio } from "../lib/rotazione/coppie.ts";

const reparto1 = { id: "r1", nome: "Medicina", anno_minimo_accesso: 1, capienza_massima: 2, attivo: true, colore: "#000" };
const reparto2 = { id: "r2", nome: "Chirurgia", anno_minimo_accesso: 2, capienza_massima: 2, attivo: true, colore: "#000" };
const reparto3 = { id: "r3", nome: "Intensiva", anno_minimo_accesso: 3, capienza_massima: 2, attivo: true, colore: "#000" };

function studente(id, anno) {
  return { id, nome: id, cognome: "Test", matricola: id, anno_accademico: "2026/2027", anno_corso: anno, gruppo: "A", ctrl_status: 0 };
}

function scenario(anni = ["1", "1"]) {
  const studenti = [studente("s1", anni[0]), studente("s2", anni[1])];
  const coppia = { id: "c1", studente_1_id: "s1", studente_2_id: "s2", attiva: true, data_creazione: "2026-01-01", data_fine: null };
  return { studenti, coppia, coppie: [coppia] };
}

test("primo anno accede soltanto ai reparti di livello 1", () => {
  const s = scenario();
  assert.equal(validaAssegnazione(s.coppia, reparto1, s.studenti, s.coppie, [], 0).valida, true);
  assert.equal(validaAssegnazione(s.coppia, reparto2, s.studenti, s.coppie, [], 0).valida, false);
});

test("secondo anno accede ai livelli 1 e 2", () => {
  const s = scenario(["2", "2"]);
  assert.equal(validaAssegnazione(s.coppia, reparto2, s.studenti, s.coppie, [], 0).valida, true);
  assert.equal(validaAssegnazione(s.coppia, reparto3, s.studenti, s.coppie, [], 0).valida, false);
});

test("terzo anno e fuori corso accedono a tutti i livelli", () => {
  const s = scenario(["3", "X"]);
  assert.equal(validaAssegnazione(s.coppia, reparto3, s.studenti, s.coppie, [], 0).valida, true);
});

test("un reparto già frequentato da un componente non è valido", () => {
  const s = scenario(["3", "3"]);
  const storico = [{ id: "a1", periodo_rotazione_id: "p1", reparto_id: "r3", coppia_id: "c1", studente_id: null, tipo_assegnazione: "automatica", forzatura_regole: false }];
  assert.equal(validaAssegnazione(s.coppia, reparto3, s.studenti, s.coppie, storico, 0).valida, false);
});

test("un reparto pregresso senza date esclude solo lo studente interessato", () => {
  const s = scenario(["3", "3"]);
  const pregressi = [{ id: "f1", studente_id: "s1", reparto_id: "r3" }];
  assert.ok(storicoRepartiStudente("s1", s.coppie, [], pregressi).has("r3"));
  assert.equal(storicoRepartiStudente("s2", s.coppie, [], pregressi).has("r3"), false);
  assert.equal(validaAssegnazione(s.coppia, reparto3, s.studenti, s.coppie, [], 0, pregressi).valida, false);
  const proposta = generaRotazione({ coppie: s.coppie, studenti: s.studenti, reparti: [reparto3], storico: [], repartiFrequentati: pregressi });
  assert.equal(proposta[0].reparto_id, null);
});

test("una coppia non entra quando rimane un solo posto", () => {
  const s = scenario();
  const esito = validaAssegnazione(s.coppia, reparto1, s.studenti, s.coppie, [], 1);
  assert.equal(esito.valida, false);
  assert.ok(esito.violazioni.includes("capienza massima superata"));
});

test("una coppia entra quando rimangono almeno due posti", () => {
  const s = scenario();
  assert.equal(validaAssegnazione(s.coppia, { ...reparto1, capienza_massima: 4 }, s.studenti, s.coppie, [], 2).valida, true);
});

test("una coppia orfana partecipa alla rotazione e occupa un solo posto", () => {
  const s = scenario();
  const orfana = { ...s.coppia, studente_2_id: null };
  assert.equal(validaAssegnazione(orfana, reparto1, s.studenti, [orfana], [], 1).valida, true);
  const proposta = generaRotazione({ coppie: [orfana], studenti: s.studenti, reparti: [reparto1], storico: [], occupazioneIniziale: new Map([["r1", 1]]) });
  assert.equal(proposta.length, 1);
  assert.equal(proposta[0].reparto_id, "r1");
  assert.equal(proposta[0].stato, "valida");
});

test("due coppie orfane riempiono esattamente due posti", () => {
  const s = scenario();
  const coppie = [
    { ...s.coppia, id: "o1", studente_2_id: null },
    { ...s.coppia, id: "o2", studente_1_id: "s2", studente_2_id: null },
  ];
  const proposte = generaRotazione({ coppie, studenti: s.studenti, reparti: [reparto1], storico: [] });
  assert.equal(proposte.length, 2);
  assert.ok(proposte.every((p) => p.reparto_id === "r1" && p.stato === "valida"));
});

test("capienza senza limite: occupazione alta ammessa, altre regole preservate", () => {
  const s = scenario();
  const libero = { ...reparto1, capienza_massima: null };
  assert.equal(validaAssegnazione(s.coppia, libero, s.studenti, s.coppie, [], 1000).valida, true);
  assert.equal(validaAssegnazione(s.coppia, { ...libero, attivo: false }, s.studenti, s.coppie, [], 1000).valida, false);
  assert.equal(validaAssegnazione(s.coppia, { ...libero, anno_minimo_accesso: 2 }, s.studenti, s.coppie, [], 1000).valida, false);
  const storico = [{ coppia_id: s.coppia.id, reparto_id: libero.id }];
  assert.equal(validaAssegnazione(s.coppia, libero, s.studenti, s.coppie, storico, 1000).valida, false);
});

test("reparti illimitati: più coppie senza forzature e bilanciamento deterministico", () => {
  const s = scenario();
  const studenti = Array.from({ length: 8 }, (_, i) => studente(`s${i+1}`, "1"));
  const coppie = Array.from({ length: 4 }, (_, i) => ({ ...s.coppia, id: `c${i+1}`, studente_1_id: `s${i*2+1}`, studente_2_id: `s${i*2+2}` }));
  const reparti = [reparto1, { ...reparto2, anno_minimo_accesso: 1 }].map((r) => ({ ...r, capienza_massima: null }));
  const proposte = generaRotazione({ studenti, coppie, reparti, storico: [] });
  assert.equal(proposte.length, 4);
  assert.ok(proposte.every((p) => p.stato === "valida" && !p.avvisi.length));
  assert.equal(proposte.filter((p) => p.reparto_id === "r1").length, 2);
  assert.equal(proposte.filter((p) => p.reparto_id === "r2").length, 2);
  const soloLibero = generaRotazione({ studenti, coppie, reparti: [reparti[0]], storico: [], occupazioneIniziale: new Map([["r1", 100]]) });
  assert.ok(soloLibero.every((p) => p.reparto_id === "r1" && p.stato === "valida"));
  const misti = generaRotazione({ studenti, coppie, reparti: [reparto1, reparti[1]], storico: [] });
  assert.equal(misti.filter((p) => p.reparto_id === "r1").length, 1);
  assert.equal(misti.filter((p) => p.reparto_id === "r2").length, 3);
});

test("il motore segnala una coppia senza reparti disponibili", () => {
  const s = scenario();
  const proposta = generaRotazione({ coppie: s.coppie, studenti: s.studenti, reparti: [reparto3], storico: [] });
  assert.equal(proposta[0].stato, "non_risolta");
  assert.equal(proposta[0].reparto_id, null);
});

test("l'anno accademico cambia il primo novembre in Europe/Rome", () => {
  assert.equal(calcolaAnnoAccademicoCorrente(new Date("2026-10-31T10:00:00Z")), "2025/2026");
  assert.equal(calcolaAnnoAccademicoCorrente(new Date("2026-11-01T10:00:00Z")), "2026/2027");
  assert.equal(calcolaAnnoAccademicoCorrente(new Date("2026-10-31T22:59:59Z")), "2025/2026");
  assert.equal(calcolaAnnoAccademicoCorrente(new Date("2026-10-31T23:00:00Z")), "2026/2027");
  for (const d of ["2026-12-31", "2027-01-01", "2027-10-31"]) assert.equal(calcolaAnnoAccademicoCorrente(new Date(`${d}T10:00:00Z`)), "2026/2027");
  assert.equal(calcolaAnnoAccademicoCorrente(new Date("2027-11-01T10:00:00Z")), "2027/2028");
});

test("lo storico segue lo studente e non soltanto la coppia attuale", () => {
  const s = scenario();
  const precedente = { ...s.coppia, id: "c0", attiva: false, studente_2_id: "s0" };
  const storico = [{ id: "a0", coppia_id: "c0", reparto_id: "r1" }];
  assert.ok(storicoRepartiStudente("s1", [precedente, s.coppia], storico).has("r1"));
  const proposte = generaRotazione({ coppie: [precedente, s.coppia], coppieSelezionate: ["c1"], studenti: s.studenti, reparti: [reparto1], storico });
  assert.equal(proposte[0].reparto_id, null);
});
test("il motore esclude studenti chiusi e tiene conto dell'occupazione iniziale", () => {
  const s = scenario();
  assert.equal(generaRotazione({ ...s, reparti: [reparto1], storico: [], occupazioneIniziale: new Map([["r1", 1]]) })[0].reparto_id, null);
  s.studenti[0].ctrl_status = 1;
  assert.equal(generaRotazione({ ...s, reparti: [reparto1], storico: [] }).length, 0);
});
test("studenti senza coppia: unità individuali assegnate e rivalidate come singoli", () => {
  const s = scenario();
  const studenti = [...s.studenti, studente("s3", "1"), { ...studente("s4", "1"), ctrl_status: 1 }];
  const coppie = unitaTirocinio(s.coppie, studenti);
  assert.deepEqual(coppie.map((c) => c.id), ["c1", "singolo:s3"]);
  assert.deepEqual(coppie.map((c) => eUnitaVirtuale(c.id)), [false, true]);
  assert.deepEqual(unitaTirocinio([{ ...s.coppia, attiva: false }], studenti).map((c) => c.id), ["c1", "singolo:s1", "singolo:s2", "singolo:s3"]);

  const reparto = { ...reparto1, capienza_massima: 3 };
  const proposte = generaRotazione({ coppie, studenti, reparti: [reparto], storico: [] });
  assert.equal(proposte.find((p) => p.coppia_id === "singolo:s3").reparto_id, "r1");
  const dati = { studenti, coppie, reparti: [reparto], periodi: [], assegnazioni: [], reparti_frequentati: [] };
  const periodo = { id: "p1", data_inizio: "2026-11-01", data_fine: "2026-11-30" };
  assert.ok(rivalidaProposte(dati, periodo, proposte).every((p) => p.stato === "valida"));
  assert.ok(rivalidaProposte({ ...dati, reparti: [reparto1] }, periodo, proposte).every((p) => p.avvisi.includes("capienza massima superata")));
});
test("creazione coppie: disponibili solo studenti attivi senza coppia, mai chiusi anche se presenti nell'anagrafica", () => {
  const studenti = ["s1", "s2", "s3", "s4", "s5"].map((id) => studente(id, "2"));
  studenti[1].ctrl_status = 1;
  studenti[4].ctrl_status = 1;
  const coppie = [
    { id: "attiva", studente_1_id: "s1", studente_2_id: "s2", attiva: true },
    { id: "storica", studente_1_id: "s3", studente_2_id: "s5", attiva: false },
    { id: "orfana", studente_1_id: "s4", studente_2_id: null, attiva: true },
  ];
  const disponibili = studentiDisponibiliPerCoppia(studenti, coppie);
  assert.deepEqual(disponibili.map((s) => s.id), ["s3"]);
  assert.ok(disponibili.every((s) => s.ctrl_status === 0));
  assert.deepEqual(studentiDisponibiliPerCoppia(studenti, []).map((s) => s.id), ["s1", "s3", "s4"]);
});
test("periodi sovrapposti: usare massima presenza, non somma di periodi disgiunti", () => {
  const dati = { ...scenario(), reparti: [reparto1], periodi: [
    { id: "p0", data_inizio: "2025-01-01", data_fine: "2025-01-31" },
    { id: "p1", data_inizio: "2025-02-01", data_fine: "2025-02-28" },
    { id: "p2", data_inizio: "2025-03-01", data_fine: "2025-03-31" },
  ], assegnazioni: ["p0", "p1", "p2"].map((p) => ({ periodo_rotazione_id: p, reparto_id: "r1", coppia_id: "c1" })) };
  const contesto = contestoPeriodo(dati, { id: "p3", data_inizio: "2025-02-01", data_fine: "2025-03-31" });
  assert.equal(contesto.occupazione.get("r1"), 2);
  assert.equal(contesto.storico.length, 1);
});
test("modifiche manuali rivalidano anche la capienza delle altre proposte", () => {
  const s = scenario();
  const c2 = { ...s.coppia, id: "c2", studente_1_id: "s3", studente_2_id: "s4" };
  const periodo = { id: "p1", data_inizio: "2026-11-01", data_fine: "2026-11-30" };
  const dati = { studenti: [...s.studenti, studente("s3", "1"), studente("s4", "1")], coppie: [...s.coppie, c2], reparti: [reparto1], periodi: [periodo], assegnazioni: [] };
  const risultato = rivalidaProposte(dati, periodo, ["c1", "c2"].map((id) => ({ coppia_id: id, reparto_id: "r1", stato: "valida", avvisi: [] })));
  assert.ok(risultato.every((p) => p.avvisi.includes("capienza massima superata")));
});

test("immatricolazione 2025/2026: passaggio automatico 1 → 2 → 3 → X a novembre", () => {
  for (const [data, corso] of [["2025-11-01","1"],["2026-10-31","1"],["2026-11-01","2"],["2027-11-01","3"],["2028-11-01","X"],["2030-11-01","X"]]) {
    assert.equal(calcolaAnnoCorsoDaImmatricolazione("2025/2026", new Date(`${data}T10:00:00Z`)), corso);
  }
  assert.equal(calcolaAnnoCorsoDaImmatricolazione("2025/2026", new Date("2026-10-31T22:59:59Z")), "1");
  assert.equal(calcolaAnnoCorsoDaImmatricolazione("2025/2026", new Date("2026-10-31T23:00:00Z")), "2");
  assert.throws(() => calcolaAnnoCorsoDaImmatricolazione("2025/2027"), /consecutivi/);
  assert.throws(() => calcolaAnnoCorsoDaImmatricolazione("2025"), /non valido/);
  assert.throws(() => calcolaAnnoCorsoDaImmatricolazione("2099/2100"), /futuro/);
});
test("il calcolo ignora lo snapshot vecchio e conserva immatricolazione, canale e chiusura", () => {
  const originale = { ...studente("s1","1"), anno_accademico: "2025/2026", gruppo: "B", ctrl_status: 1 };
  const [aggiornato] = aggiornaCorsiStudenti([originale], new Date("2026-11-01T10:00:00Z"));
  assert.equal(aggiornato.anno_corso, "2"); assert.equal(originale.anno_corso, "1");
  assert.equal(aggiornato.anno_accademico, "2025/2026"); assert.equal(aggiornato.gruppo, "B"); assert.equal(aggiornato.ctrl_status, 1);
});
test("le rotazioni usano il corso alla data di inizio ed escludono periodi prima dell'immatricolazione", () => {
  const s = scenario(); s.studenti = s.studenti.map((a) => ({...a, anno_accademico:"2025/2026"}));
  const dati = { ...s, reparti: [reparto2], periodi: [], assegnazioni: [] };
  const periodo = {id:"p1", data_inizio:"2026-11-01",data_fine:"2026-11-30"};
  const contesto = contestoPeriodo(dati, periodo);
  const proposte = generaRotazione({ coppie:s.coppie, studenti:contesto.studenti, reparti:dati.reparti, storico:[] });
  assert.equal(proposte[0].reparto_id,"r2");
  assert.equal(rivalidaProposte(dati, periodo, proposte)[0].avvisi.length,0);
  assert.equal(contestoPeriodo(dati,{...periodo,data_inizio:"2024-11-01",data_fine:"2024-11-30"}).studenti.length,0);
});

function studenteCanale(id, gruppo) {
  return { id, nome: id, cognome: "Test", matricola: id, anno_accademico: "2025/2026", anno_corso: "2", gruppo, ctrl_status: 0 };
}

function scenarioCanali(numeroA, numeroB) {
  const studenti = [
    ...Array.from({ length: numeroA }, (_, i) => studenteCanale(`a${i}`, "A")),
    ...Array.from({ length: numeroB }, (_, i) => studenteCanale(`b${i}`, "B")),
  ];
  const coppie = studenti.map((s) => ({ id: `c-${s.id}`, studente_1_id: s.id, studente_2_id: null, attiva: true, data_creazione: "2026-01-01", data_fine: null }));
  return { studenti, coppie };
}

const repartoDieci = { id: "x", nome: "Reparto X", anno_minimo_accesso: 1, capienza_massima: 10, attivo: true, colore: "#000" };
const repartoAltro = { id: "y", nome: "Reparto Y", anno_minimo_accesso: 1, capienza_massima: 10, attivo: true, colore: "#000" };

test("posti divisi: un reparto da 10 accoglie 5 studenti del canale A e 5 del canale B", () => {
  const { studenti, coppie } = scenarioCanali(8, 8);
  const proposte = generaRotazione({ coppie, studenti, reparti: [repartoDieci], storico: [], dividiCanali: true });
  const assegnati = proposte.filter((p) => p.reparto_id === "x").map((p) => p.coppia_id);
  assert.equal(assegnati.filter((id) => id.startsWith("c-a")).length, 5);
  assert.equal(assegnati.filter((id) => id.startsWith("c-b")).length, 5);
});

test("senza divisione un canale può occupare tutti i posti", () => {
  const { studenti, coppie } = scenarioCanali(12, 0);
  const proposte = generaRotazione({ coppie, studenti, reparti: [repartoDieci], storico: [] });
  assert.equal(proposte.filter((p) => p.reparto_id === "x").length, 10);
});

test("posti divisi: gli studenti in eccesso di un canale vanno in un altro reparto", () => {
  const { studenti, coppie } = scenarioCanali(8, 2);
  const proposte = generaRotazione({ coppie, studenti, reparti: [repartoDieci, repartoAltro], storico: [], dividiCanali: true });
  for (const reparto of ["x", "y"]) {
    const ids = proposte.filter((p) => p.reparto_id === reparto).map((p) => p.coppia_id);
    assert.ok(ids.filter((id) => id.startsWith("c-a")).length <= 5);
  }
  assert.equal(proposte.filter((p) => p.reparto_id).length, 10);
});

test("posti divisi con capienza dispari: al massimo 4 per canale su 7", () => {
  const reparto = { ...repartoDieci, capienza_massima: 7 };
  const { studenti, coppie } = scenarioCanali(6, 6);
  const proposte = generaRotazione({ coppie, studenti, reparti: [reparto], storico: [], dividiCanali: true });
  const ids = proposte.filter((p) => p.reparto_id === "x").map((p) => p.coppia_id);
  assert.equal(ids.length, 7);
  assert.ok(ids.filter((id) => id.startsWith("c-a")).length <= 4);
  assert.ok(ids.filter((id) => id.startsWith("c-b")).length <= 4);
});

test("posti divisi: validaAssegnazione segnala la quota del canale esaurita", () => {
  const { studenti, coppie } = scenarioCanali(1, 0);
  const esito = validaAssegnazione(coppie[0], repartoDieci, studenti, coppie, [], 5, [], { A: 5, B: 0 });
  assert.equal(esito.valida, false);
  assert.ok(esito.violazioni.some((v) => v.includes("canale A")));
  assert.equal(validaAssegnazione(coppie[0], repartoDieci, studenti, coppie, [], 5, [], { A: 4, B: 1 }).valida, true);
});

test("posti divisi: rivalidaProposte e contestoPeriodo contano i canali", () => {
  const { studenti, coppie } = scenarioCanali(6, 0);
  const periodo = { id: "p1", nome: "Diviso", data_inizio: "2026-12-01", data_fine: "2026-12-31", stato: "bozza", dividi_canali: true };
  const dati = { studenti, coppie, reparti: [repartoDieci], periodi: [periodo], assegnazioni: [], reparti_frequentati: [] };
  const proposte = coppie.map((c) => ({ coppia_id: c.id, reparto_id: "x", stato: "valida", avvisi: [] }));
  const esiti = rivalidaProposte(dati, periodo, proposte);
  assert.ok(esiti.every((p) => p.avvisi.some((a) => a.includes("canale A"))));
  const senzaDivisione = rivalidaProposte(dati, { ...periodo, dividi_canali: false }, proposte);
  assert.ok(senzaDivisione.every((p) => p.stato === "valida"));
});

test("posti divisi: i periodi sovrapposti occupano la quota del rispettivo canale", () => {
  const { studenti, coppie } = scenarioCanali(7, 0);
  const vecchio = { id: "p0", nome: "Precedente", data_inizio: "2026-11-15", data_fine: "2026-12-10", stato: "attiva" };
  const periodo = { id: "p1", nome: "Diviso", data_inizio: "2026-12-01", data_fine: "2026-12-31", stato: "bozza", dividi_canali: true };
  const assegnazioni = ["a0", "a1", "a2"].map((id) => ({ id: `as-${id}`, periodo_rotazione_id: "p0", reparto_id: "x", coppia_id: null, studente_id: id, tipo_assegnazione: "automatica", forzatura_regole: false }));
  const dati = { studenti, coppie, reparti: [repartoDieci], periodi: [periodo, vecchio], assegnazioni, reparti_frequentati: [] };
  const contesto = contestoPeriodo(dati, periodo);
  assert.deepEqual(contesto.occupazioneCanali.get("x"), { A: 3, B: 0 });
  const proposte = generaRotazione({ coppie, studenti: contesto.studenti, reparti: dati.reparti, storico: contesto.storico, occupazioneIniziale: contesto.occupazione, dividiCanali: contesto.dividiCanali, occupazioneCanaliIniziale: contesto.occupazioneCanali, coppieSelezionate: ["c-a3", "c-a4", "c-a5", "c-a6"] });
  assert.equal(proposte.filter((p) => p.reparto_id === "x").length, 2);
});
