"use client";

import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { recuperaClientSupabase } from "@/lib/supabase";
import { descriviErrore } from "@/lib/dati-gestionale";

interface Evento {
  id: string; data_ora: string; autore_id: string | null; autore_email: string | null;
  autore_nome: string | null; autore_ruolo: string | null; entita: string;
  operazione: string; record_id: string | null; prima: Record<string, unknown> | null;
  dopo: Record<string, unknown> | null; richiesta_id: string | null;
}
const entita: Record<string, string> = { blocchi_corso: "Blocchi materie", materie: "Materie", docenti: "Docenti", insegnamenti: "Assegnazioni docenti", lezioni: "Lezioni", festivita: "Festività", studenti: "Studenti", coppie_studenti: "Coppie", reparti: "Reparti", periodi_rotazione: "Periodi di rotazione", assegnazioni: "Assegnazioni", reparti_frequentati: "Reparti già frequentati", assegnazioni_gruppi: "Assegnazioni dei gruppi", profili: "Permessi e profili", utenze: "Utenze e accessi" };
const operazioni: Record<string, string> = { creazione: "Creazione", modifica: "Modifica", eliminazione: "Eliminazione", accesso: "Accesso", cambio_password: "Cambio password", richiesta_creazione: "Richiesta di creazione utenza", richiesta_eliminazione: "Richiesta di eliminazione utenza", creazione_successo: "Utenza creata", eliminazione_successo: "Utenza eliminata", creazione_errore: "Creazione utenza fallita", eliminazione_errore: "Eliminazione utenza fallita", creazione_annullata: "Creazione utenza annullata", eliminazione_annullata: "Eliminazione utenza annullata" };
const data = (valore: string) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "medium" }).format(new Date(valore));
const valore = (v: unknown) => v === undefined ? "—" : JSON.stringify(v, null, 2);
function riferimento(e: Evento) {
  const riga = e.dopo ?? e.prima;
  return riga?.email ? String(riga.email) : riga?.nome ? [riga.cognome, riga.nome].filter(Boolean).join(" ") : e.record_id ?? "—";
}

export default function LogOperazioni() {
  const [filtri, setFiltri] = useState({ entita: "", operazione: "", email: "" });
  const [bozza, setBozza] = useState(filtri);
  const [pagina, setPagina] = useState(1);
  const [revisione, setRevisione] = useState(0);
  const chiave = JSON.stringify({ filtri, pagina, revisione });
  const [risultato, setRisultato] = useState<{ chiave: string; eventi?: Evento[]; totale?: number; errore?: string } | null>(null);
  const [dettaglio, setDettaglio] = useState<Evento | null>(null);
  const caricamento = risultato?.chiave !== chiave;
  useEffect(() => {
    let corrente = true;
    async function carica() {
      const { filtri, pagina } = JSON.parse(chiave) as { filtri: { entita: string; operazione: string; email: string }; pagina: number };
      let query = recuperaClientSupabase().from("log_operazioni").select("*", { count: "exact" }).order("data_ora", { ascending: false }).order("id", { ascending: false });
      if (filtri.entita) query = query.eq("entita", filtri.entita);
      if (filtri.operazione) query = query.eq("operazione", filtri.operazione);
      if (filtri.email.trim()) query = query.ilike("autore_email", `%${filtri.email.trim().replace(/[\\%_]/g, "\\$&")}%`);
      const { data, count, error } = await query.range((pagina - 1) * 50, pagina * 50 - 1);
      if (error) throw error;
      if (corrente) setRisultato({ chiave, eventi: data as Evento[], totale: count ?? 0 });
    }
    void carica().catch((e) => { if (corrente) setRisultato({ chiave, errore: descriviErrore(e) }); });
    return () => { corrente = false; };
  }, [chiave]);
  function applica(e: FormEvent) { e.preventDefault(); setFiltri(bozza); setPagina(1); setRevisione((v) => v + 1); }
  const campi = dettaglio ? [...new Set([...Object.keys(dettaglio.prima ?? {}), ...Object.keys(dettaglio.dopo ?? {})])].filter((campo) => JSON.stringify(dettaglio.prima?.[campo]) !== JSON.stringify(dettaglio.dopo?.[campo])) : [];
  return <section className="rounded-xl border bg-white p-5 shadow-xs">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Log delle operazioni</h2><p className="mt-1 text-sm text-muted-foreground">Modifiche salvate, gestione utenze e accessi, dall’attivazione del registro. Orari di Roma.</p></div><Button variant="outline" disabled={caricamento} onClick={() => setRevisione((v) => v + 1)}><RefreshCw size={16} />Ricarica Log</Button></div>
    <form onSubmit={applica} className="mb-5 flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Sezione<select className="h-10 rounded-md border bg-white px-3" value={bozza.entita} onChange={(e) => setBozza({ ...bozza, entita: e.target.value })}><option value="">Tutte le sezioni</option>{Object.entries(entita).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Operazione<select className="h-10 rounded-md border bg-white px-3" value={bozza.operazione} onChange={(e) => setBozza({ ...bozza, operazione: e.target.value })}><option value="">Tutte le operazioni</option>{Object.entries(operazioni).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Email autore<Input placeholder="Cerca email" value={bozza.email} onChange={(e) => setBozza({ ...bozza, email: e.target.value })} /></label><Button variant="outline">Applica filtri</Button>
    </form>
    {caricamento ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">Caricamento Log…</p> : risultato?.errore ? <p role="alert" className="text-sm text-red-700">{risultato.errore}</p> : <>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground"><tr>{["Data e ora", "Autore", "Sezione", "Operazione", "Riferimento", "Dettagli"].map((titolo) => <th key={titolo} className="px-3 py-3 font-medium">{titolo}</th>)}</tr></thead><tbody>{risultato?.eventi?.map((evento) => <tr key={evento.id} className="border-b last:border-0"><td className="whitespace-nowrap px-3 py-3">{data(evento.data_ora)}</td><td className="px-3"><p>{evento.autore_nome ?? evento.autore_email ?? (evento.autore_id ? "Utente" : "Sistema / servizio Auth")}</p>{evento.autore_nome && <p className="text-xs text-muted-foreground">{evento.autore_email}</p>}<p className="text-xs text-muted-foreground">{evento.autore_ruolo}</p></td><td className="px-3">{entita[evento.entita] ?? evento.entita}</td><td className="px-3">{operazioni[evento.operazione] ?? evento.operazione}</td><td className="max-w-64 break-words px-3">{riferimento(evento)}</td><td className="px-3"><Button size="sm" variant="outline" onClick={() => setDettaglio(evento)}>Visualizza</Button></td></tr>)}</tbody></table></div>
      {!risultato?.eventi?.length && <p className="py-8 text-center text-sm text-muted-foreground">Nessuna operazione registrata con questi filtri.</p>}
      <div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">{risultato?.totale ?? 0} eventi · Pagina {pagina}</span><div className="flex gap-2"><Button variant="outline" disabled={pagina === 1} onClick={() => setPagina((v) => v - 1)}>Precedente</Button><Button variant="outline" disabled={pagina * 50 >= (risultato?.totale ?? 0)} onClick={() => setPagina((v) => v + 1)}>Successiva</Button></div></div>
    </>}
    {dettaglio && <Dialog open onOpenChange={(aperto) => { if (!aperto) setDettaglio(null); }}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{operazioni[dettaglio.operazione] ?? dettaglio.operazione}</DialogTitle><DialogDescription>{data(dettaglio.data_ora)} · {dettaglio.autore_email ?? "Sistema / servizio Auth"} · {entita[dettaglio.entita] ?? dettaglio.entita}</DialogDescription></DialogHeader>
      <p className="break-all text-xs text-muted-foreground">Riferimento: {dettaglio.record_id ?? "—"}{dettaglio.richiesta_id && ` · Richiesta: ${dettaglio.richiesta_id}`}</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Campo</th><th className="p-2">Prima</th><th className="p-2">Dopo</th></tr></thead><tbody>{campi.map((campo) => <tr key={campo} className="border-t align-top"><td className="p-2 font-medium">{campo}</td><td className="p-2"><pre className="whitespace-pre-wrap break-all text-xs">{valore(dettaglio.prima?.[campo])}</pre></td><td className="p-2"><pre className="whitespace-pre-wrap break-all text-xs">{valore(dettaglio.dopo?.[campo])}</pre></td></tr>)}</tbody></table></div>
      {!campi.length && <p className="text-sm text-muted-foreground">Evento registrato senza variazioni ai campi visualizzati.</p>}
    </DialogContent></Dialog>}
  </section>;
}
