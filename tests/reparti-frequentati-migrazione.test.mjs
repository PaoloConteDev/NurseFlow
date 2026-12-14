import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("migrazione reparti frequentati: salvataggio senza date e blocco duplicati", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create function public.utente_puo_leggere() returns boolean language sql stable as $$ select true $$;
      create function public.utente_amministratore() returns boolean language sql stable as $$ select true $$;
      create table public.studenti (id uuid primary key default gen_random_uuid());
      create table public.reparti (id uuid primary key default gen_random_uuid());
      create table public.coppie_studenti (
        id uuid primary key default gen_random_uuid(),
        studente_1_id uuid not null references public.studenti(id),
        studente_2_id uuid references public.studenti(id)
      );
      create table public.assegnazioni (
        id uuid primary key default gen_random_uuid(),
        reparto_id uuid not null references public.reparti(id),
        coppia_id uuid references public.coppie_studenti(id),
        studente_id uuid references public.studenti(id),
        tipo_assegnazione text not null default 'automatica',
        forzatura_regole boolean not null default false,
        motivo_forzatura text
      );
    `);
    const migrazione = await readFile(new URL("../supabase/08_reparti_frequentati_senza_date.sql", import.meta.url), "utf8");
    await db.exec(migrazione);
    await db.exec(migrazione);

    const s1 = (await db.query("insert into public.studenti default values returning id")).rows[0].id;
    const s2 = (await db.query("insert into public.studenti default values returning id")).rows[0].id;
    const reparto = (await db.query("insert into public.reparti default values returning id")).rows[0].id;
    const coppia = (await db.query("insert into public.coppie_studenti(studente_1_id,studente_2_id) values ($1,$2) returning id", [s1, s2])).rows[0].id;

    assert.equal((await db.query("select public.salva_reparti_frequentati($1,$2::uuid[]) totale", [s1, [reparto]])).rows[0].totale, 1);
    assert.equal((await db.query("select count(*)::integer n from public.reparti_frequentati")).rows[0].n, 1);
    await assert.rejects(db.query("insert into public.assegnazioni(reparto_id,coppia_id) values ($1,$2)", [reparto, coppia]), /già frequentato/);

    const forzata = (await db.query("insert into public.assegnazioni(reparto_id,coppia_id,forzatura_regole) values ($1,$2,true) returning *", [reparto, coppia])).rows[0];
    assert.equal(forzata.tipo_assegnazione, "manuale");
    assert.match(forzata.motivo_forzatura, /già frequentato/);

    await db.query("select public.salva_reparti_frequentati($1,'{}'::uuid[])", [s1]);
    assert.equal((await db.query("select count(*)::integer n from public.reparti_frequentati")).rows[0].n, 0);
  } finally {
    await db.close();
  }
});
