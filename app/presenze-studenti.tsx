"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BadgeCanale, Intestazione, Pannello, pulsanteSecondario } from "./interfaccia";
import EsportaPlanning from "./esporta-planning";
import { elencaPresenze, filtraPresenze, type FiltriPresenze } from "@/lib/rotazione/presenze";
import type { DatiGestionale, Studente } from "@/lib/rotazione/types";

const iniziali: FiltriPresenze = { reparto: "tutti", studente: "", anno: "tutti", canale: "tutti", periodo: "oggi" };
const data = (valore: string) => valore.split("-").reverse().join("/");

function Filtro({ titolo, valore, cambia, children }: { titolo: string; valore: string; cambia: (v: string) => void; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium">{titolo}<select aria-label={titolo} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm" value={valore} onChange={(e) => cambia(e.target.value)}>{children}</select></label>;
}

export default function PresenzeStudenti({ dati, oggi, apriStudente, apriRotazioni }: { dati: DatiGestionale; oggi: string; apriStudente: (s: Studente) => void; apriRotazioni: () => void }) {
  const [filtri, setFiltri] = useState<FiltriPresenze>(iniziali);
  const cambia = (campo: keyof FiltriPresenze, valore: string) => setFiltri((precedenti) => ({ ...precedenti, [campo]: valore }));
  const presenze = elencaPresenze(dati, oggi);
  const righe = filtraPresenze(presenze, filtri);
  const studentiUnici = new Set(righe.map((r) => r.studente.id)).size;
  return <section aria-label="Studenti nei reparti">
    <Intestazione titolo="Planning" sottotitolo={`Assegnazioni confermate, con vista iniziale sui periodi in corso oggi (${data(oggi)}).`}><Button variant="outline" className={pulsanteSecondario} onClick={() => setFiltri(iniziali)}>Ripristina filtri</Button><EsportaPlanning dati={dati} filtri={filtri} /></Intestazione>
    <Pannello>
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <Filtro titolo="Reparto" valore={filtri.reparto} cambia={(v) => cambia("reparto", v)}><option value="tutti">Tutti i reparti</option>{dati.reparti.map((r) => <option key={r.id} value={r.id}>{r.nome}{!r.attivo ? " · non attivo" : ""}</option>)}</Filtro>
      <label className="grid gap-2 text-sm font-medium">Studente<Input aria-label="Studente" placeholder="Nome, cognome o matricola" value={filtri.studente} onChange={(e) => cambia("studente", e.target.value)} /></label>
      <Filtro titolo="Anno di corso" valore={filtri.anno} cambia={(v) => cambia("anno", v)}><option value="tutti">Tutti gli anni</option>{["1", "2", "3", "X"].map((a) => <option key={a} value={a}>{a === "X" ? "Fuori corso" : `${a}° anno`}</option>)}</Filtro>
      <Filtro titolo="Canale" valore={filtri.canale} cambia={(v) => cambia("canale", v)}><option value="tutti">Tutti i canali</option><option value="A">Canale A</option><option value="B">Canale B</option><option value="nessuno">Senza canale</option></Filtro>
      <Filtro titolo="Periodo" valore={filtri.periodo} cambia={(v) => cambia("periodo", v)}><option value="oggi">In corso oggi</option><option value="tutti">Tutti i periodi</option>{dati.periodi.filter((p) => p.stato !== "bozza").map((p) => <option key={p.id} value={p.id}>{p.nome} · {data(p.data_inizio)}–{data(p.data_fine)}</option>)}</Filtro>
    </div>
    <p className="mb-3 text-xs text-muted-foreground" role="status">{studentiUnici} studenti · {righe.length} assegnazioni nei filtri</p>
    <div className="overflow-x-auto"><table className="tabella"><thead><tr>{["Studente", "Reparto", "Corso", "Canale", "Periodo di rotazione", "Situazione"].map((titolo) => <th key={titolo} scope="col">{titolo}</th>)}</tr></thead><tbody>{righe.map((r) => <tr key={r.id}>
      <td><button className="whitespace-nowrap text-left font-medium text-cyan-800 hover:underline" onClick={() => apriStudente(r.studente)}>{r.studente.cognome} {r.studente.nome}</button><p className="text-xs text-muted-foreground">Matricola: {r.studente.matricola || "—"}{r.studente.ctrl_status === 1 ? " · anagrafica chiusa" : ""}</p></td>
      <td className="font-medium">{r.reparto.nome}</td>
      <td className="whitespace-nowrap">{r.studente.anno_corso === "X" ? "Fuori corso" : `${r.studente.anno_corso}° anno`}</td>
      <td><BadgeCanale canale={r.studente.gruppo} /></td>
      <td>{r.periodo.nome}<p className="whitespace-nowrap text-xs text-muted-foreground">{data(r.periodo.data_inizio)}–{data(r.periodo.data_fine)}</p></td>
      <td><span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${r.stato === "in_corso" ? "bg-emerald-50 text-emerald-800" : r.stato === "programmata" ? "bg-cyan-50 text-cyan-800" : "bg-slate-100 text-slate-600"}`}>{r.stato === "in_corso" ? "In corso" : r.stato === "programmata" ? "Programmata" : "Conclusa"}</span></td>
    </tr>)}</tbody></table></div>
    {!righe.length && <div className="py-10 text-center text-sm text-muted-foreground"><p>{!presenze.length ? "Nessuna assegnazione confermata. Qui compariranno gli studenti dopo la conferma di una turnazione." : filtri.periodo === "oggi" ? "Nessuna assegnazione in corso oggi corrisponde ai filtri. Puoi scegliere un altro periodo." : "Nessuna assegnazione corrisponde ai filtri selezionati."}</p>{!presenze.length && <Button className="mt-4" variant="outline" onClick={apriRotazioni}>Vai alle turnazioni</Button>}</div>}
    <p className="mt-4 text-xs text-muted-foreground">Anno di corso e canale sono quelli dell’anagrafica attuale, anche nello storico. Le coppie sono mostrate come due studenti distinti. Questa vista indica il reparto assegnato, non registra le presenze giornaliere.</p>
    </Pannello>
  </section>;
}
