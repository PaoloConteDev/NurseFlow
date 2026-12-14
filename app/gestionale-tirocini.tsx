"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Building2,
  CalendarRange,
  Check,
  Clock3,
  GraduationCap,
  History,
  LayoutDashboard,
  Link2,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Toaster } from "@/components/ui/sonner";

import {
  coppieDemo,
  periodiDemo,
  repartiDemo,
  storicoDemo,
  studentiDemo,
} from "@/lib/rotazione/demo-data";
import {
  calcolaAnnoAccademicoCorrente,
  calcolaOccupazioneReparti,
  generaRotazione,
  studentiDellaCoppia,
  validaAssegnazione,
} from "@/lib/rotazione/motore";
import type {
  CoppiaStudenti,
  PropostaAssegnazione,
  Studente,
} from "@/lib/rotazione/types";

type Vista = "dashboard" | "studenti" | "coppie" | "reparti" | "rotazioni" | "storico";

const vociMenu: { id: Vista; etichetta: string; icona: typeof LayoutDashboard }[] = [
  { id: "dashboard", etichetta: "Dashboard", icona: LayoutDashboard },
  { id: "studenti", etichetta: "Studenti", icona: UsersRound },
  { id: "coppie", etichetta: "Coppie", icona: Link2 },
  { id: "reparti", etichetta: "Reparti", icona: Building2 },
  { id: "rotazioni", etichetta: "Rotazioni", icona: CalendarRange },
  { id: "storico", etichetta: "Storico", icona: History },
];

const titoli: Record<Vista, { titolo: string; descrizione: string }> = {
  dashboard: { titolo: "Buongiorno, Paolo", descrizione: "Ecco la situazione dei tirocini oggi." },
  studenti: { titolo: "Studenti", descrizione: "Anagrafica, stato e assegnazioni correnti." },
  coppie: { titolo: "Coppie", descrizione: "Associazioni attive e storico dei cambi." },
  reparti: { titolo: "Reparti", descrizione: "Capienza, accessibilità e occupazione." },
  rotazioni: { titolo: "Nuova rotazione", descrizione: "Genera e verifica la proposta prima del salvataggio." },
  storico: { titolo: "Storico", descrizione: "Rotazioni ufficiali e reparti frequentati." },
};

function nomeStudente(studente?: Studente) {
  return studente ? `${studente.nome} ${studente.cognome}` : "—";
}

function classeStato(stato: string) {
  if (["attiva", "valida", "Attivo", "OK"].includes(stato)) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (["bozza", "generata"].includes(stato)) return "bg-amber-50 text-amber-700 border-amber-200";
  if (["non_risolta", "Chiuso"].includes(stato)) return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export default function GestionaleTirocini() {
  const [vista, setVista] = useState<Vista>("dashboard");
  const [studenti, setStudenti] = useState(studentiDemo);
  const [coppie, setCoppie] = useState(coppieDemo);
  const [query, setQuery] = useState("");
  const [filtroAnno, setFiltroAnno] = useState("tutti");
  const [proposte, setProposte] = useState<PropostaAssegnazione[]>([]);
  const [confermato, setConfermato] = useState(false);
  const annoAccademico = calcolaAnnoAccademicoCorrente();
  const intestazione = titoli[vista];

  const studentiFiltrati = studenti.filter((studente) => {
    const testo = `${studente.nome} ${studente.cognome} ${studente.matricola}`.toLowerCase();
    return testo.includes(query.toLowerCase()) && (filtroAnno === "tutti" || studente.anno_corso === filtroAnno);
  });

  const proposteConDettagli = useMemo(
    () => proposte.map((proposta) => ({
      ...proposta,
      coppia: coppie.find((coppia) => coppia.id === proposta.coppia_id)!,
      reparto: repartiDemo.find((reparto) => reparto.id === proposta.reparto_id),
    })),
    [proposte, coppie],
  );

  const genera = () => {
    setConfermato(false);
    setProposte(generaRotazione({ coppie, studenti, reparti: repartiDemo, storico: storicoDemo }));
    toast.success("Proposta generata", { description: "Controlla le assegnazioni prima di confermare." });
  };

  const cambiaReparto = (coppiaId: string, repartoId: string) => {
    const coppia = coppie.find((voce) => voce.id === coppiaId)!;
    const reparto = repartiDemo.find((voce) => voce.id === repartoId)!;
    const occupazione = proposte.reduce(
      (totale, proposta) => totale + (proposta.coppia_id !== coppiaId && proposta.reparto_id === repartoId ? 2 : 0),
      0,
    );
    const esito = validaAssegnazione(coppia, reparto, studenti, coppie, storicoDemo, occupazione);
    setProposte((correnti) => correnti.map((proposta) =>
      proposta.coppia_id === coppiaId
        ? { ...proposta, reparto_id: repartoId, stato: esito.valida ? "valida" : "non_risolta", avvisi: esito.violazioni }
        : proposta,
    ));
  };

  const confermaRotazione = () => {
    setConfermato(true);
    toast.success("Rotazione salvata", { description: "Tutte le assegnazioni sono state confermate insieme." });
  };

  useEffect(() => {
    const contesto = document.modelContext;
    if (!contesto?.registerTool) return;
    const ciclo = new AbortController();
    const registra = async () => {
      await contesto.registerTool({
        name: "navigate_to_section",
        title: "Apri sezione gestionale",
        description: "Apre una sezione visibile del gestionale tirocini.",
        inputSchema: {
          type: "object",
          properties: { sezione: { type: "string", enum: vociMenu.map((voce) => voce.id) } },
          required: ["sezione"],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: false },
        execute(input) {
          const sezione = (input as { sezione?: string }).sezione;
          if (!vociMenu.some((voce) => voce.id === sezione)) throw new Error("Sezione non valida");
          setVista(sezione as Vista);
          return { sezione_aperta: sezione };
        },
      }, { signal: ciclo.signal });
      await contesto.registerTool({
        name: "stage_rotation_proposal",
        title: "Genera proposta di rotazione",
        description: "Genera e mostra una proposta non ancora confermata per tutte le coppie attive.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute() {
          const nuove = generaRotazione({ coppie, studenti, reparti: repartiDemo, storico: storicoDemo });
          setVista("rotazioni");
          setConfermato(false);
          setProposte(nuove);
          return { proposte: nuove.length, non_risolte: nuove.filter((voce) => voce.stato === "non_risolta").length };
        },
      }, { signal: ciclo.signal });
    };
    void registra().catch(() => undefined);
    return () => ciclo.abort();
  }, [coppie, studenti]);

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon" className="border-r-0">
        <SidebarHeader className="px-4 py-5">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-400 text-slate-950 shadow-[0_8px_24px_rgba(34,211,238,.22)]">
              <GraduationCap className="size-5" />
            </div>
            <div className="min-w-0 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-[15px] font-bold tracking-tight text-white">NurseFlow</p>
              <p className="truncate text-xs text-slate-400">Area amministrativa</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel className="text-[11px] font-semibold uppercase tracking-[.12em] text-slate-500">Gestione</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {vociMenu.map((voce) => (
                  <SidebarMenuItem key={voce.id}>
                    <SidebarMenuButton
                      isActive={vista === voce.id}
                      tooltip={voce.etichetta}
                      className="h-11 text-slate-300 hover:bg-white/8 hover:text-white data-[active=true]:bg-cyan-400/15 data-[active=true]:font-semibold data-[active=true]:text-cyan-300"
                      onClick={() => setVista(voce.id)}
                    >
                      <voce.icona className="size-4" />
                      <span>{voce.etichetta}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="p-3">
          <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/5 p-2.5 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-700 text-xs font-bold text-white">PR</div>
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-medium text-white">Paolo Rossi</p>
              <p className="truncate text-xs text-slate-400">Amministratore</p>
            </div>
            <MoreHorizontal className="size-4 text-slate-500 group-data-[collapsible=icon]:hidden" />
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="min-w-0 bg-[#f4f7fa]">
        <header className="sticky top-0 z-20 flex h-20 items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl sm:px-7">
          <SidebarTrigger className="-ml-1" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{intestazione.titolo}</h1>
            <p className="hidden truncate text-sm text-slate-500 sm:block">{intestazione.descrizione}</p>
          </div>
          <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 md:flex">
            <Clock3 className="size-4 text-cyan-600" />
            A.A. <strong className="text-slate-900">{annoAccademico}</strong>
          </div>
          <Button size="icon" variant="outline" aria-label="Notifiche" className="relative rounded-full">
            <Bell className="size-4" />
            <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-rose-500 ring-2 ring-white" />
          </Button>
        </header>

        <main className="mx-auto w-full max-w-[1500px] flex-1 p-4 sm:p-7">
          {vista === "dashboard" && (
            <Dashboard
              studenti={studenti}
              coppie={coppie}
              annoAccademico={annoAccademico}
              vaiA={setVista}
              avanzaStudenti={() => {
                setStudenti((correnti) => correnti.map((studente) => studente.ctrl_status === 1 ? studente : ({
                  ...studente,
                  anno_accademico: annoAccademico,
                  anno_corso: studente.anno_corso === "1" ? "2" : studente.anno_corso === "2" ? "3" : "X",
                })));
                toast.success("Avanzamento applicato", { description: "L'anagrafica è stata aggiornata dopo l'anteprima." });
              }}
            />
          )}
          {vista === "studenti" && (
            <StudentiView
              studenti={studentiFiltrati}
              query={query}
              setQuery={setQuery}
              filtroAnno={filtroAnno}
              setFiltroAnno={setFiltroAnno}
              aggiungi={(nuovo) => setStudenti((correnti) => [...correnti, nuovo])}
              coppie={coppie}
            />
          )}
          {vista === "coppie" && <CoppieView coppie={coppie} studenti={studenti} setCoppie={setCoppie} />}
          {vista === "reparti" && <RepartiView />}
          {vista === "rotazioni" && (
            <RotazioniView proposte={proposteConDettagli} studenti={studenti} genera={genera} cambiaReparto={cambiaReparto} conferma={confermaRotazione} confermato={confermato} />
          )}
          {vista === "storico" && <StoricoView studenti={studenti} coppie={coppie} />}
        </main>
      </SidebarInset>
      <Toaster position="bottom-right" richColors />
    </SidebarProvider>
  );
}

function Dashboard({ studenti, coppie, annoAccademico, vaiA, avanzaStudenti }: { studenti: Studente[]; coppie: CoppiaStudenti[]; annoAccademico: string; vaiA: (vista: Vista) => void; avanzaStudenti: () => void }) {
  const metriche = [
    { etichetta: "Studenti attivi", valore: studenti.filter((s) => s.ctrl_status === 0).length, dettaglio: "6 coppie attive", icona: UsersRound, colore: "text-cyan-700 bg-cyan-50" },
    { etichetta: "Reparti attivi", valore: repartiDemo.filter((r) => r.attivo).length, dettaglio: "24 posti totali", icona: Building2, colore: "text-indigo-700 bg-indigo-50" },
    { etichetta: "Coppie attive", valore: coppie.filter((c) => c.attiva).length, dettaglio: "Tutti abbinati", icona: Link2, colore: "text-emerald-700 bg-emerald-50" },
    { etichetta: "Da assegnare", valore: coppie.filter((c) => c.attiva).length, dettaglio: "Rotazione in bozza", icona: CalendarRange, colore: "text-amber-700 bg-amber-50" },
  ];
  const vecchioAnno = studenti.filter((s) => s.anno_accademico !== annoAccademico).length;

  return (
    <div className="space-y-6">
      {vecchioAnno > 0 ? <AvanzamentoDialog numero={vecchioAnno} onConferma={avanzaStudenti} /> : (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><Check className="size-4" /> Tutte le anagrafiche sono aggiornate all’anno accademico {annoAccademico}.</div>
      )}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metriche.map((metrica) => (
          <Card key={metrica.etichetta} className="border-slate-200/80 shadow-sm">
            <CardContent className="flex items-start justify-between p-5">
              <div><p className="text-sm font-medium text-slate-500">{metrica.etichetta}</p><p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{metrica.valore}</p><p className="mt-1 text-xs text-slate-500">{metrica.dettaglio}</p></div>
              <span className={`grid size-10 place-items-center rounded-xl ${metrica.colore}`}><metrica.icona className="size-5" /></span>
            </CardContent>
          </Card>
        ))}
      </section>
      <section className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <Card className="overflow-hidden border-slate-200/80 shadow-sm">
          <CardHeader className="flex-row items-center justify-between border-b border-slate-100">
            <div><CardTitle className="text-base">Occupazione reparti</CardTitle><p className="mt-1 text-sm text-slate-500">Ultima rotazione completata</p></div>
            <Button variant="outline" size="sm" onClick={() => vaiA("reparti")}>Vedi reparti</Button>
          </CardHeader>
          <CardContent className="space-y-5 p-5">
            {repartiDemo.slice(0, 5).map((reparto, indice) => {
              const occupati = [4, 2, 4, 2, 2][indice];
              return <div key={reparto.id}><div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium text-slate-700">{reparto.nome}</span><span className="tabular-nums text-slate-500">{occupati} / {reparto.capienza_massima ?? "senza limite"}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${reparto.capienza_massima === null ? 0 : (occupati / reparto.capienza_massima) * 100}%`, backgroundColor: reparto.colore }} /></div></div>;
            })}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card className="border-0 bg-slate-950 text-white shadow-xl shadow-slate-300/40">
            <CardContent className="p-6"><div className="mb-5 flex items-start justify-between"><span className="grid size-10 place-items-center rounded-xl bg-cyan-400 text-slate-950"><Sparkles className="size-5" /></span><Badge className="border-white/10 bg-white/10 text-white">In preparazione</Badge></div><h2 className="text-xl font-bold">Rotazione ottobre–dicembre</h2><p className="mt-2 text-sm leading-6 text-slate-300">Genera una proposta per tutte le coppie attive e verifica gli eventuali conflitti.</p><Button className="mt-5 w-full bg-cyan-400 text-slate-950 hover:bg-cyan-300" onClick={() => vaiA("rotazioni")}>Prepara rotazione</Button></CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm"><CardHeader><CardTitle className="text-base">Attività recente</CardTitle></CardHeader><CardContent className="space-y-4">{["Aggiornata capienza di Cardiologia", "Creata coppia Marino + Greco", "Chiusa rotazione aprile–giugno"].map((testo, i) => <div key={testo} className="flex gap-3"><span className={`mt-1.5 size-2 shrink-0 rounded-full ${i === 0 ? "bg-cyan-500" : "bg-slate-300"}`} /><div><p className="text-sm font-medium text-slate-700">{testo}</p><p className="text-xs text-slate-400">{i + 1} {i === 0 ? "ora" : "giorni"} fa</p></div></div>)}</CardContent></Card>
        </div>
      </section>
    </div>
  );
}

function AvanzamentoDialog({ numero, onConferma }: { numero: number; onConferma: () => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 sm:flex-row sm:items-center">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700"><AlertTriangle className="size-5" /></span>
      <div className="flex-1"><p className="font-semibold text-amber-950">Il nuovo anno accademico è iniziato</p><p className="text-sm text-amber-800">{numero} studenti attivi risultano ancora associati all’anno precedente.</p></div>
      <Dialog><DialogTrigger asChild><Button variant="outline" className="border-amber-300 bg-white text-amber-950">Gestisci avanzamento</Button></DialogTrigger><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>Anteprima avanzamento anno</DialogTitle><DialogDescription>La procedura aggiornerà solo gli studenti attivi. Nessuna modifica verrà applicata senza conferma.</DialogDescription></DialogHeader><div className="max-h-72 overflow-auto rounded-lg border"><Table><TableHeader><TableRow><TableHead>Studente</TableHead><TableHead>Anno accademico</TableHead><TableHead>Corso</TableHead></TableRow></TableHeader><TableBody>{studentiDemo.slice(0, 5).map((s) => <TableRow key={s.id}><TableCell className="font-medium">{nomeStudente(s)}</TableCell><TableCell>2025/2026 → 2026/2027</TableCell><TableCell>{s.anno_corso} → {s.anno_corso === "1" ? "2" : s.anno_corso === "2" ? "3" : "X"}</TableCell></TableRow>)}</TableBody></Table></div><DialogFooter showCloseButton><Button onClick={onConferma}>Conferma avanzamento</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

function StudentiView({ studenti, query, setQuery, filtroAnno, setFiltroAnno, aggiungi, coppie }: { studenti: Studente[]; query: string; setQuery: (v: string) => void; filtroAnno: string; setFiltroAnno: (v: string) => void; aggiungi: (s: Studente) => void; coppie: CoppiaStudenti[] }) {
  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardHeader className="gap-4 border-b border-slate-100 lg:flex-row lg:items-center lg:justify-between"><div className="flex flex-1 flex-col gap-3 sm:flex-row"><div className="relative max-w-md flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca nome o matricola" className="pl-9" /></div><Select value={filtroAnno} onValueChange={setFiltroAnno}><SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="tutti">Tutti gli anni</SelectItem><SelectItem value="1">1° anno</SelectItem><SelectItem value="2">2° anno</SelectItem><SelectItem value="3">3° anno</SelectItem><SelectItem value="X">Fuori corso</SelectItem></SelectContent></Select></div><NuovoStudenteDialog onSalva={aggiungi} /></CardHeader>
      <CardContent className="p-0"><Table><TableHeader><TableRow><TableHead className="pl-5">Studente</TableHead><TableHead>Matricola</TableHead><TableHead>Anno</TableHead><TableHead>Gruppo</TableHead><TableHead>Coppia</TableHead><TableHead>Stato</TableHead></TableRow></TableHeader><TableBody>{studenti.map((studente) => { const coppia = coppie.find((c) => c.attiva && (c.studente_1_id === studente.id || c.studente_2_id === studente.id)); const compagnoId = coppia?.studente_1_id === studente.id ? coppia.studente_2_id : coppia?.studente_1_id; const compagno = studentiDemo.find((s) => s.id === compagnoId); return <TableRow key={studente.id} className="cursor-pointer"><TableCell className="pl-5"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{studente.nome[0]}{studente.cognome[0]}</span><div><p className="font-semibold text-slate-800">{nomeStudente(studente)}</p><p className="text-xs text-slate-400">{studente.anno_accademico}</p></div></div></TableCell><TableCell className="text-slate-500">{studente.matricola}</TableCell><TableCell>{studente.anno_corso === "X" ? "Fuori corso" : `${studente.anno_corso}°`}</TableCell><TableCell>{studente.gruppo ?? "—"}</TableCell><TableCell>{compagno ? nomeStudente(compagno) : <span className="text-amber-700">Nessuna coppia</span>}</TableCell><TableCell><Badge variant="outline" className={classeStato(studente.ctrl_status === 0 ? "Attivo" : "Chiuso")}>{studente.ctrl_status === 0 ? "Attivo" : "Chiuso"}</Badge></TableCell></TableRow>; })}</TableBody></Table></CardContent>
    </Card>
  );
}

function NuovoStudenteDialog({ onSalva }: { onSalva: (s: Studente) => void }) {
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [anno, setAnno] = useState<Studente["anno_corso"]>("1");
  const [gruppo, setGruppo] = useState<"A" | "B">("A");
  const salva = () => {
    if (!nome || !cognome) return;
    onSalva({ id: crypto.randomUUID(), nome, cognome, matricola: `INF-${String(Date.now()).slice(-4)}`, anno_accademico: calcolaAnnoAccademicoCorrente(), anno_corso: anno, gruppo: anno === "X" ? null : gruppo, ctrl_status: 0 });
    setAperto(false); setNome(""); setCognome(""); toast.success("Studente aggiunto");
  };
  return <Dialog open={aperto} onOpenChange={setAperto}><DialogTrigger asChild><Button><Plus className="size-4" />Nuovo studente</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Nuovo studente</DialogTitle><DialogDescription>Inserisci i dati principali. Potrai completare l’anagrafica in seguito.</DialogDescription></DialogHeader><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="nome">Nome</Label><Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="cognome">Cognome</Label><Input id="cognome" value={cognome} onChange={(e) => setCognome(e.target.value)} /></div><div className="space-y-2"><Label>Anno di corso</Label><Select value={anno} onValueChange={(v) => setAnno(v as Studente["anno_corso"])}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="1">1° anno</SelectItem><SelectItem value="2">2° anno</SelectItem><SelectItem value="3">3° anno</SelectItem><SelectItem value="X">Fuori corso</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>Gruppo</Label><Select value={gruppo} onValueChange={(v) => setGruppo(v as "A" | "B")} disabled={anno === "X"}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="A">Gruppo A</SelectItem><SelectItem value="B">Gruppo B</SelectItem></SelectContent></Select></div></div><DialogFooter showCloseButton><Button onClick={salva} disabled={!nome || !cognome}>Salva studente</Button></DialogFooter></DialogContent></Dialog>;
}

function CoppieView({ coppie, studenti, setCoppie }: { coppie: CoppiaStudenti[]; studenti: Studente[]; setCoppie: React.Dispatch<React.SetStateAction<CoppiaStudenti[]>> }) {
  return <div className="space-y-5"><div className="flex items-center justify-between"><p className="text-sm text-slate-500">{coppie.filter((c) => c.attiva).length} coppie attive</p><NuovaCoppiaDialog coppie={coppie} studenti={studenti} onSalva={(nuova) => setCoppie((correnti) => [...correnti, nuova])} /></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{coppie.map((coppia) => { const membri = studentiDellaCoppia(coppia, studenti); return <Card key={coppia.id} className="border-slate-200/80 shadow-sm"><CardContent className="p-5"><div className="mb-5 flex items-center justify-between"><Badge variant="outline" className={classeStato(coppia.attiva ? "attiva" : "completata")}>{coppia.attiva ? "Attiva" : "Terminata"}</Badge><Button size="icon" variant="ghost" aria-label="Azioni coppia"><MoreHorizontal className="size-4" /></Button></div><div className="flex items-center gap-3"><div className="-space-x-2 flex">{membri.map((s) => <span key={s.id} className="grid size-11 place-items-center rounded-full border-2 border-white bg-slate-100 text-xs font-bold text-slate-600">{s.nome[0]}{s.cognome[0]}</span>)}</div><div className="min-w-0"><p className="truncate font-bold text-slate-900">{membri.map(nomeStudente).join(" + ")}</p><p className="text-sm text-slate-500">{membri[0]?.anno_corso === "X" ? "Fuori corso" : `${membri[0]?.anno_corso}° anno`} · Gruppo {membri[0]?.gruppo ?? "—"}</p></div></div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm"><div><p className="text-xs text-slate-400">Creata il</p><p className="font-medium">10 set 2026</p></div><div><p className="text-xs text-slate-400">Rotazioni insieme</p><p className="font-medium">2 completate</p></div></div><Button variant="outline" className="mt-4 w-full" onClick={() => { setCoppie((correnti) => correnti.map((c) => c.id === coppia.id ? { ...c, attiva: false, data_fine: "2026-10-01" } : c)); toast.success("Coppia terminata", { description: "Lo storico è stato conservato." }); }}>Termina coppia</Button></CardContent></Card>; })}</div></div>;
}

function NuovaCoppiaDialog({ coppie, studenti, onSalva }: { coppie: CoppiaStudenti[]; studenti: Studente[]; onSalva: (coppia: CoppiaStudenti) => void }) {
  const [aperto, setAperto] = useState(false);
  const [primo, setPrimo] = useState("");
  const [secondo, setSecondo] = useState("");
  const occupati = new Set(coppie.filter((c) => c.attiva).flatMap((c) => [c.studente_1_id, c.studente_2_id]));
  const liberi = studenti.filter((s) => s.ctrl_status === 0 && !occupati.has(s.id));
  const s1 = studenti.find((s) => s.id === primo);
  const s2 = studenti.find((s) => s.id === secondo);
  const discordanti = s1 && s2 && (s1.anno_corso !== s2.anno_corso || s1.gruppo !== s2.gruppo);
  const salva = () => {
    if (!primo || !secondo || primo === secondo) return;
    onSalva({ id: crypto.randomUUID(), studente_1_id: primo, studente_2_id: secondo, attiva: true, data_creazione: "2026-10-01", data_fine: null });
    setAperto(false); setPrimo(""); setSecondo(""); toast.success("Nuova coppia creata");
  };
  return <Dialog open={aperto} onOpenChange={setAperto}><DialogTrigger asChild><Button><Plus className="size-4" />Nuova coppia</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Crea una coppia</DialogTitle><DialogDescription>Sono disponibili soltanto gli studenti attivi che non appartengono già a una coppia.</DialogDescription></DialogHeader>{liberi.length < 2 ? <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Al momento non ci sono due studenti liberi. Termina una coppia esistente o aggiungi nuovi studenti.</div> : <div className="space-y-4"><div className="space-y-2"><Label>Studente 1</Label><Select value={primo} onValueChange={setPrimo}><SelectTrigger className="w-full"><SelectValue placeholder="Seleziona studente" /></SelectTrigger><SelectContent>{liberi.filter((s) => s.id !== secondo).map((s) => <SelectItem key={s.id} value={s.id}>{nomeStudente(s)}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Studente 2</Label><Select value={secondo} onValueChange={setSecondo}><SelectTrigger className="w-full"><SelectValue placeholder="Seleziona studente" /></SelectTrigger><SelectContent>{liberi.filter((s) => s.id !== primo).map((s) => <SelectItem key={s.id} value={s.id}>{nomeStudente(s)}</SelectItem>)}</SelectContent></Select></div>{discordanti && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Attenzione: i due studenti appartengono ad anni o gruppi diversi.</p>}</div>}<DialogFooter showCloseButton>{liberi.length >= 2 && <Button onClick={salva} disabled={!primo || !secondo}>Crea coppia</Button>}</DialogFooter></DialogContent></Dialog>;
}

function RepartiView() {
  const occupazione = calcolaOccupazioneReparti(repartiDemo, storicoDemo.filter((a) => a.periodo_rotazione_id === "p2"));
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{repartiDemo.map((reparto) => { const usati = occupazione.get(reparto.id) ?? 0; return <Card key={reparto.id} className="overflow-hidden border-slate-200/80 shadow-sm"><div className="h-1.5" style={{ backgroundColor: reparto.colore }} /><CardContent className="p-5"><div className="flex items-start justify-between"><div><p className="font-bold text-slate-900">{reparto.nome}</p><p className="mt-1 text-sm text-slate-500">Accessibile dal {reparto.anno_minimo_accesso}° anno</p></div><Badge variant="outline" className={classeStato("Attivo")}>Attivo</Badge></div><div className="my-5 rounded-xl bg-slate-50 p-4"><div className="mb-2 flex justify-between text-sm"><span className="text-slate-500">Occupazione</span><strong>{usati} / {reparto.capienza_massima ?? "senza limite"}</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full" style={{ width: `${reparto.capienza_massima === null ? 0 : (usati / reparto.capienza_massima) * 100}%`, backgroundColor: reparto.colore }} /></div></div><div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => toast.info("Dettaglio reparto aperto")}>Vedi studenti</Button><Button size="icon" variant="outline" aria-label="Altre azioni"><MoreHorizontal className="size-4" /></Button></div></CardContent></Card>; })}</div>;
}

function RotazioniView({ proposte, studenti, genera, cambiaReparto, conferma, confermato }: { proposte: (PropostaAssegnazione & { coppia: CoppiaStudenti; reparto?: typeof repartiDemo[number] })[]; studenti: Studente[]; genera: () => void; cambiaReparto: (c: string, r: string) => void; conferma: () => void; confermato: boolean }) {
  const nonRisolte = proposte.filter((p) => p.stato === "non_risolta").length;
  return <div className="space-y-6"><Card className="border-slate-200/80 shadow-sm"><CardContent className="p-5"><div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]"><div><Label>Periodo</Label><Input className="mt-2" value="Ottobre – Dicembre 2026" readOnly /></div><div><Label>Coppie incluse</Label><Input className="mt-2" value="Tutte le 6 coppie attive" readOnly /></div><div className="flex items-end"><Button size="lg" onClick={genera} className="w-full bg-cyan-500 text-slate-950 hover:bg-cyan-400"><Sparkles className="size-4" />Genera proposta</Button></div></div></CardContent></Card>
    {proposte.length === 0 ? <div className="grid min-h-80 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><div><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-cyan-50 text-cyan-700"><CalendarRange className="size-7" /></span><h2 className="mt-4 text-lg font-bold">Pronta per essere generata</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Il sistema assegnerà prima le coppie con meno alternative, senza violare accessibilità, storico e capienza.</p></div></div> : <Card className="overflow-hidden border-slate-200/80 shadow-sm"><CardHeader className="flex-row items-center justify-between border-b border-slate-100"><div><CardTitle className="text-base">Anteprima assegnazioni</CardTitle><p className="mt-1 text-sm text-slate-500">{proposte.length - nonRisolte} valide · {nonRisolte} con warning</p></div><Badge variant="outline" className={nonRisolte ? classeStato("bozza") : classeStato("OK")}>{confermato ? "Confermata" : "Da verificare"}</Badge></CardHeader><CardContent className="p-0"><Table><TableHeader><TableRow><TableHead className="pl-5">Coppia</TableHead><TableHead>Anno / gruppo</TableHead><TableHead>Reparto proposto</TableHead><TableHead>Stato</TableHead></TableRow></TableHeader><TableBody>{proposte.map((proposta) => { const membri = studentiDellaCoppia(proposta.coppia, studenti); return <TableRow key={proposta.coppia_id}><TableCell className="pl-5"><p className="font-semibold text-slate-800">{membri.map(nomeStudente).join(" + ")}</p></TableCell><TableCell>{membri[0]?.anno_corso}° · {membri[0]?.gruppo ? `Gruppo ${membri[0].gruppo}` : "Nessun gruppo"}</TableCell><TableCell><Select value={proposta.reparto_id ?? undefined} onValueChange={(v) => cambiaReparto(proposta.coppia_id, v)}><SelectTrigger className="w-56"><SelectValue placeholder="Scegli reparto" /></SelectTrigger><SelectContent>{repartiDemo.map((r) => <SelectItem key={r.id} value={r.id}>{r.nome}</SelectItem>)}</SelectContent></Select>{proposta.avvisi.length > 0 && <p className="mt-1 max-w-64 whitespace-normal text-xs text-rose-600">{proposta.avvisi.join(" · ")}</p>}</TableCell><TableCell><Badge variant="outline" className={classeStato(proposta.stato)}>{proposta.stato === "valida" ? "OK" : "Da risolvere"}</Badge></TableCell></TableRow>; })}</TableBody></Table><div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-slate-500">Le modifiche manuali non alterano le rotazioni già confermate.</p>{nonRisolte > 0 && !confermato ? <AlertDialog><AlertDialogTrigger asChild><Button>Conferma con forzature</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confermare le assegnazioni non conformi?</AlertDialogTitle><AlertDialogDescription>Questa rotazione contiene {nonRisolte} assegnazione con regole forzate. Le violazioni saranno registrate come assegnazioni manuali e resteranno visibili nello storico.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Annulla</AlertDialogCancel><AlertDialogAction onClick={conferma}>Conferma comunque</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog> : <Button onClick={conferma} disabled={confermato}>{confermato ? <Check className="size-4" /> : null}{confermato ? "Rotazione confermata" : "Conferma rotazione"}</Button>}</div></CardContent></Card>}
  </div>;
}

function StoricoView({ studenti, coppie }: { studenti: Studente[]; coppie: CoppiaStudenti[] }) {
  return <div className="space-y-5">{periodiDemo.slice(0, 2).map((periodo) => <Card key={periodo.id} className="border-slate-200/80 shadow-sm"><CardHeader className="flex-row items-center justify-between border-b border-slate-100"><div><CardTitle className="text-base">{periodo.nome}</CardTitle><p className="mt-1 text-sm text-slate-500">6 coppie · 12 studenti</p></div><Badge variant="outline" className={classeStato(periodo.stato)}>{periodo.stato}</Badge></CardHeader><CardContent className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">{storicoDemo.filter((a) => a.periodo_rotazione_id === periodo.id).map((assegnazione) => { const coppia = coppie.find((c) => c.id === assegnazione.coppia_id)!; const reparto = repartiDemo.find((r) => r.id === assegnazione.reparto_id)!; const membri = studentiDellaCoppia(coppia, studenti); return <div key={assegnazione.id} className="rounded-xl border border-slate-200 p-4"><div className="mb-3 flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: reparto.colore }} /><p className="font-semibold text-slate-800">{reparto.nome}</p></div><p className="text-sm text-slate-600">{membri.map(nomeStudente).join(" + ")}</p></div>; })}</CardContent></Card>)}</div>;
}
