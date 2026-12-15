"use client";

import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { Activity, BookOpen, Building2, CalendarDays, CalendarOff, ClipboardClock, FileCheck2, GraduationCap, Hospital, LayoutDashboard, LogOut, NotebookPen, Plus, RefreshCw, Users, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { recuperaClientSupabase } from "@/lib/supabase";
import { chiudiStudente, confermaRotazione, creaCoppia, creaPeriodo, descriviErrore, modificaCoppia, recuperaDatiGestionale, recuperaProfilo, salvaRepartiFrequentati, salvaReparto, salvaStudente, terminaCoppia } from "@/lib/dati-gestionale";
import { aggiornaCorsiStudenti, calcolaAnnoCorsoDaImmatricolazione, calcolaAnnoAccademicoCorrente, contestoPeriodo, dataOggiRoma, generaRotazione, rivalidaProposte, studentiDellaCoppia, studentiDisponibiliPerCoppia } from "@/lib/rotazione/motore";
import PresenzeStudenti from "./presenze-studenti";
import StampaRiassuntoStudenti from "./stampa-riassunto-studenti";
import Utenze from "./utenze";
import Corsi from "./corsi";
import LogOperazioni from "./log-operazioni";
import FestivitaAnagrafica from "./festivita";
import { Switch } from "@/components/ui/switch";
import { puoAmministrare, puoModificare } from "@/lib/permessi";
import { filtraCoppie, idsStudentiCoppia, ordinaCoppiePerAnnoECanale } from "@/lib/rotazione/coppie";
import type { DatiGestionale, Profilo, PropostaAssegnazione, Reparto, Studente } from "@/lib/rotazione/types";

const vuoti: DatiGestionale = { studenti: [], coppie: [], reparti: [], periodi: [], assegnazioni: [], reparti_frequentati: [] };
const sezioni = [
  { id: "dashboard", nome: "Panoramica", icona: LayoutDashboard },
  { id: "presenze", nome: "Planning", icona: CalendarDays },
  { id: "studenti", nome: "Studenti", icona: Users },
  { id: "coppie", nome: "Coppie", icona: UsersRound },
  { id: "reparti", nome: "Reparti", icona: Hospital },
  { id: "rotazioni", nome: "Turnazioni", icona: NotebookPen },
  { id: "utenze", nome: "Utenze", icona: Users },
  { id: "log", nome: "Log", icona: ClipboardClock },
  { id: "didattica", nome: "Didattica", icona: BookOpen },
  { id: "festivita", nome: "Festività", icona: CalendarOff },
];
const aree = [
  { id: "corsi", nome: "Corsi", icona: BookOpen, sezione: "corsi", descrizione: "Calendario delle lezioni e piano di studi per anno accademico e canale." },
  { id: "esami", nome: "Esami", icona: FileCheck2, sezione: "esami", descrizione: "Area dedicata agli appelli e alle prenotazioni degli esami." },
  { id: "tirocinio", nome: "Tirocinio", icona: Hospital, sezione: "dashboard", descrizione: "Planning, coppie di studenti e turnazioni nei reparti." },
  { id: "anagrafica", nome: "Anagrafica", icona: Users, sezione: "studenti", descrizione: "Studenti, reparti, didattica, festività, utenze e registro delle operazioni." },
];
const sezioniAnagrafica = ["studenti", "reparti", "didattica", "festivita", "utenze", "log"];
const nome = (s?: Studente) => s ? `${s.cognome} ${s.nome}` : "Studente non disponibile";
const formattaData = (d: string) => d.split("-").reverse().join("/");

function Scelta({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`h-10 rounded-md border border-input bg-white px-3 text-sm shadow-xs ${props.className ?? ""}`}>{children}</select>;
}
function Campo({ titolo, children }: { titolo: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium">{titolo}{children}</label>;
}
function Pannello({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border bg-white p-5 shadow-xs">{children}</div>;
}
function Vuoto({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>;
}
function Finestra({ titolo, descrizione, children, chiudi }: { titolo: string; descrizione: string; children: ReactNode; chiudi: () => void }) {
  return <Dialog open onOpenChange={(aperta) => !aperta && chiudi()}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{titolo}</DialogTitle><DialogDescription>{descrizione}</DialogDescription></DialogHeader>{children}</DialogContent></Dialog>;
}

export default function GestionaleConnesso() {
  const [sessione, setSessione] = useState<Session | null>(null);
  const [attesa, setAttesa] = useState(true);
  const [errore, setErrore] = useState("");
  useEffect(() => {
    let corrente = true;
    let disiscrivi: (() => void) | undefined;
    Promise.resolve().then(() => {
      if (!corrente) return;
      const client = recuperaClientSupabase();
      const { data: { subscription } } = client.auth.onAuthStateChange((_evento, sessione) => {
        if (corrente) { setSessione(sessione); setAttesa(false); }
      });
      disiscrivi = () => subscription.unsubscribe();
      return client.auth.getSession();
    }).then((risultato) => {
      if (!corrente || !risultato) return;
      if (risultato.error) setErrore(descriviErrore(risultato.error));
      setSessione(risultato.data.session); setAttesa(false);
    }).catch((e) => { if (corrente) { setErrore(descriviErrore(e)); setAttesa(false); } });
    return () => { corrente = false; disiscrivi?.(); };
  }, []);
  if (attesa) return <div className="grid min-h-screen place-items-center">Caricamento della sessione…</div>;
  if (!sessione) return <Accesso erroreConfigurazione={errore} />;
  return <Gestionale key={sessione.user.id} sessione={sessione} />;
}

function Accesso({ erroreConfigurazione }: { erroreConfigurazione: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState(erroreConfigurazione);
  const [attesa, setAttesa] = useState(false);
  async function accedi(e: FormEvent) {
    e.preventDefault(); setAttesa(true); setErrore("");
    try {
      const { error } = await recuperaClientSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } catch (e) { setErrore(descriviErrore(e)); }
    finally { setAttesa(false); }
  }
  return <main className="grid min-h-screen place-items-center bg-slate-100 p-5"><section className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm">
    <div className="mb-7 flex items-center gap-3"><div className="rounded-xl bg-cyan-100 p-3 text-cyan-800"><GraduationCap /></div><div><h1 className="text-xl font-bold">NurseFlow</h1><p className="text-sm text-muted-foreground">Corsi, esami e tirocini infermieristici</p></div></div>
    <h2 className="text-lg font-semibold">Accesso a NurseFlow</h2><p className="mb-6 mt-2 text-sm text-muted-foreground">Usa l’account assegnato dall’amministratore. Non è prevista una registrazione pubblica.</p>
    <form onSubmit={accedi} className="grid gap-4"><Campo titolo="Email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo><Campo titolo="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Campo>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}<Button disabled={attesa}>{attesa ? "Accesso in corso…" : "Accedi"}</Button>
    </form><p className="mt-6 text-xs text-muted-foreground">I dati vengono letti e salvati nel database Supabase, senza dati dimostrativi.</p>
  </section></main>;
}

function Gestionale({ sessione }: { sessione: Session }) {
  const [datiSalvati, setDati] = useState<DatiGestionale>(vuoti);
  const [profilo, setProfilo] = useState<Profilo | null>(null);
  const puoScrivere = puoModificare(profilo);
  const amministratore = puoAmministrare(profilo);
  const [caricamento, setCaricamento] = useState(true);
  const [busy, setBusy] = useState(false);
  const [messaggio, setMessaggio] = useState<{ testo: string; errore: boolean } | null>(null);
  const [sezione, setSezione] = useState("home");
  const area = sezione === "home" ? "home" : sezione === "corsi" || sezione === "esami" ? sezione : sezioniAnagrafica.includes(sezione) ? "anagrafica" : "tirocinio";
  const [dataCorrente, setDataCorrente] = useState(() => new Date());
  const annoCorrente = calcolaAnnoAccademicoCorrente(dataCorrente);
  const oggi = dataOggiRoma(dataCorrente);
  const dati = { ...datiSalvati, studenti: aggiornaCorsiStudenti(datiSalvati.studenti, dataCorrente) };
  const [ricerca, setRicerca] = useState("");
  const [filtroAnno, setFiltroAnno] = useState("tutti");
  const [filtroCorso, setFiltroCorso] = useState("tutti");
  const [filtroCanale, setFiltroCanale] = useState("tutti");
  const [filtroRepartiPregressi, setFiltroRepartiPregressi] = useState("tutti");
  const [chiusi, setChiusi] = useState(false);
  const [coppieStoriche, setCoppieStoriche] = useState(false);
  const [ricercaCoppie, setRicercaCoppie] = useState("");
  const [soloCoppieOrfane, setSoloCoppieOrfane] = useState(false);
  const [ricercaReparti, setRicercaReparti] = useState("");
  const [filtroAnnoReparti, setFiltroAnnoReparti] = useState("tutti");
  const [visualizzazionePerAnno, setVisualizzazionePerAnno] = useState(false);
  const [ricercaComponenti, setRicercaComponenti] = useState("");
  const [formStudente, setFormStudente] = useState<Partial<Studente> | null>(null);
  const [formReparto, setFormReparto] = useState<Partial<Reparto> | null>(null);
  const [formCoppia, setFormCoppia] = useState<{ id?: string; studentiIds: string[] } | null>(null);
  const [formPeriodo, setFormPeriodo] = useState<{ nome: string; data_inizio: string; data_fine: string; dividi_canali: boolean } | null>(null);
  const [formRepartiFrequentati, setFormRepartiFrequentati] = useState<{ studente: Studente; repartoIds: string[] } | null>(null);
  const [dettaglio, setDettaglio] = useState<Studente | null>(null);
  const [periodoId, setPeriodoId] = useState("");
  const [proposte, setProposte] = useState<PropostaAssegnazione[]>([]);
  const [forzatura, setForzatura] = useState<{ proposte: PropostaAssegnazione[]; avvisi: string[] } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [conferma, setConferma] = useState<{ titolo: string; descrizione: string; azione: () => Promise<void> } | null>(null);
  const studentiAttivi = dati.studenti.filter((s) => s.ctrl_status === 0);
  const correnti = studentiAttivi;
  const coppieAttive = dati.coppie.filter((c) => c.attiva);
  const coppieVisibili = ordinaCoppiePerAnnoECanale(filtraCoppie(dati.coppie, dati.studenti, ricercaCoppie, coppieStoriche, soloCoppieOrfane), dati.studenti);
  const liberi = studentiDisponibiliPerCoppia(dati.studenti, dati.coppie);
  const coppiaInModifica = formCoppia?.id ? dati.coppie.find((c) => c.id === formCoppia.id) : null;
  const idsCoppiaInModifica = new Set(coppiaInModifica ? idsStudentiCoppia(coppiaInModifica) : []);
  const idsLiberi = new Set(liberi.map((s) => s.id));
  const studentiSelezionabiliCoppia = dati.studenti.filter((s) => s.ctrl_status === 0 && (idsLiberi.has(s.id) || idsCoppiaInModifica.has(s.id)));
  const conteggiRepartiPregressi = new Map<string, number>();
  for (const voce of dati.reparti_frequentati) conteggiRepartiPregressi.set(voce.studente_id, (conteggiRepartiPregressi.get(voce.studente_id) ?? 0) + 1);
  const numeriRepartiPregressi = [...new Set(dati.studenti.map((s) => conteggiRepartiPregressi.get(s.id) ?? 0))].sort((a, b) => a - b);
  const periodo = dati.periodi.find((p) => p.id === periodoId);
  const visibili = dati.studenti.filter((s) => (chiusi || s.ctrl_status === 0) && (filtroAnno === "tutti" || s.anno_accademico === filtroAnno) && (filtroCorso === "tutti" || s.anno_corso === filtroCorso) && (filtroCanale === "tutti" || s.gruppo === filtroCanale) && (sezione !== "studenti" || filtroRepartiPregressi === "tutti" || (conteggiRepartiPregressi.get(s.id) ?? 0) === Number(filtroRepartiPregressi)) && `${nome(s)} ${s.matricola ?? ""}`.toLowerCase().includes(ricerca.toLowerCase()));
  const repartiVisibili = dati.reparti
    .filter((r) => r.nome.toLocaleLowerCase("it").includes(ricercaReparti.trim().toLocaleLowerCase("it")) && (filtroAnnoReparti === "tutti" || r.anno_minimo_accesso === Number(filtroAnnoReparti)))
    .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  const coppieSelezionate = coppieAttive.filter((c) => studentiDellaCoppia(c, dati.studenti).every((s) => visibili.some((v) => v.id === s.id)));
  const proposteValide = periodo ? rivalidaProposte(dati, periodo, proposte) : [];
  let corsoForm = "";
  let erroreImmatricolazione = "";
  if (formStudente) {
    try { corsoForm = calcolaAnnoCorsoDaImmatricolazione(formStudente.anno_accademico ?? "", dataCorrente); }
    catch (e) { erroreImmatricolazione = descriviErrore(e); }
  }

  useEffect(() => { const timer = setInterval(() => setDataCorrente(new Date()), 60_000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    let corrente = true;
    Promise.all([recuperaProfilo(sessione.user.id), recuperaDatiGestionale()]).then(([p, d]) => {
      if (corrente) { setProfilo(p); setDati(d); setPeriodoId(d.periodi.find((p) => p.stato === "bozza")?.id ?? d.periodi[0]?.id ?? ""); }
    }).catch((e) => { if (corrente) setMessaggio({ testo: descriviErrore(e), errore: true }); }).finally(() => { if (corrente) setCaricamento(false); });
    return () => { corrente = false; };
  }, [sessione.user.id]);

  async function ricarica() {
    setBusy(true);
    try { const p = await recuperaProfilo(sessione.user.id); setProfilo(p); if (!puoAmministrare(p) && sezioniAnagrafica.includes(sezione)) setSezione("home"); setFormStudente(null); setFormCoppia(null); setFormReparto(null); setFormPeriodo(null); setFormRepartiFrequentati(null); setForzatura(null); setConferma(null); setProposte([]); const d = await recuperaDatiGestionale(); setDati(d); setMessaggio(null); }
    catch (e) { setProfilo(null); setDati(vuoti); setDettaglio(null); setMessaggio({ testo: descriviErrore(e), errore: true }); }
    finally { setBusy(false); }
  }
  async function esegui(azione: () => Promise<unknown>, successo: string, dopo?: () => void) {
    if (busy || !puoScrivere) return;
    setBusy(true); setMessaggio(null);
    try {
      await azione(); dopo?.(); setConferma(null); setProposte([]);
      setMessaggio({ testo: successo, errore: false });
      try { setDati(await recuperaDatiGestionale()); }
      catch (e) { setMessaggio({ testo: `Operazione salvata. Aggiornamento della schermata non riuscito: ${descriviErrore(e)} Premi Ricarica prima di continuare.`, errore: true }); }
    } catch (e) { setMessaggio({ testo: descriviErrore(e), errore: true }); }
    finally { setBusy(false); }
  }
  async function esci() {
    try { const { error } = await recuperaClientSupabase().auth.signOut(); if (error) throw error; }
    catch (e) { setMessaggio({ testo: descriviErrore(e), errore: true }); }
  }
  function chiedi(titolo: string, descrizione: string, azione: () => Promise<void>) { if (puoScrivere) setConferma({ titolo, descrizione, azione }); }
  function nuovoStudente() { if (!amministratore) return; setFormStudente({ nome: "", cognome: "", matricola: null, anno_accademico: annoCorrente, gruppo: "A", ctrl_status: 0, note: "" }); }
  function gestisciRepartiFrequentati(studente: Studente) {
    if (!amministratore) return;
    setFormRepartiFrequentati({ studente, repartoIds: dati.reparti_frequentati.filter((voce) => voce.studente_id === studente.id).map((voce) => voce.reparto_id) });
  }
  function nuovaRotazione() {
    if (!puoScrivere || !periodo || periodo.stato !== "bozza") return;
    const contesto = contestoPeriodo(dati, periodo);
    setProposte(generaRotazione({ coppie: dati.coppie, studenti: contesto.studenti, reparti: dati.reparti, storico: contesto.storico, repartiFrequentati: contesto.repartiFrequentati, occupazioneIniziale: contesto.occupazione, dividiCanali: contesto.dividiCanali, occupazioneCanaliIniziale: contesto.occupazioneCanali, coppieSelezionate: coppieSelezionate.map((c) => c.id) }));
    setMessaggio({ testo: `${coppieSelezionate.length} unità elaborate, incluse le eventuali coppie orfane. È un’anteprima non ancora salvata. Gli studenti senza coppia non vengono assegnati automaticamente.`, errore: false });
  }
  function modificaProposta(coppiaId: string, repartoId: string) {
    if (!puoScrivere || !periodo) return;
    const nuove = rivalidaProposte(dati, periodo, proposte.map((p) => p.coppia_id === coppiaId ? { ...p, reparto_id: repartoId || null, tipo_assegnazione: "manuale", forzatura_regole: false, motivo_forzatura: undefined } : p));
    setProposte(nuove);
  }
  function svuotaProposte() {
    if (!puoScrivere || busy) return;
    setForzatura(null);
    setMotivo("");
    setProposte((correnti) => correnti.map((proposta) => ({
      ...proposta,
      reparto_id: null,
      stato: "non_risolta",
      avvisi: [],
      tipo_assegnazione: "manuale",
      forzatura_regole: false,
      motivo_forzatura: undefined,
    })));
  }
  function chiediSalvataggio() {
    if (!puoScrivere || !periodo || !proposteValide.some((p) => p.reparto_id)) return;
    const irregolari = proposteValide.filter((p) => p.reparto_id && p.avvisi.length);
    if (irregolari.some((p) => !p.forzatura_regole)) { setMotivo(""); setForzatura({ proposte: proposteValide, avvisi: [...new Set(irregolari.flatMap((p) => p.avvisi))] }); return; }
    const numero = proposteValide.filter((p) => p.reparto_id).length;
    const numeroStudenti = proposteValide
      .filter((p) => p.reparto_id)
      .reduce((totale, proposta) => totale + studentiDellaCoppia(dati.coppie.find((c) => c.id === proposta.coppia_id)!, dati.studenti).length, 0);
    const escluse = proposteValide.length - numero;
    chiedi("Conferma rotazione", `Salvare ${numero} unità (${numeroStudenti} studenti) nel periodo «${periodo.nome}»? ${escluse ? `${escluse} unità rimarranno NON assegnate. ` : ""}${irregolari.length ? `${irregolari.length} assegnazioni con forzatura esplicita: ${[...new Set(irregolari.flatMap((p) => p.avvisi))].join(", ")}. ` : ""}La conferma è definitiva; il database ricontrolla le regole e salva tutto oppure nulla.`, async () => { await esegui(() => confermaRotazione(periodo.id, proposteValide, dati.coppie), "Rotazione salvata nel database."); });
  }
  function storiaStudente(s: Studente) {
    const ids = new Set(dati.coppie.filter((c) => idsStudentiCoppia(c).includes(s.id)).map((c) => c.id));
    return dati.assegnazioni.filter((a) => a.studente_id === s.id || (a.coppia_id && ids.has(a.coppia_id))).map((a) => ({ ...a, periodo: dati.periodi.find((p) => p.id === a.periodo_rotazione_id), reparto: dati.reparti.find((r) => r.id === a.reparto_id) })).sort((a, b) => (b.periodo?.data_inizio ?? "").localeCompare(a.periodo?.data_inizio ?? ""));
  }
  function repartiPregressiStudente(s: Studente) {
    const ids = new Set(dati.reparti_frequentati.filter((voce) => voce.studente_id === s.id).map((voce) => voce.reparto_id));
    return dati.reparti.filter((reparto) => ids.has(reparto.id));
  }
  const filtri = <div className="mb-5 flex flex-wrap gap-3"><Input className="w-64" placeholder="Cerca nome o matricola" aria-label="Cerca studenti" value={ricerca} onChange={(e) => setRicerca(e.target.value)} /><Scelta aria-label="Anno di immatricolazione" value={filtroAnno} onChange={(e) => setFiltroAnno(e.target.value)}><option value="tutti">Tutte le immatricolazioni</option>{[...new Set([annoCorrente, ...dati.studenti.map((s) => s.anno_accademico)])].sort().reverse().map((a) => <option key={a}>{a}</option>)}</Scelta><Scelta aria-label="Anno di corso" value={filtroCorso} onChange={(e) => setFiltroCorso(e.target.value)}><option value="tutti">Tutti i corsi</option>{["1", "2", "3", "X"].map((a) => <option key={a} value={a}>{a === "X" ? "Fuori corso" : `${a}° anno`}</option>)}</Scelta><Scelta aria-label="Canale" value={filtroCanale} onChange={(e) => setFiltroCanale(e.target.value)}><option value="tutti">Tutti i canali</option><option value="A">Canale A</option><option value="B">Canale B</option></Scelta>{sezione === "studenti" && <Scelta aria-label="Numero di reparti pregressi" value={filtroRepartiPregressi} onChange={(e) => setFiltroRepartiPregressi(e.target.value)}><option value="tutti">Tutti i reparti pregressi</option>{numeriRepartiPregressi.map((numero) => <option key={numero} value={numero}>{numero === 0 ? "Nessun reparto pregresso" : numero === 1 ? "1 reparto pregresso" : `${numero} reparti pregressi`}</option>)}</Scelta>}</div>;
  const tabellaStudenti = (studenti: Studente[]) => <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground"><tr>{["Studente", "Matricola", "Anno di immatricolazione", "Corso / canale", "Reparti pregressi", "Stato", ...(amministratore ? [""] : [])].map((c, i) => <th key={i} className="px-3 py-3 font-medium">{c}</th>)}</tr></thead><tbody>{studenti.map((s) => <tr key={s.id} className="border-b last:border-0"><td className="px-3 py-3"><button className={"font-medium text-cyan-800 " + (s.ctrl_status === 1 ? "line-through" : "hover:underline")} onClick={() => setDettaglio(s)}>{nome(s)}</button></td><td className="px-3">{s.matricola || "—"}</td><td className="px-3">{s.anno_accademico}</td><td className="px-3">{s.anno_corso === "X" ? "Fuori corso" : `${s.anno_corso}° anno`} / {s.gruppo || "—"}</td><td className="px-3">{repartiPregressiStudente(s).length || "—"}</td><td className="px-3">{s.ctrl_status === 0 ? "Attivo" : "Chiuso"}</td>{amministratore && <td className="px-3"><Button variant="ghost" size="sm" disabled={busy} onClick={() => gestisciRepartiFrequentati(s)}>Reparti</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => setFormStudente({ ...s })}>Modifica</Button>{s.ctrl_status === 0 && <Button variant="ghost" size="sm" disabled={busy} onClick={() => chiedi("Chiudi studente", `Chiudere ${nome(s)}? Verrà escluso dalle operazioni future. La coppia attuale verrà terminata e gli altri componenti attivi resteranno insieme in una nuova coppia. Lo storico resta conservato.`, async () => { await esegui(() => chiudiStudente(s.id), "Studente chiuso; coppia aggiornata e storico conservato."); })}>Chiudi</Button>}</td>}</tr>)}</tbody></table>{!studenti.length && <Vuoto>Nessuno studente con questi filtri.</Vuoto>}</div>;

  if (caricamento) return <div className="grid min-h-screen place-items-center">Caricamento dei dati da Supabase…</div>;
  if (!profilo) return <main className="mx-auto mt-16 max-w-xl p-5"><Pannello><h1 className="mb-3 text-lg font-semibold">Accesso non disponibile</h1><p role="alert" className="mb-5 text-sm text-red-700">{messaggio?.testo}</p><p className="mb-5 text-sm text-muted-foreground">{messaggio?.testo.includes("03_immatricolazione") ? "Esegui soltanto 03_immatricolazione_automatica.sql nel SQL Editor. Non occorre ricreare tabelle o utente; poi premi Riprova." : messaggio?.testo.includes("05_accesso_visualizzatori") ? "Chiedi all’amministratore di eseguire 05_accesso_visualizzatori.sql, poi premi Riprova." : "Chiedi all’amministratore di verificare il tuo profilo e la configurazione del database."}</p><div className="flex gap-3"><Button disabled={busy} onClick={ricarica}>Riprova</Button><Button variant="outline" onClick={esci}>Esci</Button></div></Pannello></main>;
  return <div className="min-h-screen bg-background lg:flex">
    <aside className="flex flex-col bg-sidebar text-sidebar-foreground lg:fixed lg:inset-y-0 lg:w-60 lg:overflow-y-auto"><button onClick={() => setSezione("home")} className="flex items-center gap-3 p-5 text-left" aria-label="NurseFlow · tutte le sezioni"><span className="grid size-9 place-items-center rounded-lg bg-white/15"><GraduationCap className="text-white" size={22} /></span><span><strong className="text-xl text-white">NurseFlow</strong><span className="block text-xs text-sidebar-foreground/80">Gestione didattica</span></span></button><nav aria-label="Menu principale" className="flex overflow-x-auto px-3 pb-4 lg:flex-col lg:gap-0.5">{aree.filter((a) => a.id !== "anagrafica" || amministratore).map(({ id, nome, icona: Icona, sezione: destinazione }) => <Fragment key={id}><button aria-current={area === id ? "page" : undefined} onClick={() => setSezione(destinazione)} className={`flex items-center gap-3 whitespace-nowrap rounded-lg px-4 py-3 text-sm ${area === id ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "hover:bg-white/10"}`}><Icona size={18} />{nome}</button>{area === id && (id === "tirocinio" || id === "anagrafica") && <div className="mb-2 ml-7 hidden flex-col border-l border-sidebar-border pl-2 lg:flex">{sezioni.filter((s) => id === "anagrafica" ? sezioniAnagrafica.includes(s.id) : !sezioniAnagrafica.includes(s.id)).map((s) => <button key={s.id} aria-current={s.id === sezione ? "page" : undefined} onClick={() => setSezione(s.id)} className={`rounded-md px-3 py-2 text-left text-sm ${s.id === sezione ? "bg-white/15 font-medium text-white" : "hover:bg-white/10"}`}>{s.nome}</button>)}</div>}</Fragment>)}</nav><div className="mt-auto hidden border-t border-sidebar-border p-5 lg:block"><p className="mb-1 truncate text-sm text-white">{profilo.nome_completo || sessione.user.email}</p><p className="text-xs">{amministratore ? "Amministratore" : profilo.ruolo === "collaboratore" ? "Collaboratore" : "Visualizzatore · Sola lettura"} · {annoCorrente}</p></div></aside>
    <div className="min-w-0 flex-1 lg:ml-60"><header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-6 py-4"><span className="text-sm text-muted-foreground">Anno accademico corrente <strong className="text-foreground">{annoCorrente}</strong></span><div className="flex gap-2"><Button variant="ghost" size="sm" disabled={busy} onClick={ricarica}><RefreshCw size={16} />Ricarica</Button><Button variant="ghost" size="sm" disabled={busy} onClick={esci}><LogOut size={16} />Esci</Button></div></header>
      <main className="mx-auto max-w-7xl p-5 md:px-8 md:py-6"><div className="mb-5"><p className="mb-1 text-xs font-semibold uppercase tracking-widest text-cyan-700">Gestione didattica</p><h1 className="text-2xl font-semibold tracking-tight">{sezione === "home" ? "Il tuo percorso, in un unico spazio" : aree.find((a) => a.id === area)?.nome}</h1><p className="mt-2 text-sm text-muted-foreground">Corsi, esami e tirocini del corso di laurea in Infermieristica. {!puoScrivere && "Sola lettura: ricerca, filtri, storico ed esportazione PDF disponibili."} {busy && "Operazione in corso…"}</p></div>
        {messaggio && <div role={messaggio.errore ? "alert" : "status"} className={`mb-5 rounded-lg border p-4 text-sm ${messaggio.errore ? "border-red-200 bg-red-50 text-red-800" : "border-cyan-200 bg-cyan-50 text-cyan-900"}`}>{messaggio.testo}</div>}
        {(area === "tirocinio" || (area === "anagrafica" && amministratore)) && <nav aria-label={`Sezioni ${area}`} className="mb-6 flex flex-wrap gap-2 lg:hidden">{sezioni.filter((s) => area === "anagrafica" ? sezioniAnagrafica.includes(s.id) : !sezioniAnagrafica.includes(s.id)).map((s) => <Button key={s.id} variant={s.id === sezione ? "default" : "outline"} aria-current={s.id === sezione ? "page" : undefined} onClick={() => setSezione(s.id)}>{s.nome}</Button>)}</nav>}
        {sezione === "home" && <div className="grid gap-5 md:grid-cols-2">{aree.filter((a) => a.id !== "anagrafica" || amministratore).map(({ id, nome, icona: Icona, sezione: destinazione, descrizione }) => <button key={id} onClick={() => setSezione(destinazione)} className="group rounded-2xl border bg-white p-7 text-left shadow-xs transition hover:border-cyan-500 hover:shadow-md"><Icona className="mb-6 text-cyan-700" size={30} /><h2 className="text-xl font-semibold">{nome}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{descrizione}</p><span className="mt-6 block text-sm font-medium text-cyan-800">{id === "anagrafica" ? "Apri · Solo amministratori" : "Apri sezione"} →</span></button>)}</div>}
        {sezione === "corsi" && <Corsi amministratore={amministratore} puoScrivere={puoScrivere} />}
        {sezione === "didattica" && amministratore && <Corsi amministratore={amministratore} puoScrivere={puoScrivere} catalogo />}
        {sezione === "esami" && <Pannello><FileCheck2 className="mb-4 text-cyan-700" size={30} /><h2 className="text-xl font-semibold">Appelli e prenotazione esami</h2><p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">Questa area ospiterà il calendario degli appelli e le prenotazioni. Le funzionalità di prenotazione non sono ancora attive.</p></Pannello>}
        {sezione === "dashboard" && <div className="grid gap-6"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[{ titolo: "Studenti correnti", n: correnti.length, dettaglio: `${studentiAttivi.length} attivi complessivi`, icona: Users }, { titolo: "Coppie attive", n: coppieAttive.length, dettaglio: "Componenti e storico preservati", icona: UsersRound }, { titolo: "Reparti attivi", n: dati.reparti.filter((r) => r.attivo).length, dettaglio: "Capienza espressa in studenti", icona: Building2 }, { titolo: "Turnazioni salvate", n: dati.periodi.filter((p) => p.stato !== "bozza").length, dettaglio: `${dati.assegnazioni.length} assegnazioni complessive`, icona: Activity }].map(({ titolo, n, dettaglio, icona: Icona }) => <Pannello key={titolo}><div className="mb-4 flex justify-between text-muted-foreground"><span className="text-sm">{titolo}</span><Icona size={20} /></div><p className="text-3xl font-semibold">{n}</p><p className="mt-2 text-xs text-muted-foreground">{dettaglio}</p></Pannello>)}</div>
          <Pannello><div className="mb-4 flex justify-between"><h2 className="font-semibold">Studenti senza coppia</h2><Button variant="outline" onClick={() => setSezione("coppie")}>{puoScrivere ? "Gestisci coppie" : "Vedi coppie"}</Button></div><p className="mb-3 text-sm text-muted-foreground">{liberi.length} studenti correnti senza coppia attiva. Non verranno assegnati automaticamente.</p>{tabellaStudenti(liberi)}</Pannello>
          {amministratore && !dati.studenti.length && <Pannello><h2 className="mb-2 font-semibold">Il database è pronto: inizia dall’anagrafica</h2><p className="mb-4 text-sm text-muted-foreground">Inserisci gli studenti, crea le coppie e configura i reparti. Poi crea il periodo e genera l’anteprima della rotazione.</p><Button onClick={nuovoStudente}><Plus size={16} />Primo studente</Button></Pannello>}</div>}
        {sezione === "presenze" && <PresenzeStudenti dati={dati} oggi={oggi} apriStudente={setDettaglio} apriRotazioni={() => setSezione("rotazioni")} />}
        {sezione === "studenti" && amministratore && <Pannello><div className="mb-5 flex flex-wrap justify-between gap-3"><h2 className="font-semibold">Anagrafica · {visibili.length} studenti</h2><div className="flex flex-wrap gap-2"><StampaRiassuntoStudenti dati={dati} annoIniziale={filtroAnno} />{puoScrivere && <Button disabled={busy} onClick={nuovoStudente}><Plus size={16} />Nuovo studente</Button>}</div></div>{filtri}<label className="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={chiusi} onChange={(e) => setChiusi(e.target.checked)} />Includi studenti chiusi (solo storico)</label>{tabellaStudenti(visibili)}</Pannello>}
        {sezione === "coppie" && <Pannello>
          <div className="mb-5 flex justify-between"><h2 className="font-semibold">Coppie di studenti</h2>{puoScrivere && <Button disabled={liberi.length < 1 || busy} onClick={() => { setRicercaComponenti(""); setFormCoppia({ studentiIds: [] }); }}><Plus size={16} />Nuova coppia</Button>}</div>
          <p className="mb-4 text-sm text-muted-foreground">{liberi.length} studenti attivi disponibili. {puoScrivere ? "Puoi creare coppie orfane, coppie di due studenti o gruppi con più componenti e modificarli conservando lo storico." : "Consulta le coppie attive e lo storico delle coppie terminate."}</p>
          <Input type="search" className="mb-4 w-full sm:max-w-md" placeholder="Cerca nome o cognome di uno studente" aria-label="Cerca coppie per nome o cognome" value={ricercaCoppie} onChange={(e) => setRicercaCoppie(e.target.value)} />
          <label className="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={coppieStoriche} onChange={(e) => setCoppieStoriche(e.target.checked)} />Mostra anche coppie terminate</label>
          <label className="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={soloCoppieOrfane} onChange={(e) => setSoloCoppieOrfane(e.target.checked)} />Mostra solo coppie orfane (un solo studente)</label>
          <p role="status" className="mb-3 text-sm text-muted-foreground">{coppieVisibili.length} coppie nei risultati · ordinate per anno e canale</p>
          <div className="divide-y">{coppieVisibili.map((c) => {
            const membri = studentiDellaCoppia(c, dati.studenti);
            const anni = [...new Set(membri.map((s) => s.anno_corso))];
            const canali = [...new Set(membri.map((s) => s.gruppo).filter(Boolean))];
            return <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{membri.map(nome).join(" + ")}</p>{membri.length === 1 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Coppia orfana</span>}</div><p className="mt-1 text-xs text-muted-foreground">{anni.length === 1 ? (anni[0] === "X" ? "Fuori corso" : `${anni[0]}° anno`) : "Anni diversi"} · {canali.length === 1 ? `Canale ${canali[0]}` : canali.length ? "Canali diversi" : "Nessun canale"} · {c.attiva ? "Attiva" : "Terminata"} · dal {formattaData(c.data_creazione)}{c.data_fine ? ` al ${formattaData(c.data_fine)}` : ""}</p></div>{puoScrivere && c.attiva && <div className="flex gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => { setRicercaComponenti(""); setFormCoppia({ id: c.id, studentiIds: idsStudentiCoppia(c) }); }}>Modifica</Button><Button variant="outline" size="sm" disabled={busy} onClick={() => chiedi("Termina coppia", `${membri.length} studenti torneranno disponibili. Le assegnazioni precedenti resteranno collegate allo storico.`, async () => { await esegui(() => terminaCoppia(c.id, oggi), "Coppia terminata."); })}>Termina coppia</Button></div>}</div>;
          })}</div>
          {!coppieVisibili.length && <Vuoto>{dati.coppie.length ? (soloCoppieOrfane ? "Nessuna coppia orfana corrisponde alla ricerca o ai filtri." : "Nessuna coppia corrisponde alla ricerca o al filtro sullo storico.") : <>Non ci sono coppie. {puoScrivere && "Inserisci almeno uno studente attivo."}</>}</Vuoto>}
        </Pannello>}
        {sezione === "utenze" && amministratore && <Utenze />}
        {sezione === "log" && amministratore && <LogOperazioni />}
        {sezione === "festivita" && amministratore && <FestivitaAnagrafica />}
        {sezione === "reparti" && amministratore && <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <Input type="search" className="w-full sm:max-w-md" placeholder="Cerca per nome del reparto" aria-label="Cerca reparti per nome" value={ricercaReparti} onChange={(e) => setRicercaReparti(e.target.value)} />
            <Scelta aria-label="Filtra reparti per anno minimo di accesso" value={filtroAnnoReparti} onChange={(e) => setFiltroAnnoReparti(e.target.value)}><option value="tutti">Tutti gli anni</option><option value="1">Dal 1° anno</option><option value="2">Dal 2° anno</option><option value="3">Dal 3° anno</option></Scelta>
            <label className="flex items-center gap-2 text-sm"><Switch checked={visualizzazionePerAnno} onCheckedChange={setVisualizzazionePerAnno} aria-label="Visualizzazione per anno" />Visualizzazione per anno</label>
            {puoScrivere && <Button className="sm:ml-auto" disabled={busy} onClick={() => setFormReparto({ nome: "", anno_minimo_accesso: 1, capienza_massima: null, attivo: true, descrizione: "" })}><Plus size={16} />Nuovo reparto</Button>}
          </div>
          <p role="status" className="mb-3 text-sm text-muted-foreground">{repartiVisibili.length} reparti trovati</p>
          <div className={visualizzazionePerAnno ? "grid grid-cols-1 gap-5 lg:grid-cols-3" : "grid grid-cols-1 gap-4"}>
            {(visualizzazionePerAnno ? [1, 2, 3] : [0]).map((anno) => <section key={anno} className="min-w-0 space-y-4" aria-label={anno ? "Accessibili dal " + anno + "° anno" : "Tutti i reparti"}>
              {!!anno && <h2 className="rounded-lg bg-slate-100 p-3 font-semibold">Dal {anno}° anno <span className="text-sm font-normal text-muted-foreground">· {repartiVisibili.filter((r) => r.anno_minimo_accesso === anno).length}</span></h2>}
              {repartiVisibili.filter((r) => !anno || r.anno_minimo_accesso === anno).map((r) => <Pannello key={r.id}>
                <div className="mb-4 flex justify-between"><Building2 style={{ color: r.colore }} /><span className="text-xs text-muted-foreground">{r.attivo ? "Attivo" : "Non attivo"}</span></div>
                <h3 className="text-lg font-semibold">{r.nome}</h3><p className="my-3 text-sm text-muted-foreground">Dal {r.anno_minimo_accesso}° anno · {r.capienza_massima === null ? "Capienza senza limite" : r.capienza_massima + " posti studenti"}</p>
                {r.descrizione && <p className="mb-3 text-sm">{r.descrizione}</p>}
                <p className="mb-4 text-xs text-muted-foreground">{dati.assegnazioni.filter((a) => a.reparto_id === r.id && dati.periodi.some((p) => p.id === a.periodo_rotazione_id && p.data_inizio <= oggi && p.data_fine >= oggi)).reduce((n, a) => n + (a.coppia_id ? idsStudentiCoppia(dati.coppie.find((c) => c.id === a.coppia_id)!).length : 1), 0)} studenti assegnati oggi</p>
                {puoScrivere && <Button variant="outline" size="sm" disabled={busy} onClick={() => setFormReparto({ ...r })}>Modifica reparto</Button>}
              </Pannello>)}
              {!!anno && !repartiVisibili.some((r) => r.anno_minimo_accesso === anno) && <Vuoto>Nessun reparto con questi filtri.</Vuoto>}
            </section>)}
          </div>
          {!visualizzazionePerAnno && !repartiVisibili.length && <Vuoto>Nessun reparto con questi filtri.</Vuoto>}
        </>}
        {sezione === "rotazioni" && <div className="grid gap-5"><Pannello><div className="mb-5 flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold">Periodo di rotazione</h2><p className="mt-1 text-sm text-muted-foreground">{puoScrivere ? "Prima anteprima, poi conferma definitiva nel database." : "Consulta i periodi e le assegnazioni confermate."}</p></div>{puoScrivere && <Button disabled={busy} variant="outline" onClick={() => setFormPeriodo({ nome: "", data_inizio: oggi, data_fine: oggi, dividi_canali: false })}><Plus size={16} />Nuovo periodo</Button>}</div><Scelta aria-label="Periodo di rotazione" className="mb-4 w-full" value={periodoId} onChange={(e) => { setPeriodoId(e.target.value); setProposte([]); }}><option value="">Seleziona un periodo</option>{dati.periodi.map((p) => <option key={p.id} value={p.id}>{p.nome} · {formattaData(p.data_inizio)}–{formattaData(p.data_fine)} · {p.stato}{p.dividi_canali ? " · posti divisi A/B" : ""}</option>)}</Scelta>{periodo?.dividi_canali && <p className="mb-4 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-900">Posti divisi tra Canale A e Canale B: ogni reparto riserva metà della capienza a ciascun canale (per esempio 10 posti diventano 5 + 5; con un numero dispari il posto in più resta condiviso). I reparti senza limite non sono divisi.</p>}{puoScrivere && periodo?.stato === "bozza" && <>{filtri}<p className="mb-4 text-sm text-muted-foreground">{coppieSelezionate.length} unità attive con tutti i componenti nei filtri. Ogni unità occupa un posto per ciascun componente, anche quando gli studenti sono più di due. {liberi.filter((s) => visibili.some((v) => v.id === s.id)).length} studenti senza coppia esclusi. Cerca e filtri delimitano la generazione; i gruppi non vengono divisi.</p><Button disabled={busy || !coppieSelezionate.length} onClick={nuovaRotazione}>Genera anteprima</Button></>}{!puoScrivere && periodo?.stato === "bozza" && <p className="text-sm text-muted-foreground">Periodo in bozza: le assegnazioni non sono ancora confermate.</p>}</Pannello>
          {puoScrivere && !!proposteValide.length && <Pannello><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Anteprima non salvata</h2><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !proposteValide.some((p) => p.reparto_id)} onClick={svuotaProposte}>Svuota tutto</Button><Button disabled={busy || !proposteValide.some((p) => p.reparto_id)} onClick={chiediSalvataggio}>Conferma e salva</Button></div></div><div className="divide-y">{proposteValide.map((p) => {
            const repartoGiaFrequentato = p.avvisi.some((avviso) => avviso.toLocaleLowerCase("it").includes("già frequentato"));
            const avvisiVisibili = p.avvisi.filter((avviso) => !avviso.toLocaleLowerCase("it").includes("già frequentato") && avviso !== "Nessun reparto assegnato");
            return <div key={p.coppia_id} className="grid items-center gap-3 py-4 md:grid-cols-2"><div><p className="text-sm font-medium">{studentiDellaCoppia(dati.coppie.find((c) => c.id === p.coppia_id)!, dati.studenti).map(nome).join(" + ")}</p>{p.reparto_id && !repartoGiaFrequentato && <p className={`mt-1 text-xs ${avvisiVisibili.length ? "text-amber-800" : "text-emerald-700"}`}>{avvisiVisibili.length ? `${p.forzatura_regole ? "Forzatura confermata: " : "Attenzione: "}${avvisiVisibili.join(", ")}` : "Regole rispettate"}</p>}</div><Scelta aria-label="Reparto assegnato alla coppia" aria-description={repartoGiaFrequentato ? "Reparto già frequentato da almeno uno studente" : undefined} className={repartoGiaFrequentato ? "ring-2 ring-amber-300 text-amber-950" : ""} style={repartoGiaFrequentato ? { backgroundColor: "#fef3c7", borderColor: "#f59e0b" } : undefined} value={p.reparto_id ?? ""} disabled={busy} onChange={(e) => modificaProposta(p.coppia_id, e.target.value)}><option value="">Non assegnata</option>{dati.reparti.map((r) => <option key={r.id} value={r.id}>{r.nome} · {r.capienza_massima === null ? "senza limite" : `${r.capienza_massima} posti`}{!r.attivo ? " · non attivo" : ""}</option>)}</Scelta></div>;
          })}</div></Pannello>}
          {periodo && periodo.stato !== "bozza" && <Pannello><h2 className="mb-4 font-semibold">Assegnazioni confermate · {periodo.nome}</h2><div className="divide-y">{dati.assegnazioni.filter((a) => a.periodo_rotazione_id === periodo.id).map((a) => <div key={a.id} className="py-4"><p className="text-sm font-medium">{a.coppia_id ? studentiDellaCoppia(dati.coppie.find((c) => c.id === a.coppia_id)!, dati.studenti).map(nome).join(" + ") : nome(dati.studenti.find((s) => s.id === a.studente_id))} → {dati.reparti.find((r) => r.id === a.reparto_id)?.nome}</p><p className="mt-1 text-xs text-muted-foreground">{a.tipo_assegnazione}{a.forzatura_regole ? ` · Forzatura: ${a.motivo_forzatura}` : ""}</p></div>)}</div></Pannello>}</div>}
      </main>
    </div>

    {amministratore && formStudente && <Finestra titolo={formStudente.id ? "Modifica studente" : "Nuovo studente"} descrizione="Il corso si calcola dall’immatricolazione e cambia il 1° novembre. L’immatricolazione rimane invariata." chiudi={() => !busy && setFormStudente(null)}>
      <form className="grid gap-4" onSubmit={(e) => {
        e.preventDefault(); if (erroreImmatricolazione) return;
        const f = formStudente;
        void esegui(() => salvaStudente({ ...f, nome: f.nome?.trim(), cognome: f.cognome?.trim(), matricola: f.matricola?.trim() || null }), "Anagrafica salvata.", () => setFormStudente(null));
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo titolo="Nome"><Input required value={formStudente.nome ?? ""} onChange={(e) => setFormStudente({ ...formStudente, nome: e.target.value })} /></Campo>
          <Campo titolo="Cognome"><Input required value={formStudente.cognome ?? ""} onChange={(e) => setFormStudente({ ...formStudente, cognome: e.target.value })} /></Campo>
          <Campo titolo="Matricola (facoltativa)"><Input value={formStudente.matricola ?? ""} onChange={(e) => setFormStudente({ ...formStudente, matricola: e.target.value })} /></Campo>
          <Campo titolo="Anno di immatricolazione"><Input required pattern="[0-9]{4}/[0-9]{4}" placeholder="2025/2026" value={formStudente.anno_accademico ?? ""} onChange={(e) => setFormStudente({ ...formStudente, anno_accademico: e.target.value })} /></Campo>
          <Campo titolo="Anno di corso (automatico)"><Input readOnly value={corsoForm === "X" ? "Fuori corso (X)" : corsoForm ? `${corsoForm}° anno` : "—"} /><span className="text-xs font-normal text-muted-foreground">Calcolato per l’anno accademico {annoCorrente}.</span></Campo>
          <Campo titolo="Canale"><Scelta required={corsoForm !== "X"} value={formStudente.gruppo ?? ""} onChange={(e) => setFormStudente({ ...formStudente, gruppo: (e.target.value || null) as Studente["gruppo"] })}><option value="">Non assegnato (solo X)</option><option value="A">Canale A</option><option value="B">Canale B</option></Scelta></Campo>
        </div>
        {erroreImmatricolazione && <p role="alert" className="text-sm text-red-700">{erroreImmatricolazione}</p>}
        <Campo titolo="Note"><Input value={formStudente.note ?? ""} onChange={(e) => setFormStudente({ ...formStudente, note: e.target.value })} /></Campo>
        <Button disabled={busy || Boolean(erroreImmatricolazione)}>Salva studente</Button>
      </form>
    </Finestra>}
    {amministratore && formRepartiFrequentati && <Finestra titolo={`Reparti già frequentati · ${nome(formRepartiFrequentati.studente)}`} descrizione="Seleziona i reparti frequentati prima dell’uso del gestionale. Non servono date e queste voci non occupano posti nel Planning." chiudi={() => !busy && setFormRepartiFrequentati(null)}>
      <form className="grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        const form = formRepartiFrequentati;
        void esegui(() => salvaRepartiFrequentati(form.studente.id, form.repartoIds), "Reparti già frequentati aggiornati.", () => setFormRepartiFrequentati(null));
      }}>
        <div className="grid max-h-80 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
          {dati.reparti.map((reparto) => {
            const selezionato = formRepartiFrequentati.repartoIds.includes(reparto.id);
            return <label key={reparto.id} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm ${selezionato ? "border-cyan-400 bg-cyan-50" : "border-slate-200"}`}><input type="checkbox" checked={selezionato} onChange={(e) => setFormRepartiFrequentati({ ...formRepartiFrequentati, repartoIds: e.target.checked ? [...formRepartiFrequentati.repartoIds, reparto.id] : formRepartiFrequentati.repartoIds.filter((id) => id !== reparto.id) })} /><span><span className="font-medium">{reparto.nome}</span>{!reparto.attivo && <span className="block text-xs text-muted-foreground">Reparto non attivo</span>}</span></label>;
          })}
          {!dati.reparti.length && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Prima aggiungi almeno un reparto.</p>}
        </div>
        <p className="text-sm text-muted-foreground">Selezionati: {formRepartiFrequentati.repartoIds.length}. Il motore eviterà di riassegnarli allo studente.</p>
        <div className="flex justify-end gap-3"><Button type="button" variant="outline" disabled={busy} onClick={() => setFormRepartiFrequentati(null)}>Annulla</Button><Button disabled={busy || !dati.reparti.length}>{busy ? "Salvataggio…" : "Salva reparti"}</Button></div>
      </form>
    </Finestra>}
    {puoScrivere && formCoppia && <Finestra titolo={formCoppia.id ? "Modifica coppia" : "Nuova coppia"} descrizione="Seleziona uno studente per una coppia orfana, due per una coppia oppure più studenti per un gruppo. Le modifiche conservano lo storico." chiudi={() => !busy && setFormCoppia(null)}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const form = formCoppia; if (!form.studentiIds.length) return; void esegui(() => form.id ? modificaCoppia(form.id, form.studentiIds) : creaCoppia(form.studentiIds), "Coppia salvata; storico conservato.", () => setFormCoppia(null)); }}>
        <Input type="search" placeholder="Cerca componenti disponibili" aria-label="Cerca componenti disponibili" value={ricercaComponenti} onChange={(e) => setRicercaComponenti(e.target.value)} />
        <p role="status" className="text-sm font-medium">{formCoppia.studentiIds.length} studenti selezionati{formCoppia.studentiIds.length > 2 ? " · Gruppo con più componenti" : formCoppia.studentiIds.length === 1 ? " · Coppia orfana" : ""}</p>
        <div className="flex flex-wrap gap-2">{formCoppia.studentiIds.map((id) => <Button key={id} type="button" variant="outline" size="sm" disabled={busy} aria-label={"Rimuovi " + nome(dati.studenti.find((s) => s.id === id))} onClick={() => setFormCoppia({ ...formCoppia, studentiIds: formCoppia.studentiIds.filter((s) => s !== id) })}>{nome(dati.studenti.find((s) => s.id === id))} ×</Button>)}</div>
        <div className="grid max-h-80 gap-2 overflow-y-auto rounded-lg border p-3">{studentiSelezionabiliCoppia.filter((s) => nome(s).toLocaleLowerCase("it").includes(ricercaComponenti.trim().toLocaleLowerCase("it"))).map((s) => <label key={s.id} className="flex items-center gap-3 rounded-md border p-3 text-sm"><input type="checkbox" disabled={busy} checked={formCoppia.studentiIds.includes(s.id)} onChange={(e) => setFormCoppia({ ...formCoppia, studentiIds: e.target.checked ? [...formCoppia.studentiIds, s.id] : formCoppia.studentiIds.filter((id) => id !== s.id) })} /><span>{nome(s)} · {s.anno_accademico} · {s.anno_corso} / {s.gruppo || "—"}</span></label>)}</div>
        <p className="text-xs text-muted-foreground">Gli studenti già presenti in altre coppie attive non sono selezionabili. Ogni componente occupa un posto in reparto.</p>
        <Button disabled={busy || !formCoppia.studentiIds.length}>{busy ? "Salvataggio…" : formCoppia.id ? "Salva modifiche" : "Crea coppia"}</Button>
      </form>
    </Finestra>}
    {amministratore && formReparto && <Finestra titolo={formReparto.id ? "Modifica reparto" : "Nuovo reparto"} descrizione="La capienza indica il numero di studenti. Lasciala vuota se non vuoi impostare un limite." chiudi={() => !busy && setFormReparto(null)}><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void esegui(() => salvaReparto({ ...formReparto, nome: formReparto.nome?.trim() }), "Reparto salvato.", () => setFormReparto(null)); }}><Campo titolo="Nome reparto"><Input required value={formReparto.nome ?? ""} onChange={(e) => setFormReparto({ ...formReparto, nome: e.target.value })} /></Campo><Campo titolo="Accesso minimo"><Scelta value={formReparto.anno_minimo_accesso} onChange={(e) => setFormReparto({ ...formReparto, anno_minimo_accesso: Number(e.target.value) as 1 | 2 | 3 })}>{[1, 2, 3].map((a) => <option key={a} value={a}>Dal {a}° anno</option>)}</Scelta></Campo><Campo titolo="Capienza massima studenti (facoltativa)"><Input type="number" min={1} step={1} placeholder="Senza limite" value={formReparto.capienza_massima ?? ""} onChange={(e) => setFormReparto({ ...formReparto, capienza_massima: e.target.value === "" ? null : Number(e.target.value) })} /><span className="text-xs font-normal text-muted-foreground">Lascia vuoto per accogliere studenti senza un limite di posti.</span></Campo><Campo titolo="Descrizione"><Input value={formReparto.descrizione ?? ""} onChange={(e) => setFormReparto({ ...formReparto, descrizione: e.target.value })} /></Campo><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formReparto.attivo} onChange={(e) => setFormReparto({ ...formReparto, attivo: e.target.checked })} />Reparto attivo</label><Button disabled={busy}>Salva reparto</Button></form></Finestra>}
    {puoScrivere && formPeriodo && <Finestra titolo="Nuovo periodo" descrizione="Le date dei periodi confermati sono protette per mantenere coerenti storico e capienza." chiudi={() => !busy && setFormPeriodo(null)}><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void esegui(async () => { const p = await creaPeriodo(formPeriodo); setPeriodoId(p.id); }, "Periodo creato in bozza.", () => setFormPeriodo(null)); }}><Campo titolo="Nome periodo"><Input required value={formPeriodo.nome} onChange={(e) => setFormPeriodo({ ...formPeriodo, nome: e.target.value })} /></Campo><Campo titolo="Data inizio"><Input type="date" required value={formPeriodo.data_inizio} onChange={(e) => setFormPeriodo({ ...formPeriodo, data_inizio: e.target.value })} /></Campo><Campo titolo="Data fine"><Input type="date" min={formPeriodo.data_inizio} required value={formPeriodo.data_fine} onChange={(e) => setFormPeriodo({ ...formPeriodo, data_fine: e.target.value })} /></Campo><label className="flex items-start gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-cyan-700" checked={formPeriodo.dividi_canali} onChange={(e) => setFormPeriodo({ ...formPeriodo, dividi_canali: e.target.checked })} /><span><span className="font-medium">Dividi i posti tra Canale A e Canale B</span><span className="mt-1 block text-muted-foreground">Metà della capienza di ogni reparto va a ciascun canale: un reparto da 10 posti accoglie 5 studenti del Canale A e 5 del Canale B. Con un numero dispari il posto in più resta condiviso.</span></span></label><Button disabled={busy}>Crea periodo</Button></form></Finestra>}
    {dettaglio && <Finestra titolo={nome(dettaglio)} descrizione="Storico individuale: reparti pregressi senza date e turnazioni confermate." chiudi={() => setDettaglio(null)}><p className="text-sm">{dettaglio.matricola || "Senza matricola"} · Immatricolazione {dettaglio.anno_accademico} · Corso {calcolaAnnoCorsoDaImmatricolazione(dettaglio.anno_accademico, dataCorrente)} · Canale {dettaglio.gruppo || "—"} · {dettaglio.ctrl_status === 0 ? "Attivo" : "Chiuso"}</p><section className="mt-5 rounded-lg border bg-slate-50 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-medium">Reparti già frequentati</h3><p className="mt-1 text-sm text-muted-foreground">Storico inserito senza date.</p></div>{amministratore && <Button variant="outline" size="sm" disabled={busy} onClick={() => gestisciRepartiFrequentati(dettaglio)}>Gestisci</Button>}</div><div className="mt-3 flex flex-wrap gap-2">{repartiPregressiStudente(dettaglio).map((reparto) => <span key={reparto.id} className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-sm text-cyan-900">{reparto.nome}</span>)}{!repartiPregressiStudente(dettaglio).length && <span className="text-sm text-muted-foreground">Nessun reparto indicato.</span>}</div></section><h3 className="mt-6 font-medium">Turnazioni confermate</h3><div className="divide-y">{storiaStudente(dettaglio).map((a) => <div key={a.id} className="py-4"><p className="font-medium">{a.reparto?.nome}</p><p className="text-sm text-muted-foreground">{a.periodo?.nome} · {a.periodo && `${formattaData(a.periodo.data_inizio)}–${formattaData(a.periodo.data_fine)}`}</p>{a.forzatura_regole && <p className="mt-1 text-xs text-amber-800">Forzatura manuale: {a.motivo_forzatura}</p>}</div>)}</div>{!storiaStudente(dettaglio).length && <Vuoto>Nessuna turnazione confermata.</Vuoto>}</Finestra>}
    {puoScrivere && forzatura && <Finestra titolo="Conferma forzatura manuale" descrizione="La modifica viola alcune regole e verrà registrata come intervento manuale." chiudi={() => setForzatura(null)}><ul className="list-disc pl-5 text-sm text-amber-800">{forzatura.avvisi.map((a) => <li key={a}>{a}</li>)}</ul><Campo titolo="Motivazione (facoltativa)"><Input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo><div className="flex justify-end gap-3"><Button variant="outline" onClick={() => setForzatura(null)}>Annulla modifica</Button><Button onClick={() => { setProposte(forzatura.proposte.map((p) => p.reparto_id && p.avvisi.length ? { ...p, tipo_assegnazione: "manuale", forzatura_regole: true, motivo_forzatura: motivo.trim() } : p)); setForzatura(null); }}>Conferma esplicitamente la forzatura</Button></div></Finestra>}
    {puoScrivere && conferma && <Finestra titolo={conferma.titolo} descrizione={conferma.descrizione} chiudi={() => !busy && setConferma(null)}><div className="flex justify-end gap-3"><Button variant="outline" disabled={busy} onClick={() => setConferma(null)}>Annulla</Button><Button disabled={busy} onClick={() => void conferma.azione()}>{busy ? "Salvataggio…" : "Conferma"}</Button></div></Finestra>}
  </div>;
}
