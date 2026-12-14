"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { recuperaClientSupabase } from "@/lib/supabase";

interface Utenza {
  id: string; email: string | null; nome_completo: string | null;
  ruolo: string | null; creato_il: string; ultimo_accesso: string | null;
}
interface ElencoUtenze { utenti: Utenza[]; pagina: number; prossimaPagina: number | null; totale: number; utenteCorrenteId: string }
async function richiesta<T>(url: string, body?: unknown, metodo?: "DELETE"): Promise<T> {
  const { data, error } = await recuperaClientSupabase().auth.getSession();
  if (error || !data.session) throw new Error("Sessione non valida. Accedi nuovamente.");
  const response = await fetch(url, { method: metodo ?? (body ? "POST" : "GET"), cache: "no-store", headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const risultato = await response.json();
  if (!response.ok) throw new Error((risultato as { errore?: string }).errore ?? "Operazione non riuscita.");
  return risultato as T;
}
const ruoloDescrizione = (ruolo: string | null) => ruolo === "amministratore" ? "Amministratore" : ruolo === "collaboratore" ? "Collaboratore · Lettura e scrittura" : ruolo === "visualizzatore" ? "Visualizzatore · Sola lettura" : ruolo === "tutor" ? "Tutor · Non abilitato" : "Senza profilo abilitato";
const dataDescrizione = (data: string | null) => data ? new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }).format(new Date(data)) : "Mai";

export default function Utenze() {
  const [risultato, setRisultato] = useState<{ pagina: number; revisione: number; elenco?: ElencoUtenze; errore?: string } | null>(null);
  const [pagina, setPagina] = useState(1);
  const [ricarica, setRicarica] = useState(0);
  const [salvataggio, setSalvataggio] = useState(false);
  const [successo, setSuccesso] = useState("");
  const [form, setForm] = useState<{ email: string; password: string; ruolo: "visualizzatore" | "collaboratore" | "amministratore" } | null>(null);
  const [daEliminare, setDaEliminare] = useState<Utenza | null>(null);
  const [avviso, setAvviso] = useState("");
  const [erroreForm, setErroreForm] = useState("");
  const caricamento = risultato?.pagina !== pagina || risultato?.revisione !== ricarica;
  const elenco = caricamento ? null : risultato?.elenco;
  const errore = caricamento ? "" : risultato?.errore;
  useEffect(() => {
    let corrente = true;
    richiesta<ElencoUtenze>(`/api/utenze?pagina=${pagina}`).then((elenco) => {
      if (corrente) setRisultato({ pagina, revisione: ricarica, elenco });
    }).catch((e) => {
      if (corrente) setRisultato({ pagina, revisione: ricarica, errore: e instanceof Error ? e.message : "Caricamento non riuscito." });
    });
    return () => { corrente = false; };
  }, [pagina, ricarica]);
  async function crea(e: FormEvent) {
    e.preventDefault(); if (!form || salvataggio) return;
    setSalvataggio(true); setErroreForm(""); setSuccesso(""); setAvviso("");
    try {
      const esito = await richiesta<{ avviso?: string }>("/api/utenze", form);
      setAvviso(esito.avviso ?? "");
      setSuccesso(`Utenza ${form.email.trim()} creata. Può accedere con i permessi selezionati.`);
      setForm(null); setPagina(1); setRicarica((v) => v + 1);
    } catch (e) { setErroreForm(e instanceof Error ? e.message : "Creazione non riuscita."); }
    finally { setSalvataggio(false); }
  }
  async function elimina() {
    if (!daEliminare || salvataggio) return;
    setSalvataggio(true); setErroreForm(""); setSuccesso(""); setAvviso("");
    try {
      const esito = await richiesta<{ avviso?: string }>("/api/utenze", { id: daEliminare.id }, "DELETE");
      setAvviso(esito.avviso ?? "");
      setSuccesso(`Utenza ${daEliminare.email ?? daEliminare.id} eliminata.`);
      setDaEliminare(null); setPagina(1); setRicarica((v) => v + 1);
    } catch (e) { setErroreForm(e instanceof Error ? e.message : "Eliminazione non riuscita."); }
    finally { setSalvataggio(false); }
  }
  return <section className="rounded-xl border bg-white p-5 shadow-xs">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Utenze {elenco && `· ${elenco.totale} utenti`}</h2><p className="mt-1 text-sm text-muted-foreground">Account e permessi del gestionale. Gestione riservata all’amministratore.</p></div><div className="flex gap-2"><Button variant="outline" disabled={caricamento || salvataggio} onClick={() => setRicarica((v) => v + 1)}><RefreshCw size={16} />Ricarica utenze</Button><Button disabled={salvataggio} onClick={() => { setErroreForm(""); setForm({ email: "", password: "", ruolo: "visualizzatore" }); }}><Plus size={16} />Nuova utenza</Button></div></div>
    {successo && <p role="status" className="mb-4 text-sm text-emerald-800">{successo}</p>}
    {avviso && <p role="alert" className="mb-4 text-sm text-amber-800">{avviso}</p>}
    {errore && <p role="alert" className="mb-4 text-sm text-red-700">{errore}</p>}
    {caricamento ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">Caricamento utenze…</p> : elenco && <>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground"><tr>{["Email", "Nome", "Permessi", "Creato il", "Ultimo accesso", "Azioni"].map((titolo) => <th key={titolo} className="px-3 py-3 font-medium">{titolo}</th>)}</tr></thead><tbody>{elenco.utenti.map((utente) => <tr key={utente.id} className="border-b last:border-0"><td className="px-3 py-3 font-medium">{utente.email ?? "Senza email"}{utente.id === elenco.utenteCorrenteId && <span className="ml-2 text-xs text-muted-foreground">Tu</span>}</td><td className="px-3">{utente.nome_completo ?? "—"}</td><td className="px-3">{ruoloDescrizione(utente.ruolo)}</td><td className="px-3">{dataDescrizione(utente.creato_il)}</td><td className="px-3">{dataDescrizione(utente.ultimo_accesso)}</td><td className="px-3"><Button variant="outline" size="sm" disabled={salvataggio || utente.id === elenco.utenteCorrenteId} title={utente.id === elenco.utenteCorrenteId ? "Non puoi eliminare l’account collegato" : undefined} onClick={() => { setErroreForm(""); setDaEliminare(utente); }}><Trash2 size={15} />Elimina</Button></td></tr>)}</tbody></table></div>
      {!elenco.utenti.length && <p className="py-8 text-center text-sm text-muted-foreground">Nessuna utenza in questa pagina.</p>}
      <div className="mt-5 flex items-center justify-between"><span className="text-sm text-muted-foreground">Pagina {pagina} · fino a 50 utenti per pagina</span><div className="flex gap-2"><Button variant="outline" disabled={pagina === 1} onClick={() => setPagina((v) => v - 1)}>Precedente</Button><Button variant="outline" disabled={!elenco.prossimaPagina} onClick={() => setPagina(elenco.prossimaPagina!)}>Successiva</Button></div></div>
    </>}
    {form && <Dialog open onOpenChange={(aperto) => { if (!aperto && !salvataggio) setForm(null); }}><DialogContent><DialogHeader><DialogTitle>Nuova utenza</DialogTitle><DialogDescription>Crea un account con email, password e permessi. L’utente potrà accedere subito.</DialogDescription></DialogHeader><form onSubmit={crea} className="grid gap-4">
      <label className="grid gap-2 text-sm font-medium">Email<Input type="email" autoComplete="off" maxLength={254} required disabled={salvataggio} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="grid gap-2 text-sm font-medium">Password<Input type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={salvataggio} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><span className="text-xs font-normal text-muted-foreground">Almeno 8 caratteri. Si applicano anche i requisiti password del progetto.</span></label>
      <label className="grid gap-2 text-sm font-medium">Permessi<select className="h-10 rounded-md border bg-white px-3" disabled={salvataggio} value={form.ruolo} onChange={(e) => setForm({ ...form, ruolo: e.target.value as NonNullable<typeof form>["ruolo"] })}><option value="visualizzatore">Visualizzatore · Sola lettura</option><option value="collaboratore">Collaboratore · Scrittura, senza Utenze e Log</option><option value="amministratore">Amministratore · Gestione completa</option></select></label>
      {erroreForm && <p role="alert" className="text-sm text-red-700">{erroreForm}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={salvataggio} onClick={() => setForm(null)}>Annulla</Button><Button disabled={salvataggio}>{salvataggio ? "Creazione…" : "Crea utenza"}</Button></div>
    </form></DialogContent></Dialog>}
    {daEliminare && <Dialog open onOpenChange={(aperto) => { if (!aperto && !salvataggio) setDaEliminare(null); }}><DialogContent><DialogHeader><DialogTitle>Elimina utenza</DialogTitle><DialogDescription>Stai eliminando {daEliminare.email ?? daEliminare.id}. L’account non potrà più accedere. La cancellazione è definitiva; lo storico delle operazioni rimane nel Log.</DialogDescription></DialogHeader>
      {erroreForm && <p role="alert" className="text-sm text-red-700">{erroreForm}</p>}
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={salvataggio} onClick={() => setDaEliminare(null)}>Annulla</Button><Button variant="destructive" disabled={salvataggio} onClick={() => void elimina()}>{salvataggio ? "Eliminazione…" : "Elimina definitivamente"}</Button></div>
    </DialogContent></Dialog>}
  </section>;
}
