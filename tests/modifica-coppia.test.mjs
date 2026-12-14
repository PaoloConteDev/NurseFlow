import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("modifica coppia: conserva lo storico e crea una nuova coppia attiva", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create table public.studenti (
        id uuid primary key default gen_random_uuid(),
        nome text not null,
        ctrl_status smallint not null default 0
      );
      create table public.coppie_studenti (
        id uuid primary key default gen_random_uuid(),
        studente_1_id uuid not null references public.studenti(id),
        studente_2_id uuid references public.studenti(id),
        attiva boolean not null default true,
        data_creazione date not null default current_date,
        data_fine date,
        note text
      );
      create table public.assegnazioni (
        id uuid primary key default gen_random_uuid(),
        coppia_id uuid not null references public.coppie_studenti(id)
      );
    `);
    const migrazione = await readFile(new URL("../supabase/10_modifica_coppia.sql", import.meta.url), "utf8");
    await db.exec(migrazione);
    await db.exec(migrazione);

    const studenti = (await db.query("insert into public.studenti(nome) values ('Uno'),('Due'),('Tre'),('Quattro') returning *")).rows;
    const originale = (await db.query(
      "insert into public.coppie_studenti(studente_1_id,studente_2_id,note) values ($1,$2,'Nota') returning *",
      [studenti[0].id, studenti[1].id],
    )).rows[0];
    await db.query("insert into public.assegnazioni(coppia_id) values ($1)", [originale.id]);

    const nuovaId = (await db.query("select public.modifica_coppia($1,$2,$3) id", [originale.id, studenti[0].id, studenti[2].id])).rows[0].id;
    const storico = (await db.query("select * from public.coppie_studenti where id=$1", [originale.id])).rows[0];
    const nuova = (await db.query("select * from public.coppie_studenti where id=$1", [nuovaId])).rows[0];
    assert.equal(storico.attiva, false);
    assert.ok(storico.data_fine);
    assert.equal(nuova.attiva, true);
    assert.equal(nuova.studente_1_id, studenti[0].id);
    assert.equal(nuova.studente_2_id, studenti[2].id);
    assert.equal(nuova.note, "Nota");
    assert.equal((await db.query("select coppia_id from public.assegnazioni")).rows[0].coppia_id, originale.id);

    const stessoId = (await db.query("select public.modifica_coppia($1,$2,$3) id", [nuova.id, studenti[2].id, studenti[0].id])).rows[0].id;
    assert.equal(stessoId, nuova.id);
    assert.equal((await db.query("select count(*)::integer n from public.coppie_studenti")).rows[0].n, 2);

    const orfanaId = (await db.query("select public.modifica_coppia($1,$2,null) id", [nuova.id, studenti[2].id])).rows[0].id;
    const orfana = (await db.query("select * from public.coppie_studenti where id=$1", [orfanaId])).rows[0];
    assert.equal(orfana.studente_1_id, studenti[2].id);
    assert.equal(orfana.studente_2_id, null);

    const altra = (await db.query(
      "insert into public.coppie_studenti(studente_1_id,studente_2_id) values ($1,$2) returning *",
      [studenti[0].id, studenti[3].id],
    )).rows[0];
    await assert.rejects(
      db.query("select public.modifica_coppia($1,$2,$3)", [orfana.id, studenti[2].id, studenti[3].id]),
      /già a un’altra coppia attiva/,
    );
    assert.equal((await db.query("select attiva from public.coppie_studenti where id=$1", [orfana.id])).rows[0].attiva, true);
    assert.equal((await db.query("select attiva from public.coppie_studenti where id=$1", [altra.id])).rows[0].attiva, true);

    await db.query("update public.studenti set ctrl_status=1 where id=$1", [studenti[1].id]);
    await assert.rejects(
      db.query("select public.modifica_coppia($1,$2,$3)", [orfana.id, studenti[2].id, studenti[1].id]),
      /soltanto studenti attivi/,
    );
  } finally {
    await db.close();
  }
});
