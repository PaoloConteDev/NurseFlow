import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { calcolaAnnoCorsoDaImmatricolazione } from "../lib/rotazione/motore.ts";

test("migrazione novembre: ripetibile, corso SQL coerente con app, dati e permessi invariati", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role authenticated;
      create type public.anno_corso as enum ('1','2','3','X');
      create function public.calcola_anno_corso_immatricolazione(immatricolazione text, riferimento date default (now() at time zone 'Europe/Rome')::date)
        returns public.anno_corso language sql stable as $$ select '1'::public.anno_corso $$;
      revoke all on function public.calcola_anno_corso_immatricolazione(text,date) from public;
      grant execute on function public.calcola_anno_corso_immatricolazione(text,date) to authenticated;
      create table public.studenti(id integer primary key, anno_accademico text, anno_corso public.anno_corso);
      insert into public.studenti values(1,'2025/2026','1');`);
    const prima = (await db.query("select * from public.studenti")).rows;
    const migrazione = await readFile(new URL("../supabase/13_anno_accademico_novembre.sql", import.meta.url), "utf8");
    await db.exec(migrazione); await db.exec(migrazione);
    for (const data of ["2025-11-01", "2026-09-01", "2026-10-31", "2026-11-01", "2027-10-31", "2027-11-01", "2028-11-01"]) {
      const risultato = await db.query("select public.calcola_anno_corso_immatricolazione('2025/2026',$1::date) corso", [data]);
      assert.equal(risultato.rows[0].corso, calcolaAnnoCorsoDaImmatricolazione("2025/2026", new Date(`${data}T12:00:00Z`)));
    }
    await assert.rejects(db.query("select public.calcola_anno_corso_immatricolazione('2025/2027')"), /anni consecutivi/);
    await assert.rejects(db.query("select public.calcola_anno_corso_immatricolazione('2025/2026','2025-10-31')"), /futuro/);
    assert.deepEqual((await db.query("select * from public.studenti")).rows, prima);
    assert.equal((await db.query("select has_function_privilege('authenticated','public.calcola_anno_corso_immatricolazione(text,date)','execute') ok")).rows[0].ok, true);
    assert.equal((await db.query("select pg_get_function_result('public.calcola_anno_corso_immatricolazione(text,date)'::regprocedure) risultato")).rows[0].risultato, "anno_corso");
  } finally { await db.close(); }
});
