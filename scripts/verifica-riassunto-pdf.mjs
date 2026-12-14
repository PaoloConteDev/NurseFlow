// Dati fittizi locali: usa la stessa definizione PDF dell'interfaccia.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { creaRiassuntoStudenti } from "../lib/rotazione/riassunto-studenti.ts";
import { definizionePdfRiassuntoStudenti } from "../lib/pdf/riassunto-studenti-document.ts";

const require = createRequire(import.meta.url);
const pdfMake = require("pdfmake/build/pdfmake");
pdfMake.addVirtualFileSystem(require("pdfmake/build/vfs_fonts"));
const studenti = Array.from({ length: 96 }, (_, i) => ({
  id: `s${i}`, cognome: i % 8 === 0 ? "D’Angiò De Santis" : `Studente ${String(i + 1).padStart(3, "0")}`,
  nome: i % 3 ? "Andrea" : "Maria Giulia Francesca", matricola: i % 4 ? `2026-0000${i}` : null,
  anno_accademico: i < 48 ? "2024/2025" : "2025/2026", anno_corso: i < 48 ? "3" : "2",
  gruppo: i === 95 ? null : i % 2 ? "B" : "A", ctrl_status: i === 94 ? 1 : 0,
}));
const reparti = ["Medicina interna", "Neurologia / Stroke Unit", "Chirurgia generale e d’urgenza", "Cardiochirurgia", "Riabilitazione e Recupero Funzionale", "Unità Fegato (Solofra)", "Otorinolaringoiatria", "Terapia intensiva e rianimazione"]
  .map((nome, i) => ({ id: `r${i}`, nome, attivo: true, anno_minimo_accesso: 1, capienza_massima: null }));
const dati = { studenti, reparti, coppie: [], periodi: [], assegnazioni: [],
  reparti_frequentati: studenti.flatMap((s, i) => i % 13 === 0 ? [] : reparti.map((r) => ({ id: `${s.id}-${r.id}`, studente_id: s.id, reparto_id: r.id }))),
};
const report = creaRiassuntoStudenti(dati, ["2024/2025", "2025/2026"], true, new Date("2026-11-09T12:00:00Z"));
const cartella = new URL("../tmp/pdfs/", import.meta.url);
await mkdir(cartella, { recursive: true });
const bytes = await pdfMake.createPdf(definizionePdfRiassuntoStudenti(report)).getBuffer();
await writeFile(new URL("riassunto-studenti-test.pdf", cartella), bytes);
console.log(`${report.studenti} studenti, ${report.reparti} reparti: ${bytes.length} byte.`);
