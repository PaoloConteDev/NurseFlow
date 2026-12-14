import { recuperaClientSupabase } from "./supabase";
import type { Festivita } from "./festivita";

export async function recuperaFestivita(): Promise<Festivita[]> {
  const { data, error } = await recuperaClientSupabase().from("festivita").select("*").order("data_inizio").range(0, 1999);
  if (error) throw error;
  return data as Festivita[];
}

export async function salvaFestivita(riga: Omit<Festivita, "id"> & { id?: string }) {
  const { id, ...campi } = riga;
  const client = recuperaClientSupabase();
  const richiesta = id ? client.from("festivita").update(campi).eq("id", id) : client.from("festivita").insert(campi);
  const { error } = await richiesta.select("id").single();
  if (error) throw error;
}

export async function eliminaFestivita(id: string) {
  const { error } = await recuperaClientSupabase().from("festivita").delete().eq("id", id).select("id").single();
  if (error) throw error;
}
