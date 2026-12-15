"use client";

import { useEffect, useState } from "react";
import { Download, FileDown } from "lucide-react";
import { pulsante } from "./interfaccia";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { calcolaAnnoAccademicoCorrente } from "@/lib/rotazione/motore";
import { anniAccademiciReport, creaReportPlanning, type ModalitaReport } from "@/lib/rotazione/planning-report";
import type { FiltriPresenze } from "@/lib/rotazione/presenze";
import type { DatiGestionale } from "@/lib/rotazione/types";

export default function EsportaPlanning({ dati, filtri }: { dati: DatiGestionale; filtri: FiltriPresenze }) {
  const [aperto, setAperto] = useState(false);
  const [modalita, setModalita] = useState<ModalitaReport>("vista");
  const [anno, setAnno] = useState(calcolaAnnoAccademicoCorrente);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [esito, setEsito] = useState("");
  const [file, setFile] = useState<{ url: string; nome: string } | null>(null);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  useEffect(() => { setFile(null); setEsito(""); }, [modalita, anno, aperto]);
  const anni = anniAccademiciReport(dati, calcolaAnnoAccademicoCorrente());
  // Errori di dati storici non validi devono essere visibili, non bloccare il Planning.
  let report: ReturnType<typeof creaReportPlanning> | null = null;
  let erroreDati = "";
  if (aperto) {
    try { report = creaReportPlanning(dati, filtri, modalita, anno); }
    catch (e) { erroreDati = e instanceof Error ? e.message : "Impossibile preparare il report."; }
  }
  async function scarica() {
    if (!report || busy) return;
    setBusy(true); setErrore(""); setEsito(""); setFile(null);
    try {
      const { generaPdfPlanning } = await import("@/lib/pdf/scarica-planning");
      const url = URL.createObjectURL(await generaPdfPlanning(report));
      setFile({ url, nome: report.nomeFile });
      const link = document.createElement("a");
      link.href = url; link.download = report.nomeFile;
      document.body.appendChild(link); link.click(); link.remove();
      setEsito("PDF generato. Se il download non parte automaticamente, usa il link qui sotto.");
    } catch (e) {
      console.error("Esportazione PDF non riuscita", e instanceof Error ? e.message : "Errore PDF");
      setErrore("Non è stato possibile generare il PDF. Riprova; se il problema persiste, ricarica l'app.");
    } finally { setBusy(false); }
  }
  return <>
    <Button className={pulsante} onClick={() => { setAperto(true); setModalita("vista"); setAnno(calcolaAnnoAccademicoCorrente()); setErrore(""); setEsito(""); }}><FileDown size={16} />Esporta PDF</Button>
    <Dialog open={aperto} onOpenChange={(v) => !busy && setAperto(v)}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Esporta Planning in PDF</DialogTitle><DialogDescription>Scegli la vista filtrata oppure il riepilogo completo per anno accademico. Il PDF viene generato sul tuo dispositivo.</DialogDescription></DialogHeader>
      <fieldset className="grid gap-3" disabled={busy}><legend className="mb-2 text-sm font-medium">Contenuto del report</legend>
        <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${modalita === "vista" ? "border-cyan-700 bg-cyan-50/50" : ""}`}><input className="mt-1" type="radio" name="modalita-pdf" value="vista" checked={modalita === "vista"} onChange={() => { setModalita("vista"); setEsito(""); }} /><span><strong className="text-sm">Vista attuale</strong><span className="mt-1 block text-sm text-muted-foreground">Le stesse assegnazioni del Planning, con tutti i filtri applicati.</span></span></label>
        <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${modalita === "annuale" ? "border-cyan-700 bg-cyan-50/50" : ""}`}><input className="mt-1" type="radio" name="modalita-pdf" value="annuale" checked={modalita === "annuale"} onChange={() => { setModalita("annuale"); setEsito(""); }} /><span><strong className="text-sm">Anno accademico</strong><span className="mt-1 block text-sm text-muted-foreground">Riepilogo completo dal 1 novembre al 31 ottobre. Ignora i filtri della schermata; include tutti gli anni di corso.</span></span></label>
        {modalita === "annuale" && <label className="grid gap-2 text-sm font-medium">Anno accademico<select aria-label="Anno accademico del PDF" className="h-10 rounded-md border border-input bg-white px-3" value={anno} onChange={(e) => { setAnno(e.target.value); setEsito(""); }}>{anni.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>}
      </fieldset>
      {report && <div className="grid gap-2 rounded-lg bg-slate-50 p-4 text-sm"><p className="font-medium">{report.riferimento}</p><p>{report.criteri.join(" · ")}</p><p className="font-semibold">{report.studenti} studenti distinti · {report.righe.length} assegnazioni</p><p className="text-xs text-muted-foreground">{report.note}</p>{!report.righe.length && <p className="text-amber-800">Il PDF sarà vuoto di assegnazioni e riporterà i criteri selezionati.</p>}</div>}
      {(errore || erroreDati) && <p role="alert" className="text-sm text-red-700">{errore || erroreDati}</p>}
      {esito && <p role="status" className="text-sm text-emerald-800">{esito}</p>}
      {file && <a href={file.url} download={file.nome} className="text-sm font-medium text-cyan-800 underline">Scarica PDF: {file.nome}</a>}
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setAperto(false)}>Chiudi</Button><Button disabled={busy || !report} onClick={() => void scarica()}><Download size={16} />{busy ? "Generazione PDF…" : "Genera e scarica PDF"}</Button></div>
    </DialogContent></Dialog>
  </>;
}
