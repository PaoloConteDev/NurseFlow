// Dati fittizi SOLO locali per verificare il medesimo PDF usato dal browser.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { creaReportPlanning } from "../lib/rotazione/planning-report.ts";
import { definizionePdfPlanning } from "../lib/pdf/planning-document.ts";

const require = createRequire(import.meta.url);
const pdfMake = require("pdfmake/build/pdfmake");
pdfMake.addVirtualFileSystem(require("pdfmake/build/vfs_fonts"));
const studenti = Array.from({ length: 300 }, (_, i) => ({
  id: `s${i}`, nome: i % 5 === 0 ? "Maria Giulia" : "Andrea", cognome: i % 7 === 0 ? "D'Angiò De Santis" : `Studente ${String(i+1).padStart(3,"0")}`,
  matricola: `2026-${String(i+1).padStart(4,"0")}`, anno_accademico: "2025/2026", anno_corso: "2", gruppo: i % 2 ? "B" : "A", ctrl_status: 0,
}));
const coppie = Array.from({ length: 150 }, (_, i) => ({ id: `c${i}`, studente_1_id: `s${i*2}`, studente_2_id: `s${i*2+1}`, attiva: true }));
const reparti = ["Medicina interna", "Chirurgia generale", "Terapia intensiva e rianimazione", "Riabilitazione neurologica e medicina fisica"].map((nome, i) => ({ id: `r${i}`, nome, attivo: true, capienza_massima: null }));
const periodi = [
  { id: "p1", nome: "Rotazione autunnale", data_inizio: "2026-09-01", data_fine: "2026-11-30", stato: "generata" },
  { id: "p2", nome: "Rotazione estiva", data_inizio: "2027-06-01", data_fine: "2027-08-31", stato: "generata" },
];
const assegnazioni = periodi.flatMap((p, n) => coppie.map((c, i) => ({ id: `${p.id}-${c.id}`, periodo_rotazione_id: p.id, reparto_id: `r${(i+n)%4}`, coppia_id: c.id, studente_id: null })));
const dati = { studenti, coppie, reparti, periodi, assegnazioni };
const filtri = { reparto: "r0", studente: "", anno: "2", canale: "A", periodo: "oggi" };
const cartella = new URL("../tmp/pdfs/", import.meta.url);
await mkdir(cartella, { recursive: true });
for (const modalita of ["vista", "annuale"]) {
  const report = creaReportPlanning(dati, filtri, modalita, "2026/2027", new Date("2026-10-01T10:00:00Z"));
  const bytes = await pdfMake.createPdf(definizionePdfPlanning(report)).getBuffer();
  await writeFile(new URL(`planning-${modalita}-test.pdf`, cartella), bytes);
  console.log(`${modalita}: ${report.studenti} studenti, ${report.righe.length} righe, ${bytes.length} byte`);
}
