"use client";

import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { creaElencoReparti, type OrdineElencoReparti } from "@/lib/pdf/elenco-reparti-document";
import type { Reparto } from "@/lib/rotazione/types";
import { pulsanteSecondario } from "./interfaccia";

export default function StampaElencoReparti({ reparti }: { reparti: Reparto[] }) {
  const [aperto, setAperto] = useState(false);
  const [ordine, setOrdine] = useState<OrdineElencoReparti>("anno");
  const [includiInattivi, setIncludiInattivi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const [file, setFile] = useState<{ url: string; nome: string } | null>(null);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const elenco = aperto ? creaElencoReparti(reparti, ordine, includiInattivi) : null;
  function pulisci() { setFile(null); setErrore(""); }
  async function scarica() {
    if (!elenco || busy) return;
    setBusy(true); pulisci();
    try {
      const { generaPdfElencoReparti } = await import("@/lib/pdf/scarica-elenco-reparti");
      const url = URL.createObjectURL(await generaPdfElencoReparti(elenco));
      setFile({ url, nome: elenco.nomeFile });
      const link = document.createElement("a");
      link.href = url; link.download = elenco.nomeFile;
      document.body.appendChild(link); link.click(); link.remove();
    } catch {
      setErrore("Non è stato possibile generare il PDF. Riprova.");
    } finally { setBusy(false); }
  }
  return <>
    <Button variant="outline" className={pulsanteSecondario} onClick={() => { pulisci(); setAperto(true); }}><FileText size={16} />PDF reparti</Button>
    <Dialog open={aperto} onOpenChange={(v) => !busy && setAperto(v)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Elenco dei reparti</DialogTitle><DialogDescription>Il PDF elenca i reparti con la capienza massima di tirocinanti. I reparti senza limite sono indicati come «Senza limite».</DialogDescription></DialogHeader>
        <fieldset disabled={busy} className="grid gap-3">
          <legend className="mb-2 text-sm font-medium">Ordine</legend>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="ordine-reparti" checked={ordine === "anno"} onChange={() => { setOrdine("anno"); pulisci(); }} />Per anno da cui sono disponibili (1°, 2°, 3° anno), poi alfabetico</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="ordine-reparti" checked={ordine === "alfabetico"} onChange={() => { setOrdine("alfabetico"); pulisci(); }} />In ordine alfabetico</label>
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={includiInattivi} onChange={(e) => { setIncludiInattivi(e.target.checked); pulisci(); }} />Includi i reparti non attivi</label>
        </fieldset>
        {elenco && <p role="status" className="rounded-lg bg-slate-50 p-4 text-sm font-semibold">{elenco.totale} {elenco.totale === 1 ? "reparto" : "reparti"} nel PDF</p>}
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        {file && <p role="status" className="text-sm text-emerald-800">PDF generato. <a href={file.url} download={file.nome} className="font-medium underline">Scarica nuovamente il PDF</a></p>}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setAperto(false)}>Chiudi</Button><Button disabled={busy || !elenco?.totale} onClick={() => void scarica()}><Download size={16} />{busy ? "Generazione PDF…" : "Genera e scarica PDF"}</Button></div>
      </DialogContent>
    </Dialog>
  </>;
}
