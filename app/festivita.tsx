"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarOff, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Intestazione, Pannello, pulsante, pulsanteSecondario } from "./interfaccia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { descriviErrore } from "@/lib/dati-gestionale";
import { eliminaFestivita, recuperaFestivita, salvaFestivita } from "@/lib/dati-festivita";
import { contaGiorni, festivitaNazionali, nomeFestivita, validaFestivita, type Festivita as Voce } from "@/lib/festivita";
import { calcolaAnnoAccademicoCorrente } from "@/lib/rotazione/motore";

const formatta = (d: string) => d.split("-").reverse().join("/");
const giornoSettimana = (d: string) => new Intl.DateTimeFormat("it-IT", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const limitiAnno = (anno: string) => ({ inizio: `${anno.slice(0, 4)}-11-01`, fine: `${anno.slice(5)}-10-31` });
const annoDi = (data: string) => { const a = Number(data.slice(0, 4)); return data.slice(5) >= "11" ? `${a}/${a + 1}` : `${a - 1}/${a}`; };

export default function FestivitaAnagrafica() {
  const corrente = calcolaAnnoAccademicoCorrente();
  const [anno, setAnno] = useState(corrente);
  const [elenco, setElenco] = useState<Voce[]>([]);
  const [attesa, setAttesa] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [avviso, setAvviso] = useState("");
  const [form, setForm] = useState<{ id?: string; data_inizio: string; data_fine: string; descrizione: string } | null>(null);
  const [erroreForm, setErroreForm] = useState("");
  const [daEliminare, setDaEliminare] = useState<Voce | null>(null);
  const carica = useCallback(async () => {
    setAttesa(true); setErrore("");
    try { setElenco(await recuperaFestivita()); }
    catch (e) { setErrore(/festivita/.test((e as { message?: string }).message ?? "") ? "Per attivare le festività, esegui supabase/17_festivita.sql nel SQL Editor, poi ricarica." : descriviErrore(e)); }
    finally { setAttesa(false); }
  }, []);
  useEffect(() => { void carica(); }, [carica]);
  const { inizio, fine } = limitiAnno(anno);
  const anni = [...new Set([corrente, anno, ...elenco.map((f) => annoDi(f.data_inizio))])].sort().reverse();
  const visibili = elenco.filter((f) => f.data_fine >= inizio && f.data_inizio <= fine);
  const nazionali = [...festivitaNazionali(Number(anno.slice(0, 4))), ...festivitaNazionali(Number(anno.slice(5)))].filter((f) => f.data_inizio >= inizio && f.data_inizio <= fine);
  const totaleGiorni = visibili.reduce((n, f) => n + contaGiorni({ data_inizio: f.data_inizio < inizio ? inizio : f.data_inizio, data_fine: f.data_fine > fine ? fine : f.data_fine }), 0);

  async function salva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form || busy) return;
    const riga = { ...form, data_fine: form.data_fine || form.data_inizio, descrizione: form.descrizione.trim() };
    setBusy(true); setErroreForm(""); setAvviso("");
    try {
      validaFestivita(riga.data_inizio, riga.data_fine, []);
      await salvaFestivita(riga);
      setForm(null); setAvviso("Festività salvata: in queste date non si possono programmare lezioni.");
      await carica();
    } catch (err) { setErroreForm(descriviErrore(err)); } finally { setBusy(false); }
  }
  async function elimina() {
    if (!daEliminare || busy) return;
    setBusy(true); setErrore(""); setAvviso("");
    try { await eliminaFestivita(daEliminare.id); setDaEliminare(null); setAvviso("Festività eliminata."); await carica(); }
    catch (err) { setErrore(descriviErrore(err)); setDaEliminare(null); } finally { setBusy(false); }
  }

  return <section>
    <Intestazione titolo="Festività" sottotitolo={`${visibili.length} ${visibili.length === 1 ? "voce" : "voci"}, ${totaleGiorni} ${totaleGiorni === 1 ? "giorno" : "giorni"} senza lezioni nell’anno ${anno}`}><Button variant="outline" className={pulsanteSecondario} disabled={attesa || busy} onClick={() => void carica()}><RefreshCw size={16} />Ricarica</Button><Button className={pulsante} disabled={busy || attesa} onClick={() => { setErroreForm(""); setForm({ data_inizio: "", data_fine: "", descrizione: "" }); }}><Plus size={16} />Nuova festività</Button></Intestazione>
    <Pannello>
    <p className="mb-5 max-w-3xl text-sm text-muted-foreground">Giorni singoli o intervalli in cui non si svolgono lezioni. Nel calendario dei Corsi compaiono in grigio e non si possono assegnare lezioni. Le festività nazionali sono già incluse automaticamente: qui aggiungi chiusure e vacanze.</p>
    <label className="mb-4 grid w-56 gap-2 text-sm font-medium">Anno accademico<select className="h-10 rounded-md border bg-white px-3 text-sm" value={anno} onChange={(e) => setAnno(e.target.value)}>{anni.map((a) => <option key={a}>{a}</option>)}</select></label>
    {avviso && <p role="status" className="mb-4 rounded-lg bg-cyan-50 p-4 text-sm text-cyan-900">{avviso}</p>}
    {errore && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-800">{errore}</p>}
    {attesa ? <p role="status" className="py-6 text-sm">Caricamento festività…</p> : !visibili.length ? <p className="py-10 text-center text-sm text-muted-foreground"><CalendarOff className="mx-auto mb-3 text-slate-400" size={28} />Nessuna festività per {anno}.</p> :
      <div className="divide-y divide-riga">{visibili.map((f) => { const giorni = contaGiorni(f); return <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="text-sm font-medium">{nomeFestivita(f)[0].toUpperCase() + nomeFestivita(f).slice(1)}</p><p className="mt-1 text-xs text-muted-foreground">{giorni === 1 ? `${giornoSettimana(f.data_inizio)} ${formatta(f.data_inizio)}` : `Dal ${giornoSettimana(f.data_inizio)} ${formatta(f.data_inizio)} al ${giornoSettimana(f.data_fine)} ${formatta(f.data_fine)} · ${giorni} giorni`}</p></div>
        <div className="flex gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => { setErroreForm(""); setForm({ id: f.id, data_inizio: f.data_inizio, data_fine: f.data_fine, descrizione: f.descrizione }); }}><Pencil size={14} />Modifica</Button><Button variant="outline" size="sm" disabled={busy} onClick={() => setDaEliminare(f)}><Trash2 size={14} />Elimina</Button></div>
      </div>; })}</div>}
    <div className="mt-6 border-t border-riga pt-5"><h3 className="text-sm font-semibold">Festività nazionali · automatiche</h3><p className="mt-1 text-xs text-muted-foreground">Calcolate per ogni anno, Pasquetta compresa. Bloccano le lezioni senza bisogno di inserirle.</p><ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{nazionali.map((f) => <li key={f.id} className="flex justify-between gap-3 border-b border-riga py-1.5"><span>{f.descrizione}</span><span className="whitespace-nowrap text-muted-foreground">{giornoSettimana(f.data_inizio)} {formatta(f.data_inizio)}</span></li>)}</ul></div>
    </Pannello>
    {form && <Dialog open onOpenChange={(aperta) => !aperta && !busy && setForm(null)}><DialogContent><DialogHeader><DialogTitle>{form.id ? "Modifica festività" : "Nuova festività"}</DialogTitle><DialogDescription>Per un giorno singolo lascia vuota la data di fine. Le date sono incluse.</DialogDescription></DialogHeader>
      <form className="grid gap-4" onSubmit={salva}>
        <div className="grid grid-cols-2 gap-3"><label className="grid gap-2 text-sm font-medium">Dal<Input type="date" required value={form.data_inizio} onChange={(e) => setForm({ ...form, data_inizio: e.target.value, data_fine: form.data_fine && form.data_fine < e.target.value ? "" : form.data_fine })} /></label><label className="grid gap-2 text-sm font-medium">Al (facoltativo)<Input type="date" min={form.data_inizio || undefined} value={form.data_fine} onChange={(e) => setForm({ ...form, data_fine: e.target.value })} /></label></div>
        <label className="grid gap-2 text-sm font-medium">Descrizione<Input placeholder="Es. Vacanze di Natale" maxLength={120} value={form.descrizione} onChange={(e) => setForm({ ...form, descrizione: e.target.value })} /></label>
        {erroreForm && <p role="alert" className="text-sm text-red-700">{erroreForm}</p>}
        <Button disabled={busy}>{busy ? "Salvataggio…" : "Salva"}</Button>
      </form></DialogContent></Dialog>}
    {daEliminare && <Dialog open onOpenChange={(aperta) => !aperta && !busy && setDaEliminare(null)}><DialogContent><DialogHeader><DialogTitle>Eliminare la festività?</DialogTitle><DialogDescription>{nomeFestivita(daEliminare)} · {contaGiorni(daEliminare) === 1 ? formatta(daEliminare.data_inizio) : `${formatta(daEliminare.data_inizio)}–${formatta(daEliminare.data_fine)}`}. In quelle date si potranno di nuovo programmare lezioni.</DialogDescription></DialogHeader>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setDaEliminare(null)}>Annulla</Button><Button variant="destructive" disabled={busy} onClick={() => void elimina()}>{busy ? "Eliminazione…" : "Elimina"}</Button></div>
    </DialogContent></Dialog>}
  </section>;
}
