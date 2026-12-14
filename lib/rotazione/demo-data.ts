import type {
  Assegnazione,
  CoppiaStudenti,
  PeriodoRotazione,
  Reparto,
  Studente,
} from "./types";

export const studentiDemo: Studente[] = [
  ["s1", "Giulia", "Bianchi", "INF-2601", "1", "A"],
  ["s2", "Marco", "Rossi", "INF-2602", "1", "A"],
  ["s3", "Elena", "Romano", "INF-2603", "1", "B"],
  ["s4", "Davide", "Ferrari", "INF-2604", "1", "B"],
  ["s5", "Sofia", "Conti", "INF-2508", "2", "A"],
  ["s6", "Luca", "Moretti", "INF-2509", "2", "A"],
  ["s7", "Martina", "Esposito", "INF-2510", "2", "B"],
  ["s8", "Andrea", "Ricci", "INF-2511", "2", "B"],
  ["s9", "Chiara", "Marino", "INF-2414", "3", "A"],
  ["s10", "Matteo", "Greco", "INF-2415", "3", "A"],
  ["s11", "Alice", "Gallo", "INF-2318", "X", null],
  ["s12", "Pietro", "Costa", "INF-2319", "X", null],
].map(([id, nome, cognome, matricola, anno_corso, gruppo]) => ({
  id: String(id),
  nome: String(nome),
  cognome: String(cognome),
  matricola: String(matricola),
  anno_accademico: "2026/2027",
  anno_corso: anno_corso as Studente["anno_corso"],
  gruppo: gruppo as Studente["gruppo"],
  ctrl_status: 0,
}));

export const coppieDemo: CoppiaStudenti[] = Array.from({ length: 6 }, (_, indice) => ({
  id: `c${indice + 1}`,
  studente_1_id: `s${indice * 2 + 1}`,
  studente_2_id: `s${indice * 2 + 2}`,
  attiva: true,
  data_creazione: "2026-09-10",
  data_fine: null,
}));

export const repartiDemo: Reparto[] = [
  { id: "r1", nome: "Medicina generale", anno_minimo_accesso: 1, capienza_massima: 6, attivo: true, colore: "#277da1" },
  { id: "r2", nome: "Geriatria", anno_minimo_accesso: 1, capienza_massima: 4, attivo: true, colore: "#43aa8b" },
  { id: "r3", nome: "Ortopedia", anno_minimo_accesso: 1, capienza_massima: 4, attivo: true, colore: "#577590" },
  { id: "r4", nome: "Chirurgia", anno_minimo_accesso: 2, capienza_massima: 4, attivo: true, colore: "#f8961e" },
  { id: "r5", nome: "Cardiologia", anno_minimo_accesso: 2, capienza_massima: 4, attivo: true, colore: "#f3722c" },
  { id: "r6", nome: "Terapia intensiva", anno_minimo_accesso: 3, capienza_massima: 2, attivo: true, colore: "#b14aed" },
];

export const periodiDemo: PeriodoRotazione[] = [
  { id: "p1", nome: "Gennaio – Marzo 2026", data_inizio: "2026-01-01", data_fine: "2026-03-31", stato: "completata" },
  { id: "p2", nome: "Aprile – Giugno 2026", data_inizio: "2026-04-01", data_fine: "2026-06-30", stato: "completata" },
  { id: "p3", nome: "Ottobre – Dicembre 2026", data_inizio: "2026-10-01", data_fine: "2026-12-20", stato: "bozza" },
];

export const storicoDemo: Assegnazione[] = [
  ["a1", "p1", "r1", "c1"], ["a2", "p1", "r2", "c2"],
  ["a3", "p1", "r3", "c3"], ["a4", "p1", "r4", "c4"],
  ["a5", "p1", "r5", "c5"], ["a6", "p1", "r6", "c6"],
  ["a7", "p2", "r2", "c1"], ["a8", "p2", "r3", "c2"],
  ["a9", "p2", "r1", "c3"], ["a10", "p2", "r5", "c4"],
  ["a11", "p2", "r4", "c5"], ["a12", "p2", "r1", "c6"],
].map(([id, periodo_rotazione_id, reparto_id, coppia_id]) => ({
  id,
  periodo_rotazione_id,
  reparto_id,
  coppia_id,
  studente_id: null,
  tipo_assegnazione: "automatica",
  forzatura_regole: false,
}));
