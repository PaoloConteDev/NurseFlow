import { recuperaClientSupabase } from "./supabase";
import type { BloccoCorso, Materia, Docente, Insegnamento, Lezione, DatiDidattica } from "./didattica";

type TabelleDidattica = { blocchi_corso: BloccoCorso; materie: Materia; docenti: Docente; insegnamenti: Insegnamento; lezioni: Lezione };

async function leggi<T>(tabella: string): Promise<T[]> {
  const righe: T[] = [];
  for (let da = 0; ; da += 500) {
    const { data, error } = await recuperaClientSupabase().from(tabella).select("*").order("id").range(da, da + 499);
    if (error) throw error;
    righe.push(...data as T[]);
    if (data.length < 500) return righe;
  }
}

export async function recuperaDidattica(): Promise<DatiDidattica> {
  const [blocchi, materie, docenti, insegnamenti, lezioni] = await Promise.all([
    leggi<BloccoCorso>("blocchi_corso"), leggi<Materia>("materie"), leggi<Docente>("docenti"), leggi<Insegnamento>("insegnamenti"), leggi<Lezione>("lezioni"),
  ]);
  return { blocchi: blocchi.sort((a, b) => a.anno_corso - b.anno_corso || a.codice.localeCompare(b.codice)), materie, docenti: docenti.sort((a, b) => a.cognome.localeCompare(b.cognome)), insegnamenti, lezioni };
}

export async function salvaDidattica<K extends keyof TabelleDidattica>(tabella: K, riga: Omit<TabelleDidattica[K], "id"> & { id?: string }) {
  const { id, ...campi } = riga;
  const client = recuperaClientSupabase();
  const richiesta = id ? client.from(tabella).update(campi).eq("id", id) : client.from(tabella).insert(campi);
  const { error } = await richiesta.select("id").single();
  if (error) throw error;
}
