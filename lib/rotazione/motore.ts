import { idsStudentiCoppia } from "./coppie.ts";
import type {
  AnnoCorso,
  Assegnazione,
  CoppiaStudenti,
  DatiGestionale,
  PeriodoRotazione,
  EsitoValidazione,
  OccupazioneCanali,
  PropostaAssegnazione,
  Reparto,
  RepartoFrequentato,
  Studente,
} from "./types";

export function calcolaAnnoAccademicoCorrente(data = new Date()): string {
  const parti = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "numeric",
  }).formatToParts(data);
  const anno = Number(parti.find((parte) => parte.type === "year")?.value);
  const mese = Number(parti.find((parte) => parte.type === "month")?.value);
  return mese >= 11 ? `${anno}/${anno + 1}` : `${anno - 1}/${anno}`;
}

export function livelloAnno(anno: AnnoCorso): number {
  return anno === "X" ? 3 : Number(anno);
}

export function calcolaAnnoCorsoDaImmatricolazione(immatricolazione: string, data = new Date()): AnnoCorso {
  if (!/^[0-9]{4}\/[0-9]{4}$/.test(immatricolazione)) throw new Error("Anno di immatricolazione non valido: usa il formato 2025/2026.");
  const [inizio, fine] = immatricolazione.split("/").map(Number);
  if (fine !== inizio + 1) throw new Error("L’anno di immatricolazione deve contenere due anni consecutivi.");
  const corrente = Number(calcolaAnnoAccademicoCorrente(data).split("/")[0]);
  const corso = corrente - inizio + 1;
  if (corso < 1) throw new Error("L’anno di immatricolazione è futuro rispetto alla data di riferimento.");
  return corso > 3 ? "X" : String(corso) as AnnoCorso;
}

export function aggiornaCorsiStudenti(studenti: Studente[], data = new Date()): Studente[] {
  return studenti.map((s) => ({ ...s, anno_corso: calcolaAnnoCorsoDaImmatricolazione(s.anno_accademico, data) }));
}

export function studentiDellaCoppia(
  coppia: CoppiaStudenti,
  studenti: Studente[],
): Studente[] {
  return idsStudentiCoppia(coppia)
    .map((id) => studenti.find((studente) => studente.id === id))
    .filter((studente): studente is Studente => Boolean(studente));
}

export function studentiDisponibiliPerCoppia(studenti: Studente[], coppie: CoppiaStudenti[]): Studente[] {
  const occupati = new Set(coppie.filter((c) => c.attiva).flatMap(idsStudentiCoppia));
  // Indipendente dai filtri dell'anagrafica: i chiusi non sono mai selezionabili.
  return studenti.filter((s) => s.ctrl_status === 0 && !occupati.has(s.id));
}

export function storicoRepartiStudente(
  studenteId: string,
  coppie: CoppiaStudenti[],
  assegnazioni: Assegnazione[],
  repartiFrequentati: RepartoFrequentato[] = [],
): Set<string> {
  const coppieStudente = new Set(
    coppie
      .filter(
        (coppia) =>
          idsStudentiCoppia(coppia).includes(studenteId),
      )
      .map((coppia) => coppia.id),
  );
  return new Set([
    ...assegnazioni
      .filter(
        (assegnazione) =>
          assegnazione.studente_id === studenteId ||
          (assegnazione.coppia_id && coppieStudente.has(assegnazione.coppia_id)),
      )
      .map((assegnazione) => assegnazione.reparto_id),
    ...repartiFrequentati
      .filter((voce) => voce.studente_id === studenteId)
      .map((voce) => voce.reparto_id),
  ]);
}

export function calcolaOccupazioneReparti(
  reparti: Reparto[],
  assegnazioni: Assegnazione[],
  coppie: CoppiaStudenti[] = [],
): Map<string, number> {
  const occupazione = new Map(reparti.map((reparto) => [reparto.id, 0]));
  for (const assegnazione of assegnazioni) {
    const coppia = coppie.find((c) => c.id === assegnazione.coppia_id);
    const peso = assegnazione.coppia_id ? (coppia ? idsStudentiCoppia(coppia).length : 2) : 1;
    occupazione.set(
      assegnazione.reparto_id,
      (occupazione.get(assegnazione.reparto_id) ?? 0) + peso,
    );
  }
  return occupazione;
}

/**
 * Posti riservati a ciascun canale quando il periodo divide la capienza.
 * Con capienza pari la divisione è esatta (10 → 5 + 5). Con capienza dispari il
 * posto in più resta condiviso (7 → al massimo 4 per canale, 7 in totale).
 */
export function quotaCanale(reparto: Reparto): number | null {
  return reparto.capienza_massima === null ? null : Math.ceil(reparto.capienza_massima / 2);
}

export function contaCanali(componenti: Studente[]): OccupazioneCanali {
  return {
    A: componenti.filter((s) => s.gruppo === "A").length,
    B: componenti.filter((s) => s.gruppo === "B").length,
  };
}

function studentiAssegnazione(assegnazione: Assegnazione, coppie: CoppiaStudenti[], studenti: Studente[]): Studente[] {
  if (assegnazione.coppia_id) {
    const coppia = coppie.find((c) => c.id === assegnazione.coppia_id);
    return coppia ? studentiDellaCoppia(coppia, studenti) : [];
  }
  const studente = studenti.find((s) => s.id === assegnazione.studente_id);
  return studente ? [studente] : [];
}

export function calcolaOccupazioneCanali(
  reparti: Reparto[],
  assegnazioni: Assegnazione[],
  coppie: CoppiaStudenti[],
  studenti: Studente[],
): Map<string, OccupazioneCanali> {
  const occupazione = new Map<string, OccupazioneCanali>(reparti.map((r) => [r.id, { A: 0, B: 0 }]));
  for (const assegnazione of assegnazioni) {
    const corrente = occupazione.get(assegnazione.reparto_id) ?? { A: 0, B: 0 };
    const canali = contaCanali(studentiAssegnazione(assegnazione, coppie, studenti));
    occupazione.set(assegnazione.reparto_id, { A: corrente.A + canali.A, B: corrente.B + canali.B });
  }
  return occupazione;
}

export function validaAssegnazione(
  coppia: CoppiaStudenti,
  reparto: Reparto,
  studenti: Studente[],
  coppie: CoppiaStudenti[],
  storico: Assegnazione[],
  occupazioneCorrente: number,
  repartiFrequentati: RepartoFrequentato[] = [],
  /** Presente solo nei periodi con posti divisi fra i canali. */
  occupazioneCanaliCorrente?: OccupazioneCanali,
): EsitoValidazione {
  const componenti = studentiDellaCoppia(coppia, studenti);
  const violazioni: string[] = [];
  if (componenti.length < 1 || componenti.length !== idsStudentiCoppia(coppia).length || new Set(idsStudentiCoppia(coppia)).size !== componenti.length || componenti.some((studente) => studente.ctrl_status === 1)) {
    violazioni.push("unità senza studenti validi o con uno studente chiuso");
  }
  if (componenti.some((studente) => livelloAnno(studente.anno_corso) < reparto.anno_minimo_accesso)) {
    violazioni.push(`accessibile dal ${reparto.anno_minimo_accesso}° anno`);
  }
  if (
    componenti.some((studente) =>
      storicoRepartiStudente(studente.id, coppie, storico, repartiFrequentati).has(reparto.id),
    )
  ) {
    violazioni.push("già frequentato da almeno uno studente");
  }
  if (reparto.capienza_massima !== null && occupazioneCorrente + componenti.length > reparto.capienza_massima) {
    violazioni.push("capienza massima superata");
  }
  const quota = quotaCanale(reparto);
  if (occupazioneCanaliCorrente && quota !== null) {
    const canali = contaCanali(componenti);
    for (const canale of ["A", "B"] as const) {
      if (canali[canale] && occupazioneCanaliCorrente[canale] + canali[canale] > quota) {
        violazioni.push(`posti del canale ${canale} esauriti (${quota} su ${reparto.capienza_massima})`);
      }
    }
  }
  if (!reparto.attivo) violazioni.push("reparto non attivo");
  return { valida: violazioni.length === 0, violazioni };
}

export function generaRotazione({
  coppie,
  studenti,
  reparti,
  storico,
  repartiFrequentati = [],
  coppieSelezionate,
  occupazioneIniziale = new Map<string, number>(),
  dividiCanali = false,
  occupazioneCanaliIniziale = new Map<string, OccupazioneCanali>(),
}: {
  coppie: CoppiaStudenti[];
  studenti: Studente[];
  reparti: Reparto[];
  storico: Assegnazione[];
  repartiFrequentati?: RepartoFrequentato[];
  coppieSelezionate?: string[];
  occupazioneIniziale?: Map<string, number>;
  /** Divide a metà la capienza di ogni reparto fra Canale A e Canale B. */
  dividiCanali?: boolean;
  occupazioneCanaliIniziale?: Map<string, OccupazioneCanali>;
}): PropostaAssegnazione[] {
  const occupazione = new Map(reparti.map((reparto) => [reparto.id, occupazioneIniziale.get(reparto.id) ?? 0]));
  const occupazioneCanali = new Map(reparti.map((reparto) => [reparto.id, { ...(occupazioneCanaliIniziale.get(reparto.id) ?? { A: 0, B: 0 }) }]));
  const canaliDi = (id: string) => (dividiCanali ? occupazioneCanali.get(id) : undefined);
  const attive = coppie.filter((coppia) => {
    const componenti = studentiDellaCoppia(coppia, studenti);
    return (!coppieSelezionate || coppieSelezionate.includes(coppia.id)) && coppia.attiva && componenti.length >= 1 && componenti.length === idsStudentiCoppia(coppia).length && new Set(idsStudentiCoppia(coppia)).size === componenti.length && componenti.every((studente) => studente.ctrl_status === 0);
  });

  const candidati = attive.map((coppia) => ({
    coppia,
    reparti: reparti.filter((reparto) =>
      validaAssegnazione(
        coppia,
        reparto,
        studenti,
        coppie,
        storico,
        occupazione.get(reparto.id) ?? 0,
        repartiFrequentati,
        canaliDi(reparto.id),
      ).valida,
    ),
  }));

  candidati.sort((a, b) => a.reparti.length - b.reparti.length);

  // Solo per bilanciare le destinazioni: un reparto senza limite non ha
  // occupazione percentuale zero per sempre. Questo riferimento NON è un tetto.
  const riferimentoSenzaLimite = Math.max(2, ...reparti.filter((r) => r.attivo).map((r) => r.capienza_massima ?? 0));

  return candidati.map(({ coppia }) => {
    const validi = reparti
      .filter((reparto) =>
        validaAssegnazione(
          coppia,
          reparto,
          studenti,
          coppie,
          storico,
          occupazione.get(reparto.id) ?? 0,
          repartiFrequentati,
          canaliDi(reparto.id),
        ).valida,
      )
      .sort((a, b) => {
        const aRapporto = (occupazione.get(a.id) ?? 0) / (a.capienza_massima ?? riferimentoSenzaLimite);
        const bRapporto = (occupazione.get(b.id) ?? 0) / (b.capienza_massima ?? riferimentoSenzaLimite);
        return aRapporto - bRapporto || a.nome.localeCompare(b.nome);
      });

    const scelto = validi[0];
    if (!scelto) {
      return {
        coppia_id: coppia.id,
        reparto_id: null,
        stato: "non_risolta" as const,
        avvisi: ["Nessun reparto valido disponibile"],
      };
    }
    const componenti = studentiDellaCoppia(coppia, studenti);
    occupazione.set(scelto.id, (occupazione.get(scelto.id) ?? 0) + componenti.length);
    const canali = contaCanali(componenti);
    const precedenti = occupazioneCanali.get(scelto.id) ?? { A: 0, B: 0 };
    occupazioneCanali.set(scelto.id, { A: precedenti.A + canali.A, B: precedenti.B + canali.B });
    return {
      coppia_id: coppia.id,
      reparto_id: scelto.id,
      stato: "valida" as const,
      avvisi: [],
    };
  });
}

export function dataOggiRoma(data = new Date()): string {
  const parti = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(data);
  return ["year", "month", "day"].map((tipo) => parti.find((p) => p.type === tipo)?.value).join("-");
}

export function contestoPeriodo(dati: DatiGestionale, periodo: PeriodoRotazione) {
  const precedenti = new Set(dati.periodi.filter((p) => p.data_fine < periodo.data_inizio).map((p) => p.id));
  const sovrapposti = dati.periodi.filter((p) => p.id !== periodo.id && p.data_inizio <= periodo.data_fine && p.data_fine >= periodo.data_inizio);
  const giorni = [periodo.data_inizio, ...sovrapposti.map((p) => p.data_inizio).filter((d) => d >= periodo.data_inizio)];
  const occupazione = new Map<string, number>();
  const occupazioneCanali = new Map<string, OccupazioneCanali>();
  for (const giorno of giorni) {
    const presenti = new Set(sovrapposti.filter((p) => p.data_inizio <= giorno && p.data_fine >= giorno).map((p) => p.id));
    const assegnazioniGiorno = dati.assegnazioni.filter((a) => presenti.has(a.periodo_rotazione_id));
    const inGiornata = calcolaOccupazioneReparti(dati.reparti, assegnazioniGiorno, dati.coppie);
    for (const [id, numero] of inGiornata) occupazione.set(id, Math.max(numero, occupazione.get(id) ?? 0));
    for (const [id, canali] of calcolaOccupazioneCanali(dati.reparti, assegnazioniGiorno, dati.coppie, dati.studenti)) {
      const massimo = occupazioneCanali.get(id) ?? { A: 0, B: 0 };
      occupazioneCanali.set(id, { A: Math.max(massimo.A, canali.A), B: Math.max(massimo.B, canali.B) });
    }
  }
  // Non assegnare a un periodo anteriore all'immatricolazione. Il corso è quello
  // all'inizio del tirocinio, così anteprima e controlli PostgreSQL coincidono.
  const dataInizio = new Date(`${periodo.data_inizio}T12:00:00Z`);
  const annoPeriodo = calcolaAnnoAccademicoCorrente(dataInizio);
  const studenti = aggiornaCorsiStudenti(dati.studenti.filter((s) => s.anno_accademico <= annoPeriodo), dataInizio);
  return { storico: dati.assegnazioni.filter((a) => precedenti.has(a.periodo_rotazione_id)), repartiFrequentati: dati.reparti_frequentati, occupazione, occupazioneCanali, dividiCanali: Boolean(periodo.dividi_canali), studenti };
}

export function rivalidaProposte(dati: DatiGestionale, periodo: PeriodoRotazione, proposte: PropostaAssegnazione[]): PropostaAssegnazione[] {
  const { storico, repartiFrequentati, occupazione, occupazioneCanali, dividiCanali, studenti } = contestoPeriodo(dati, periodo);
  return proposte.map((p) => {
    const coppia = dati.coppie.find((c) => c.id === p.coppia_id);
    const reparto = dati.reparti.find((r) => r.id === p.reparto_id);
    if (!coppia || !reparto) return { ...p, stato: "non_risolta", avvisi: ["Nessun reparto assegnato"] };
    const altre = proposte
      .filter((a) => a.coppia_id !== p.coppia_id && a.reparto_id === p.reparto_id)
      .reduce((totale, proposta) => {
        const altraCoppia = dati.coppie.find((c) => c.id === proposta.coppia_id);
        return totale + (altraCoppia ? studentiDellaCoppia(altraCoppia, studenti).length : 0);
      }, 0);
    let canaliCorrenti: OccupazioneCanali | undefined;
    if (dividiCanali) {
      const altriCanali = contaCanali(proposte
        .filter((a) => a.coppia_id !== p.coppia_id && a.reparto_id === p.reparto_id)
        .flatMap((proposta) => {
          const altraCoppia = dati.coppie.find((c) => c.id === proposta.coppia_id);
          return altraCoppia ? studentiDellaCoppia(altraCoppia, studenti) : [];
        }));
      const base = occupazioneCanali.get(reparto.id) ?? { A: 0, B: 0 };
      canaliCorrenti = { A: base.A + altriCanali.A, B: base.B + altriCanali.B };
    }
    const esito = validaAssegnazione(coppia, reparto, studenti, dati.coppie, storico, (occupazione.get(reparto.id) ?? 0) + altre, repartiFrequentati, canaliCorrenti);
    const avvisi = [...esito.violazioni, ...(!coppia.attiva ? ["coppia non più attiva"] : [])];
    return { ...p, stato: avvisi.length ? "non_risolta" : "valida", avvisi };
  });
}
