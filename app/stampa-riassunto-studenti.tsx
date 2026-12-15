"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { pulsanteSecondario } from "./interfaccia";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { anniImmatricolazioneRiassunto, creaRiassuntoStudenti } from "@/lib/rotazione/riassunto-studenti";
import type { DatiGestionale } from "@/lib/rotazione/types";

export default function StampaRiassuntoStudenti({ dati, annoIniziale }: { dati: DatiGestionale; annoIniziale: string }) {
  const [aperto, setAperto] = useState(false);
  const [selezionati, setSelezionati] = useState<string[]>([]);
  const [includiChiusi, setIncludiChiusi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [file, setFile] = useState<{ url: string; nome: string } | null>(null);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const anni = anniImmatricolazioneRiassunto(dati);
  let report: ReturnType<typeof creaRiassuntoStudenti> | null = null;
  let erroreDati = "";
  if (aperto && selezionati.length) {
    try { report = creaRiassuntoStudenti(dati, selezionati, includiChiusi); }
    catch (e) { erroreDati = e instanceof Error ? e.message : "Impossibile preparare il riepilogo."; }
  }
  function pulisci() { setFile(null); setErrore(""); }
  function seleziona(anni: string[]) { setSelezionati(anni); pulisci(); }
  async function scarica() {
    if (!report || busy) return;
    setBusy(true); pulisci();
    try {
      const { generaPdfRiassuntoStudenti } = await import("@/lib/pdf/scarica-riassunto-studenti");
      const url = URL.createObjectURL(await generaPdfRiassuntoStudenti(report));
      setFile({ url, nome: report.nomeFile });
      const link = document.createElement("a");
      link.href = url; link.download = report.nomeFile;
      document.body.appendChild(link); link.click(); link.remove();
    } catch {
      setErrore("Non è stato possibile generare il PDF. Riprova.");
    } finally { setBusy(false); }
  }
  return <>
    <Button variant="outline" className={pulsanteSecondario} onClick={() => {
      seleziona(anni.includes(annoIniziale) ? [annoIniziale] : anni);
      setIncludiChiusi(false); setAperto(true);
    }}><Printer size={16} />Stampa riassunto</Button>
    <Dialog open={aperto} onOpenChange={(v) => !busy && setAperto(v)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Stampa riassunto studenti</DialogTitle><DialogDescription>Seleziona uno o più anni accademici di immatricolazione. Il PDF elenca gli studenti di ciascun anno, divisi per canale, con i reparti già frequentati e le turnazioni concluse.</DialogDescription></DialogHeader>
        <fieldset disabled={busy} className="grid gap-3">
          <legend className="mb-2 text-sm font-medium">Anni accademici di immatricolazione</legend>
          <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!anni.length} onClick={() => seleziona(anni)}>Seleziona tutti</Button><Button type="button" size="sm" variant="ghost" disabled={!selezionati.length} onClick={() => seleziona([])}>Deseleziona tutti</Button></div>
          <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
            {anni.map((anno) => {
              const scelto = selezionati.includes(anno);
              const numero = dati.studenti.filter((s) => s.anno_accademico === anno && (includiChiusi || s.ctrl_status === 0)).length;
              return <label key={anno} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${scelto ? "border-cyan-600 bg-cyan-50/50" : ""}`}><input type="checkbox" checked={scelto} onChange={(e) => seleziona(e.target.checked ? [...selezionati, anno] : selezionati.filter((a) => a !== anno))} /><span><span className="block text-sm font-semibold">{anno}</span><span className="text-xs text-muted-foreground">{numero} {numero === 1 ? "studente" : "studenti"}{includiChiusi ? "" : numero === 1 ? " attivo" : " attivi"}</span></span></label>;
            })}
          </div>
          {!anni.length && <p className="text-sm text-muted-foreground">Non ci sono studenti da riepilogare.</p>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includiChiusi} onChange={(e) => { setIncludiChiusi(e.target.checked); pulisci(); }} />Includi studenti chiusi</label>
        </fieldset>
        {report && <div role="status" className="rounded-lg bg-slate-50 p-4 text-sm"><p className="font-semibold">{report.anni.length} {report.anni.length === 1 ? "anno selezionato" : "anni selezionati"} · {report.studenti} {report.studenti === 1 ? "studente" : "studenti"} · {report.reparti} {report.reparti === 1 ? "reparto complessivo" : "reparti complessivi"}</p><p className="mt-2 text-muted-foreground">Ogni reparto compare una sola volta per studente. Sono elencati anche gli studenti senza reparti registrati. Il riepilogo usa gli anni scelti, indipendentemente dagli altri filtri della tabella.</p>{!report.studenti && <p className="mt-2 text-amber-800">Nessuno studente corrisponde alla selezione.</p>}</div>}
        {!!anni.length && !selezionati.length && <p className="text-sm text-muted-foreground">Seleziona almeno un anno per generare il PDF.</p>}
        {(errore || erroreDati) && <p role="alert" className="text-sm text-red-700">{errore || erroreDati}</p>}
        {file && <p role="status" className="text-sm text-emerald-800">PDF generato. <a href={file.url} download={file.nome} className="font-medium underline">Scarica nuovamente il PDF</a></p>}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setAperto(false)}>Chiudi</Button><Button disabled={busy || !report?.studenti} onClick={() => void scarica()}><Download size={16} />{busy ? "Generazione PDF…" : "Genera e scarica PDF"}</Button></div>
      </DialogContent>
    </Dialog>
  </>;
}
