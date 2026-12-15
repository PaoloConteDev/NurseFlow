"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BookOpen, CalendarDays, Plus, RefreshCw } from "lucide-react";
import { Intestazione, pulsante, pulsanteSecondario } from "./interfaccia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { descriviErrore } from "@/lib/dati-gestionale";
import { recuperaDidattica, salvaDidattica } from "@/lib/dati-didattica";
import { recuperaFestivita } from "@/lib/dati-festivita";
import { festivitaDelGiorno, nomeFestivita, validaDataNonFestiva, type Festivita } from "@/lib/festivita";
import { eWeekend, filtraLezioni, limitiAnnoAccademico, validaDataLezione, type DatiDidattica, type Canale } from "@/lib/didattica";
import { calcolaAnnoAccademicoCorrente, dataOggiRoma } from "@/lib/rotazione/motore";

type Tipo = "blocco" | "materia" | "docente" | "insegnamento" | "lezione";
type Modifica = { tipo: Tipo; valori: Record<string, string> };
const titoli: Record<Tipo, string> = { blocco: "blocco materie", materia: "materia", docente: "docente", insegnamento: "assegnazione docente", lezione: "lezione" };
function Campo({ titolo, children }: { titolo: string; children: ReactNode }) { return <label className="grid gap-2 text-sm font-medium">{titolo}{children}</label>; }
function Scelta(props: React.SelectHTMLAttributes<HTMLSelectElement>) { return <select {...props} className="h-10 w-full rounded-md border bg-white px-3 text-sm" />; }
const vuoti: DatiDidattica = { blocchi: [], materie: [], docenti: [], insegnamenti: [], lezioni: [] };

export default function Corsi({ amministratore, puoScrivere, catalogo = false }: { amministratore: boolean; puoScrivere: boolean; catalogo?: boolean }) {
  const corrente = calcolaAnnoAccademicoCorrente();
  const [anno, setAnno] = useState(corrente);
  const [canale, setCanale] = useState<Canale>("A");
  const [corso, setCorso] = useState("tutti");
  const [mese, setMese] = useState(dataOggiRoma().slice(0, 7));
  const [giorno, setGiorno] = useState("");
  const [dati, setDati] = useState(vuoti);
  const [festivita, setFestivita] = useState<Festivita[]>([]);
  const [attesa, setAttesa] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [avviso, setAvviso] = useState("");
  const [modifica, setModifica] = useState<Modifica | null>(null);
  const [vista, setVista] = useState("calendario");
  const carica = useCallback(async () => {
    setAttesa(true); setErrore("");
    try { const [didattica, feste] = await Promise.all([recuperaDidattica(), recuperaFestivita().catch(() => [])]); setDati(didattica); setFestivita(feste); } catch (e) { setErrore(descriviErrore(e)); }
    finally { setAttesa(false); }
  }, []);
  useEffect(() => { void carica(); }, [carica]);
  const limiti = limitiAnnoAccademico(anno);
  const anni = [...new Set([corrente, anno, ...dati.insegnamenti.map((i) => i.anno_accademico)])].sort().reverse();
  const lezioni = filtraLezioni(dati, anno, canale, corso).filter((l) => l.data.startsWith(mese));
  const incarichi = dati.insegnamenti.filter((i) => i.anno_accademico === anno && i.canale === canale && dati.materie.some((m) => m.id === i.materia_id && dati.blocchi.some((b) => b.id === m.blocco_id && (corso === "tutti" || String(b.anno_corso) === corso))));
  const materiaNome = (id: string) => { const m = dati.materie.find((m) => m.id === id); return m ? `${m.settore} ${m.nome}` : "Materia non disponibile"; };
  const docenteNome = (id: string) => { const d = dati.docenti.find((d) => d.id === id); return d ? `${d.cognome} ${d.nome}` : "Docente non disponibile"; };
  function apri(tipo: Tipo, riga?: object) {
    setModifica({ tipo, valori: Object.fromEntries(Object.entries(riga ?? {}).map(([k, v]) => [k, String(v)])) });
  }
  function cambiaAnno(a: string) { setAnno(a); setMese(`${a.slice(0, 4)}-11`); setGiorno(""); }
  async function salva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modifica || busy || (modifica.tipo === "lezione" ? !puoScrivere : !amministratore)) return;
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    const id = modifica.valori.id;
    setBusy(true); setErrore(""); setAvviso("");
    try {
      switch (modifica.tipo) {
        case "blocco": await salvaDidattica("blocchi_corso", { id, nome: f.nome.trim(), codice: f.codice.trim(), anno_corso: Number(f.anno_corso) }); break;
        case "materia": await salvaDidattica("materie", { id, blocco_id: f.blocco_id, settore: f.settore.trim(), nome: f.nome.trim() }); break;
        case "docente": await salvaDidattica("docenti", { id, nome: f.nome.trim(), cognome: f.cognome.trim() }); break;
        case "insegnamento": limitiAnnoAccademico(f.anno_accademico); await salvaDidattica("insegnamenti", { id, materia_id: f.materia_id, docente_id: f.docente_id, anno_accademico: f.anno_accademico, canale: f.canale as Canale }); break;
        case "lezione": {
          validaDataLezione(f.data);
          if (f.data !== modifica.valori.data) validaDataNonFestiva(f.data, festivita);
          if (f.ora_fine <= f.ora_inizio) throw new Error("L’ora di fine deve essere successiva all’inizio.");
          await salvaDidattica("lezioni", { id, insegnamento_id: f.insegnamento_id, data: f.data, ora_inizio: f.ora_inizio, ora_fine: f.ora_fine, aula: f.aula.trim() }); break;
        }
      }
      setModifica(null); setAvviso("Salvataggio completato.");
      await carica();
    } catch (e) { setErrore(descriviErrore(e)); } finally { setBusy(false); }
  }
  const primo = new Date(`${mese}-01T12:00:00Z`);
  const offset = (primo.getUTCDay() + 6) % 7;
  const numeroGiorni = new Date(Date.UTC(primo.getUTCFullYear(), primo.getUTCMonth() + 1, 0)).getUTCDate();
  const v = modifica?.valori ?? {};
  const edit = (tipo: Tipo, riga: object) => amministratore && <Button variant="ghost" size="sm" disabled={busy} onClick={() => apri(tipo, riga)}>Modifica</Button>;

  return <section className="space-y-5">
    <Intestazione titolo={catalogo ? "Didattica" : "Corsi"} sottotitolo={catalogo ? "Blocchi materie, materie, docenti e assegnazioni" : `Lezioni e piano di studi · ${anno} · Canale ${canale}`}>
      <Button variant="outline" className={pulsanteSecondario} disabled={attesa || busy} onClick={() => void carica()}><RefreshCw size={16} />Ricarica corsi</Button>
      {!catalogo && vista === "calendario" && puoScrivere && !attesa && <Button className={pulsante} disabled={!incarichi.length || busy} onClick={() => apri("lezione")}><Plus size={16} />Nuova lezione</Button>}
    </Intestazione>
    <div className="flex flex-wrap items-end gap-3">
      <Campo titolo="Anno accademico"><Scelta value={anno} onChange={(e) => cambiaAnno(e.target.value)}>{anni.map((a) => <option key={a}>{a}</option>)}</Scelta></Campo>
      {amministratore && <Campo titolo="Altro anno: anno iniziale"><Input type="number" min="1900" max="9998" placeholder="Es. 2027" className="h-10 w-40 bg-white shadow-none" onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 1900 && n <= 9998) { cambiaAnno(`${n}/${n + 1}`); e.target.value = ""; } }} /></Campo>}
      <Campo titolo="Canale"><Scelta value={canale} onChange={(e) => { setCanale(e.target.value as Canale); setGiorno(""); }}><option value="A">Canale A</option><option value="B">Canale B</option></Scelta></Campo>
      <Campo titolo="Anno di corso"><Scelta value={corso} onChange={(e) => { setCorso(e.target.value); setGiorno(""); }}><option value="tutti">Tutti gli anni</option>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}° anno</option>)}</Scelta></Campo>
    </div>
    {avviso && <p role="status" className="rounded-lg bg-cyan-50 p-4 text-sm text-cyan-900">{avviso}</p>}
    {errore && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{errore}</p>}
    {attesa ? <p role="status">Caricamento corsi…</p> : errore && !dati.blocchi.length ? null : <>
      {!catalogo && <div className="flex gap-2"><Button variant={vista === "calendario" ? "default" : "outline"} className={vista === "calendario" ? "" : "bg-white shadow-none"} onClick={() => setVista("calendario")}><CalendarDays size={16} />Calendario</Button><Button variant={vista === "piano" ? "default" : "outline"} className={vista === "piano" ? "" : "bg-white shadow-none"} onClick={() => setVista("piano")}><BookOpen size={16} />Piano di studi</Button></div>}
      {!catalogo && vista === "calendario" && <>
        <div className="flex flex-wrap items-end justify-between gap-3"><Campo titolo="Mese"><Input type="month" className="h-10 bg-white shadow-none" min={limiti.inizio.slice(0, 7)} max={limiti.fine.slice(0, 7)} value={mese} onChange={(e) => { if (e.target.value >= limiti.inizio.slice(0, 7) && e.target.value <= limiti.fine.slice(0, 7)) { setMese(e.target.value); setGiorno(""); } }} /></Campo></div>
        {!incarichi.length && <p className="text-sm text-muted-foreground">Nessun docente assegnato per questi filtri. Un amministratore può configurare blocchi materie e docenti in Anagrafica → Didattica.</p>}
        <div className="overflow-x-auto rounded-2xl bg-white"><div className="grid min-w-[600px] grid-cols-7">{["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((g) => <div key={g} className="border-b border-riga p-3 text-center text-xs font-medium text-muted-foreground">{g}</div>)}{Array.from({ length: offset }, (_, n) => <div key={`vuoto-${n}`} aria-hidden="true" className="min-h-24 border-b border-r border-riga bg-slate-200/70" />)}{Array.from({ length: numeroGiorni }, (_, n) => {
          const data = `${mese}-${String(n + 1).padStart(2, "0")}`; const delGiorno = lezioni.filter((l) => l.data === data); const festa = festivitaDelGiorno(data, festivita);
          return <button aria-label={`${data.split("-").reverse().join("/")}, ${delGiorno.length} lezioni`} aria-pressed={giorno === data} key={data} onClick={() => setGiorno(giorno === data ? "" : data)} title={festa ? `Festività (${nomeFestivita(festa)}): niente lezioni` : eWeekend(data) ? "Sabato e domenica: niente lezioni" : undefined} className={`min-h-24 border-b border-r border-riga p-2 text-left align-top ${giorno === data ? "bg-cyan-100" : festa || eWeekend(data) ? "bg-slate-200/70 text-slate-600" : "hover:bg-cyan-50"}`}><span className={`text-sm ${data === dataOggiRoma() ? "font-bold text-cyan-800" : ""}`}>{n + 1}</span>{festa && <span className="mt-1 block truncate text-[11px] font-medium">{nomeFestivita(festa)}</span>}{delGiorno.slice(0, 2).map((l) => <span key={l.id} className="mt-1 block truncate rounded-md bg-accent px-1.5 py-0.5 text-[11px] text-accent-foreground">{l.ora_inizio.slice(0, 5)} {materiaNome(dati.insegnamenti.find((i) => i.id === l.insegnamento_id)!.materia_id)}</span>)}{delGiorno.length > 2 && <span className="text-xs">+{delGiorno.length - 2} lezioni</span>}</button>;
        })}{Array.from({ length: (7 - ((offset + numeroGiorni) % 7)) % 7 }, (_, n) => <div key={`vuoto-fine-${n}`} aria-hidden="true" className="min-h-24 border-b border-r border-riga bg-slate-200/70" />)}</div></div>
        <div className="rounded-2xl bg-white p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{giorno ? `Lezioni del ${giorno.split("-").reverse().join("/")}` : "Lezioni del mese"}</h2>{giorno && <Button variant="ghost" size="sm" onClick={() => setGiorno("")}>Tutto il mese</Button>}</div>
          {lezioni.filter((l) => !giorno || l.data === giorno).map((l) => { const i = dati.insegnamenti.find((i) => i.id === l.insegnamento_id)!; const m = dati.materie.find((m) => m.id === i.materia_id); const b = dati.blocchi.find((b) => b.id === m?.blocco_id); return <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-riga py-3"><div><p className="text-sm font-medium">{l.data.split("-").reverse().join("/")} · {l.ora_inizio.slice(0, 5)}–{l.ora_fine.slice(0, 5)} · {materiaNome(i.materia_id)}</p><p className="mt-1 text-xs text-muted-foreground">{b?.codice} · {b?.anno_corso}° anno · {docenteNome(i.docente_id)}{l.aula && ` · Aula ${l.aula}`}</p></div>{puoScrivere && <Button variant="outline" size="sm" disabled={busy} onClick={() => apri("lezione", l)}>Modifica</Button>}</div>; })}
          {!lezioni.some((l) => !giorno || l.data === giorno) && <p className="py-6 text-sm text-muted-foreground">Nessuna lezione programmata per il periodo e i filtri selezionati.</p>}
        </div>
      </>}
      {(catalogo || vista === "piano") && <>
        {catalogo && amministratore && <div className="flex flex-wrap gap-2">{(["blocco", "materia", "docente", "insegnamento"] as Tipo[]).map((tipo) => <Button key={tipo} variant="outline" className="bg-white shadow-none" onClick={() => apri(tipo)} disabled={busy || (tipo === "materia" && !dati.blocchi.length) || (tipo === "insegnamento" && (!dati.materie.length || !dati.docenti.length))}><Plus size={16} />{titoli[tipo][0].toUpperCase() + titoli[tipo].slice(1)}</Button>)}</div>}
        <p className="text-sm text-muted-foreground">Blocchi materie del piano di studi. I docenti indicati si riferiscono a {anno}, canale {canale}.</p>
        {dati.blocchi.filter((b) => corso === "tutti" || String(b.anno_corso) === corso).map((b) => <article key={b.id} className="rounded-2xl bg-white p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold text-cyan-700">{b.anno_corso}° anno · Cod. {b.codice}</p><h2 className="mt-1 font-semibold">{b.nome}</h2></div>{catalogo && edit("blocco", b)}</div>{dati.materie.filter((m) => m.blocco_id === b.id).map((m) => <div key={m.id} className="mt-4 border-t border-riga pt-4"><div className="flex justify-between gap-2"><h3 className="text-sm font-medium">{m.settore} · {m.nome}</h3>{catalogo && edit("materia", m)}</div>{incarichi.filter((i) => i.materia_id === m.id).map((i) => <div key={i.id} className="flex items-center justify-between text-sm text-muted-foreground"><span>{docenteNome(i.docente_id)}</span>{catalogo && edit("insegnamento", i)}</div>)}{!incarichi.some((i) => i.materia_id === m.id) && <p className="mt-1 text-xs text-muted-foreground">Docente non ancora assegnato a questo anno e canale.</p>}</div>)}{!dati.materie.some((m) => m.blocco_id === b.id) && <p className="mt-4 text-sm text-muted-foreground">Nessuna materia nel blocco materie.</p>}</article>)}
        {!dati.blocchi.length && <p className="rounded-2xl bg-white p-8 text-sm text-muted-foreground">Nessun blocco materie inserito. {catalogo ? "Inizia creando un blocco materie, poi aggiungi le materie e assegna i docenti." : "Il piano di studi sarà disponibile dopo la configurazione dell’anagrafica didattica."}</p>}
        {catalogo && <div className="rounded-2xl bg-white p-5"><h2 className="mb-3 font-semibold">Docenti</h2>{dati.docenti.map((d) => <div key={d.id} className="flex items-center justify-between border-t border-riga py-2 text-sm"><span>{docenteNome(d.id)}</span>{edit("docente", d)}</div>)}{!dati.docenti.length && <p className="text-sm text-muted-foreground">Nessun docente inserito.</p>}</div>}
      </>}
    </>}
    {modifica && (modifica.tipo === "lezione" ? puoScrivere : amministratore) && <Dialog open onOpenChange={(open) => !open && !busy && setModifica(null)}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{v.id ? "Modifica" : "Inserisci"} {titoli[modifica.tipo]}</DialogTitle><DialogDescription>{modifica.tipo === "insegnamento" ? "Assegna un docente alla materia per uno specifico anno accademico e canale." : "Compila i dati e salva."}</DialogDescription></DialogHeader><form className="grid gap-4" onSubmit={salva}>
      {["blocco", "materia", "docente"].includes(modifica.tipo) && <Campo titolo="Nome"><Input name="nome" defaultValue={v.nome} required /></Campo>}
      {modifica.tipo === "blocco" && <><Campo titolo="Codice blocco materie"><Input name="codice" defaultValue={v.codice} placeholder="A5001" required /></Campo><Campo titolo="Anno di corso"><Scelta name="anno_corso" defaultValue={v.anno_corso ?? "1"}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}° anno</option>)}</Scelta></Campo></>}
      {modifica.tipo === "materia" && <><Campo titolo="Blocco materie"><Scelta name="blocco_id" defaultValue={v.blocco_id} required>{dati.blocchi.map((b) => <option key={b.id} value={b.id}>{b.codice} · {b.nome}</option>)}</Scelta></Campo><Campo titolo="Settore scientifico disciplinare"><Input name="settore" defaultValue={v.settore} placeholder="FIS/07" required /></Campo></>}
      {modifica.tipo === "docente" && <Campo titolo="Cognome"><Input name="cognome" defaultValue={v.cognome} required /></Campo>}
      {modifica.tipo === "insegnamento" && <><Campo titolo="Materia"><Scelta name="materia_id" defaultValue={v.materia_id} required>{dati.materie.map((m) => <option key={m.id} value={m.id}>{dati.blocchi.find((b) => b.id === m.blocco_id)?.codice} · {materiaNome(m.id)}</option>)}</Scelta></Campo><Campo titolo="Docente"><Scelta name="docente_id" defaultValue={v.docente_id} required>{dati.docenti.map((d) => <option key={d.id} value={d.id}>{docenteNome(d.id)}</option>)}</Scelta></Campo><Campo titolo="Anno accademico"><Input name="anno_accademico" defaultValue={v.anno_accademico ?? anno} pattern="[0-9]{4}/[0-9]{4}" required /></Campo><Campo titolo="Canale"><Scelta name="canale" defaultValue={v.canale ?? canale}><option value="A">A</option><option value="B">B</option></Scelta></Campo></>}
      {modifica.tipo === "lezione" && <><Campo titolo="Materia e docente"><Scelta name="insegnamento_id" defaultValue={v.insegnamento_id} required>{incarichi.map((i) => <option key={i.id} value={i.id}>{materiaNome(i.materia_id)} · {docenteNome(i.docente_id)}</option>)}</Scelta></Campo><Campo titolo="Data"><Input type="date" name="data" min={limiti.inizio} max={limiti.fine} defaultValue={v.data ?? (giorno || `${mese}-01`)} required /></Campo><div className="grid grid-cols-2 gap-3"><Campo titolo="Ora inizio"><Input type="time" name="ora_inizio" defaultValue={v.ora_inizio?.slice(0, 5)} required /></Campo><Campo titolo="Ora fine"><Input type="time" name="ora_fine" defaultValue={v.ora_fine?.slice(0, 5)} required /></Campo></div><Campo titolo="Aula (facoltativa)"><Input name="aula" defaultValue={v.aula} /></Campo></>}
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <Button disabled={busy}>{busy ? "Salvataggio…" : "Salva"}</Button>
    </form></DialogContent></Dialog>}
  </section>;
}
