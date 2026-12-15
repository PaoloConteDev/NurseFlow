"use client";

import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { pulsanteSecondario } from "./interfaccia";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { creaReportCoppie, type CanaleReport, type StudenteReportCoppie } from "@/lib/rotazione/report-coppie";
import type { AnnoCorso, DatiGestionale } from "@/lib/rotazione/types";

const selettore = "h-10 rounded-lg border border-input bg-white px-3 text-sm font-normal";

function Componente({ studente }: { studente: StudenteReportCoppie }) {
  return <span className="block"><span className="font-medium">{studente.nominativo}</span> <span className="text-muted-foreground">· {studente.matricola}</span>{!!studente.differenze.length && <span className="text-amber-800"> · {studente.differenze.join(", ")}</span>}</span>;
}

export default function ReportCoppie({ dati }: { dati: DatiGestionale }) {
  const [aperto, setAperto] = useState(false);
  const [canale, setCanale] = useState<CanaleReport>("A");
  const [corso, setCorso] = useState<AnnoCorso | "tutti">("tutti");
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [file, setFile] = useState<{ url: string; nome: string } | null>(null);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const report = aperto ? creaReportCoppie(dati.coppie, dati.studenti, canale, corso) : null;
  function pulisci() { setFile(null); setErrore(""); }
  async function scarica() {
    if (!report || busy) return;
    setBusy(true); pulisci();
    try {
      const { generaPdfReportCoppie } = await import("@/lib/pdf/scarica-report-coppie");
      const url = URL.createObjectURL(await generaPdfReportCoppie(report));
      setFile({ url, nome: report.nomeFile });
      const link = document.createElement("a");
      link.href = url; link.download = report.nomeFile;
      document.body.appendChild(link); link.click(); link.remove();
    } catch {
      setErrore("Non è stato possibile generare il PDF. Riprova.");
    } finally { setBusy(false); }
  }
  return <>
    <Button variant="outline" className={pulsanteSecondario} onClick={() => { pulisci(); setAperto(true); }}><FileText size={16} />Report coppie</Button>
    <Dialog open={aperto} onOpenChange={(v) => !busy && setAperto(v)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl lg:max-w-4xl">
        <DialogHeader><DialogTitle>Report coppie</DialogTitle><DialogDescription>Coppie attive del canale scelto e studenti senza coppia, divisi per anno di corso. Puoi consultarlo qui o scaricarlo in PDF.</DialogDescription></DialogHeader>
        <fieldset disabled={busy} className="flex flex-wrap gap-3">
          <label className="grid gap-1.5 text-sm font-medium">Canale<select className={selettore} value={canale} onChange={(e) => { setCanale(e.target.value as CanaleReport); pulisci(); }}><option value="A">Canale A</option><option value="B">Canale B</option></select></label>
          <label className="grid gap-1.5 text-sm font-medium">Anno di corso<select className={selettore} value={corso} onChange={(e) => { setCorso(e.target.value as AnnoCorso | "tutti"); pulisci(); }}><option value="tutti">Tutti gli anni</option><option value="1">1° anno</option><option value="2">2° anno</option><option value="3">3° anno</option><option value="X">Fuori corso</option></select></label>
        </fieldset>
        {report && <>
          <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm"><span className="font-semibold">Canale {report.canale}</span> · Coppie e gruppi: {report.coppie} · Studenti senza coppia: {report.singoli} · Studenti del canale: {report.studenti}{report.senzaCanale > 0 && <span className="mt-1 block text-xs text-amber-800">Studenti attivi senza canale in anagrafica, esclusi dal report se non sono in coppia con uno studente del canale: {report.senzaCanale}</span>}</p>
          <div className="grid max-h-[45vh] gap-5 overflow-y-auto pr-1">
            {report.anni.map((anno) => <section key={anno.corso}>
              <h3 className="font-semibold">{anno.etichetta}</h3>
              {!!anno.coppie.length && <><h4 className="mt-2 text-xs font-medium text-muted-foreground">Coppie e gruppi ({anno.coppie.length})</h4><ol className="grid gap-x-6 md:grid-cols-2">{anno.coppie.map((c) => <li key={c.id} className="border-b border-riga py-2 text-sm">{c.componenti.map((s) => <Componente key={s.id} studente={s} />)}{c.canaliDiversi && <span className="text-xs text-amber-800">Componenti di canali diversi</span>}</li>)}</ol></>}
              {!!anno.singoli.length && <><h4 className="mt-2 text-xs font-medium text-muted-foreground">Studenti senza coppia ({anno.singoli.length})</h4><ul className="grid gap-x-6 md:grid-cols-2">{anno.singoli.map((s) => <li key={s.id} className="border-b border-riga py-2 text-sm"><Componente studente={s} /></li>)}</ul></>}
            </section>)}
            {!report.anni.length && <p className="text-sm text-muted-foreground">Nessuno studente attivo con questi filtri.</p>}
          </div>
        </>}
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        {file && <p role="status" className="text-sm text-emerald-800">PDF generato. <a href={file.url} download={file.nome} className="font-medium underline">Scarica nuovamente il PDF</a></p>}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setAperto(false)}>Chiudi</Button><Button disabled={busy || !report?.anni.length} onClick={() => void scarica()}><Download size={16} />{busy ? "Generazione PDF…" : "Scarica PDF"}</Button></div>
      </DialogContent>
    </Dialog>
  </>;
}
