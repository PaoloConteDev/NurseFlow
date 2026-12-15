import assert from "node:assert/strict";
import test from "node:test";
import { filtraCoppie, ordinaCoppiePerAnnoECanale, unitaTirocinio } from "../lib/rotazione/coppie.ts";

const studenti = [
  { id: "s1", nome: "Luca", cognome: "Rossi", ctrl_status: 0 },
  { id: "s2", nome: "Maria Anna", cognome: "Bianchi", ctrl_status: 0 },
  { id: "s3", nome: "Niccolò", cognome: "D'Ambrosio", ctrl_status: 1 },
  { id: "s4", nome: "Sara", cognome: "Verdi", ctrl_status: 0 },
];
const coppie = [
  { id: "c1", studente_1_id: "s1", studente_2_id: "s2", attiva: true },
  { id: "c2", studente_1_id: "s3", studente_2_id: "s4", attiva: false },
  { id: "c3", studente_1_id: "s1", studente_2_id: "s4", attiva: false },
  { id: "c4", studente_1_id: "s4", studente_2_id: null, attiva: true },
];
const ids = (ricerca, storico = false) => filtraCoppie(coppie, studenti, ricerca, storico).map((c) => c.id);

test("coppie: ricerca vuota mostra tutte le attive, storico soltanto su richiesta", () => {
  assert.deepEqual(ids(""), ["c1", "c4"]);
  assert.deepEqual(ids("   "), ["c1", "c4"]);
  assert.deepEqual(ids("", true), ["c1", "c2", "c3", "c4"]);
});

test("coppie: gli studenti singoli attivi si possono nascondere, lo storico resta", () => {
  const senza = (ricerca, storico = false) => filtraCoppie(coppie, studenti, ricerca, storico, { mostra: "coppie" }).map((c) => c.id);
  assert.deepEqual(senza(""), ["c1"]);
  assert.deepEqual(senza("sara"), []);
  assert.deepEqual(senza("", true), ["c1", "c2", "c3"]);
  assert.deepEqual(filtraCoppie([{ id: "c5", studente_1_id: "s1", studente_2_id: null, attiva: false }], studenti, "", true, { mostra: "coppie" }).length, 1);
  assert.deepEqual(filtraCoppie([{ id: "g1", studente_1_id: "s1", studente_2_id: null, studenti_aggiuntivi_ids: ["s2"], attiva: true }], studenti, "", false, { mostra: "coppie" }).length, 1);
});

test("coppie: filtri per anno e canale su coppie e studenti senza coppia", () => {
  const anagrafica = [["a", "1", "A"], ["b", "2", "B"], ["c", "1", "B"], ["d", "X", null]].map(([id, anno_corso, gruppo]) => ({ id, nome: id, cognome: "Test", anno_corso, gruppo, ctrl_status: 0 }));
  const unita = unitaTirocinio([{ id: "ab", studente_1_id: "a", studente_2_id: "b", attiva: true }], anagrafica);
  const con = (filtri) => filtraCoppie(unita, anagrafica, "", false, filtri).map((c) => c.id);
  assert.deepEqual(con({}), ["ab", "singolo:c", "singolo:d"]);
  assert.deepEqual(con({ corso: "1" }), ["ab", "singolo:c"]);
  assert.deepEqual(con({ corso: "2" }), ["ab"]);
  assert.deepEqual(con({ corso: "X" }), ["singolo:d"]);
  assert.deepEqual(con({ canale: "A" }), ["ab"]);
  // Anno e canale insieme devono appartenere allo stesso studente.
  assert.deepEqual(con({ corso: "1", canale: "B" }), ["singolo:c"]);
  assert.deepEqual(con({ corso: "1", mostra: "coppie" }), ["ab"]);
  assert.deepEqual(con({ mostra: "singoli" }), ["singolo:c", "singolo:d"]);
  assert.deepEqual(con({ mostra: "singoli", corso: "1", canale: "B" }), ["singolo:c"]);
  assert.deepEqual(filtraCoppie(unita, anagrafica, "d", false, { mostra: "singoli" }).map((c) => c.id), ["singolo:d"]);
  // Le vecchie coppie orfane terminate non sono studenti da sistemare.
  assert.deepEqual(filtraCoppie([{ id: "x", studente_1_id: "a", studente_2_id: null, attiva: false }], anagrafica, "", true, { mostra: "singoli" }), []);
});

test("coppie: nome/cognome di qualunque componente, frammenti e maiuscole", () => {
  for (const ricerca of ["luca", "ROSSI", "maria", "bian", "Maria Bianchi", " BIANCHI   MARIA ANNA ", "luca maria"]) {
    assert.deepEqual(ids(ricerca), ["c1"]);
  }
  assert.deepEqual(ids("inesistente"), []);
  assert.deepEqual(ids("Maria Verdi", true), []);
});

test("coppie: nomi accentati, apostrofi e studenti chiusi nello storico", () => {
  assert.deepEqual(ids("niccolo"), []);
  assert.deepEqual(ids("NICCOLO", true), ["c2"]);
  assert.deepEqual(ids("d’ambrosio niccolò", true), ["c2"]);
  assert.deepEqual(ids("Sara", true), ["c2", "c3", "c4"]);
});

test("coppie: ricerca e ordinamento gestiscono una coppia orfana", () => {
  assert.deepEqual(ids("Sara"), ["c4"]);
  assert.deepEqual(ordinaCoppiePerAnnoECanale([coppie[0], coppie[3]], studenti).map((c) => c.id), ["c1", "c4"]);
});

test("coppie: filtro non modifica i dati e gestisce un componente non disponibile", () => {
  const prima = structuredClone({ studenti, coppie });
  filtraCoppie(coppie, studenti, "Sara", true);
  assert.deepEqual({ studenti, coppie }, prima);
  assert.equal(filtraCoppie([{ id: "c4", studente_1_id: "mancante", studente_2_id: "s2", attiva: true }], studenti, "maria").length, 1);
});

test("coppie: ordinamento per anno, canale e nominativo senza modificare i dati", () => {
  const anagrafica = [
    { id: "a1", nome: "Zoe", cognome: "Verdi", anno_corso: "2", gruppo: "B" },
    { id: "a2", nome: "Anna", cognome: "Verdi", anno_corso: "2", gruppo: "B" },
    { id: "b1", nome: "Luca", cognome: "Bianchi", anno_corso: "1", gruppo: "B" },
    { id: "b2", nome: "Sara", cognome: "Bianchi", anno_corso: "1", gruppo: "B" },
    { id: "c1", nome: "Mario", cognome: "Rossi", anno_corso: "1", gruppo: "A" },
    { id: "c2", nome: "Marta", cognome: "Rossi", anno_corso: "1", gruppo: "A" },
    { id: "d1", nome: "Paolo", cognome: "Neri", anno_corso: "X", gruppo: null },
    { id: "d2", nome: "Pia", cognome: "Neri", anno_corso: "X", gruppo: null },
  ];
  const nonOrdinate = [
    { id: "anno2b", studente_1_id: "a1", studente_2_id: "a2" },
    { id: "fuori", studente_1_id: "d1", studente_2_id: "d2" },
    { id: "anno1b", studente_1_id: "b1", studente_2_id: "b2" },
    { id: "anno1a", studente_1_id: "c1", studente_2_id: "c2" },
  ];
  const prima = structuredClone(nonOrdinate);
  assert.deepEqual(ordinaCoppiePerAnnoECanale(nonOrdinate, anagrafica).map((c) => c.id), ["anno1a", "anno1b", "anno2b", "fuori"]);
  assert.deepEqual(nonOrdinate, prima);
});
