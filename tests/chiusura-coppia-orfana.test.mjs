import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("chiusura studente: termina la coppia completa e crea l'orfana del compagno", async () => {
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
        data_fine date
      );
    `);
    const migrazione = await readFile(new URL("../supabase/09_chiusura_studente_coppia_orfana.sql", import.meta.url), "utf8");
    await db.exec(migrazione);
    await db.exec(migrazione);

    const studenti = (await db.query("insert into public.studenti(nome) values ('Uno'),('Due'),('Tre') returning *")).rows;
    const coppia = (await db.query(
      "insert into public.coppie_studenti(studente_1_id,studente_2_id) values ($1,$2) returning *",
      [studenti[0].id, studenti[1].id],
    )).rows[0];

    await db.query("select public.chiudi_studente($1)", [studenti[0].id]);
    const storico = (await db.query("select * from public.coppie_studenti where id=$1", [coppia.id])).rows[0];
    assert.equal(storico.attiva, false);
    assert.ok(storico.data_fine);

    const orfane = (await db.query("select * from public.coppie_studenti where attiva order by data_creazione,id")).rows;
    assert.equal(orfane.length, 1);
    assert.equal(orfane[0].studente_1_id, studenti[1].id);
    assert.equal(orfane[0].studente_2_id, null);

    // Ripetere la chiusura non deve creare duplicati.
    await db.query("select public.chiudi_studente($1)", [studenti[0].id]);
    assert.equal((await db.query("select count(*)::integer n from public.coppie_studenti where attiva")).rows[0].n, 1);

    // Chiudendo il componente di una coppia già orfana, questa viene terminata
    // senza generare un'altra coppia.
    await db.query("update public.studenti set ctrl_status=1 where id=$1", [studenti[1].id]);
    assert.equal((await db.query("select count(*)::integer n from public.coppie_studenti where attiva")).rows[0].n, 0);
    assert.equal((await db.query("select count(*)::integer n from public.coppie_studenti")).rows[0].n, 2);

    // Vale anche quando lo studente chiuso è memorizzato come secondo membro.
    const quarta = (await db.query("insert into public.studenti(nome) values ('Quattro') returning *")).rows[0];
    await db.query(
      "insert into public.coppie_studenti(studente_1_id,studente_2_id) values ($1,$2)",
      [studenti[2].id, quarta.id],
    );
    await db.query("update public.studenti set ctrl_status=1 where id=$1", [quarta.id]);
    const orfanaTre = (await db.query("select * from public.coppie_studenti where attiva")).rows;
    assert.equal(orfanaTre.length, 1);
    assert.equal(orfanaTre[0].studente_1_id, studenti[2].id);
    assert.equal(orfanaTre[0].studente_2_id, null);
  } finally {
    await db.close();
  }
});
