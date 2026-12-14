import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

// Fixture autonoma del contratto precedente: lo schema SQL completo non è
// presente in questo checkout. La conferma simulata applica capienza e unicità;
// i test verificano migrazione, permessi, espansione e rollback della nuova RPC.
test("migrazione gruppi: compatibilità, conferma atomica e conservazione dello storico", async (t) => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create function public.utente_amministratore() returns boolean language sql stable as $$ select current_setting('test.ruolo', true) = 'admin' $$;
      create function public.utente_puo_leggere() returns boolean language sql stable as $$ select current_setting('test.ruolo', true) in ('admin','viewer') $$;
      create table public.studenti(id uuid primary key default gen_random_uuid(), nome text, ctrl_status smallint not null default 0);
      create table public.coppie_studenti(id uuid primary key default gen_random_uuid(), studente_1_id uuid not null references public.studenti(id), studente_2_id uuid references public.studenti(id), attiva boolean not null default true, data_creazione date default current_date, data_fine date, note text);
      create table public.reparti(id uuid primary key default gen_random_uuid(), capienza_massima integer);
      create table public.periodi_rotazione(id uuid primary key default gen_random_uuid(), stato text default 'bozza');
      create table public.assegnazioni(id uuid primary key default gen_random_uuid(), periodo_rotazione_id uuid references public.periodi_rotazione(id), reparto_id uuid references public.reparti(id), coppia_id uuid references public.coppie_studenti(id), studente_id uuid references public.studenti(id), forzatura_regole boolean default false, unique(periodo_rotazione_id,studente_id));
      create function public.conferma_rotazione(p_periodo_rotazione_id uuid, p_assegnazioni jsonb) returns integer language plpgsql security definer set search_path = public as $$
      declare v jsonb; n integer := 0; cap integer; occupati integer;
      begin
        perform id from public.periodi_rotazione where id = p_periodo_rotazione_id and stato = 'bozza' for update;
        if not found then raise exception 'Periodo non in bozza'; end if;
        for v in select value from jsonb_array_elements(p_assegnazioni) loop
          if v->>'studente_id' is not null and not exists (select 1 from public.studenti where id = (v->>'studente_id')::uuid and ctrl_status = 0) then raise exception 'Studente chiuso'; end if;
          select capienza_massima into cap from public.reparti where id = (v->>'reparto_id')::uuid;
          select coalesce(sum(case when coppia_id is null then 1 else 2 end),0) into occupati from public.assegnazioni where periodo_rotazione_id = p_periodo_rotazione_id and reparto_id = (v->>'reparto_id')::uuid;
          if cap is not null and occupati + (case when v->>'coppia_id' is null then 1 else 2 end) > cap and not coalesce((v->>'forzatura_regole')::boolean, false) then raise exception 'capienza superata'; end if;
          insert into public.assegnazioni(periodo_rotazione_id,reparto_id,coppia_id,studente_id,forzatura_regole) values (p_periodo_rotazione_id,(v->>'reparto_id')::uuid,(v->>'coppia_id')::uuid,(v->>'studente_id')::uuid,coalesce((v->>'forzatura_regole')::boolean,false));
          n := n+1;
        end loop;
        update public.periodi_rotazione set stato = 'generata' where id = p_periodo_rotazione_id;
        return n;
      end; $$;
      grant usage on schema public to authenticated, anon;
      grant select, insert, update on public.studenti,public.coppie_studenti to authenticated;
      alter table public.studenti enable row level security;
      alter table public.coppie_studenti enable row level security;
      create policy lettura on public.studenti for select to authenticated using (public.utente_puo_leggere());
      create policy lettura on public.coppie_studenti for select to authenticated using (public.utente_puo_leggere());
      create policy scrittura on public.studenti for all to authenticated using (public.utente_amministratore()) with check (public.utente_amministratore());
      create policy scrittura on public.coppie_studenti for all to authenticated using (public.utente_amministratore()) with check (public.utente_amministratore());
      select set_config('test.ruolo','admin',false);
    `);
    const studenti = (await db.query("insert into public.studenti(nome) values ('Uno'),('Due'),('Tre'),('Quattro'),('Cinque'),('Sei'),('Sette') returning *")).rows;
    const ids = studenti.map((s) => s.id);
    const legacy = (await db.query("insert into public.coppie_studenti(studente_1_id,studente_2_id) values ($1,$2) returning *", ids.slice(0,2))).rows[0];
    const migrazione = await readFile(new URL("../supabase/11_coppie_multiple.sql", import.meta.url), "utf8");
    await t.test("ripetibile e senza modifiche alle coppie preesistenti", async () => {
      await db.exec(migrazione); await db.exec(migrazione);
      const { studenti_aggiuntivi_ids, ...riga } = (await db.query("select * from public.coppie_studenti where id=$1", [legacy.id])).rows[0];
      assert.deepEqual(riga, legacy); assert.deepEqual(studenti_aggiuntivi_ids, []);
    });
    const salva = async (membri, c = null) => (await db.query("select public.salva_coppia_gruppo($1::uuid[],$2::uuid) id", [membri,c])).rows[0].id;
    await db.exec("set role authenticated");
    let gruppoId;
    await t.test("creazione e modifica di quattro componenti preservano i componenti storici", async () => {
      gruppoId = await salva(ids.slice(0,4), legacy.id);
      assert.notEqual(gruppoId, legacy.id);
      assert.equal((await db.query("select attiva from public.coppie_studenti where id=$1", [legacy.id])).rows[0].attiva, false);
      assert.deepEqual((await db.query("select public.componenti_coppia(c) ids from public.coppie_studenti c where id=$1", [gruppoId])).rows[0].ids, ids.slice(0,4));
      assert.equal(await salva(ids.slice(0,4).reverse(), gruppoId), gruppoId);
      await assert.rejects(db.query("update public.coppie_studenti set studenti_aggiuntivi_ids=$1 where id=$2", [[ids[4]],gruppoId]), /storici/);
      await assert.rejects(salva([ids[4],ids[3]]), /già/);
      await assert.rejects(salva([ids[4],ids[4]]), /distinti/);
      await assert.rejects(salva([]), /almeno/);
      await assert.rejects(salva(["00000000-0000-4000-8000-000000000099"]), /attivi/);
    });
    let periodo, reparto;
    await db.exec("reset role");
    reparto = (await db.query("insert into public.reparti(capienza_massima) values (3) returning id")).rows[0].id;
    periodo = (await db.query("insert into public.periodi_rotazione default values returning id")).rows[0].id;
    await db.exec("set role authenticated");
    const conferma = (voci) => db.query("select public.conferma_rotazione($1,$2::jsonb) n", [periodo,JSON.stringify(voci)]);
    const voce = { coppia_id: gruppoId, reparto_id: reparto };
    await t.test("conferma espande ogni componente e un errore annulla tutte le assegnazioni", async () => {
      await assert.rejects(conferma([voce]), /capienza/);
      await db.exec("reset role");
      assert.equal((await db.query("select count(*)::int n from public.assegnazioni")).rows[0].n, 0);
      assert.equal((await db.query("select stato from public.periodi_rotazione where id=$1", [periodo])).rows[0].stato, "bozza");
      await db.query("update public.reparti set capienza_massima=4 where id=$1", [reparto]);
      await db.exec("set role authenticated");
      await assert.rejects(conferma([voce,voce]), /unique|capienza/);
      assert.equal((await conferma([voce])).rows[0].n, 4);
      assert.equal((await db.query("select count(*)::int n from public.assegnazioni_gruppi where coppia_id=$1", [gruppoId])).rows[0].n, 4);
      await assert.rejects(db.query("select public.conferma_rotazione_base($1,'[]')", [periodo]), /permission denied/);
      await db.exec("reset role");
      assert.deepEqual((await db.query("select studente_id from public.assegnazioni order by studente_id")).rows.map((r) => r.studente_id), [...ids.slice(0,4)].sort());
      await db.exec("set role authenticated");
    });
    await t.test("chiusura del terzo componente mantiene uniti tutti gli altri e lascia lo storico invariato", async () => {
      await db.query("update public.studenti set ctrl_status=1 where id=$1", [ids[2]]);
      const nuova = (await db.query("select *, public.componenti_coppia(c) ids from public.coppie_studenti c where attiva")).rows[0];
      assert.deepEqual(nuova.ids, [ids[0],ids[1],ids[3]]);
      const storico = (await db.query("select attiva, public.componenti_coppia(c) ids from public.coppie_studenti c where id=$1", [gruppoId])).rows[0];
      assert.equal(storico.attiva, false); assert.deepEqual(storico.ids, ids.slice(0,4));
      await db.query("update public.studenti set ctrl_status=1 where id=any($1::uuid[])", [[ids[0],ids[1]]]);
      const orfana = (await db.query("select public.componenti_coppia(c) ids from public.coppie_studenti c where attiva")).rows[0];
      assert.deepEqual(orfana.ids, [ids[3]]);
      await db.query("update public.studenti set ctrl_status=1 where id=$1", [ids[3]]);
      assert.equal((await db.query("select count(*)::int n from public.coppie_studenti where attiva")).rows[0].n, 0);
      await db.exec("reset role");
      await assert.rejects(db.query("delete from public.studenti where id=$1", [ids[2]]), /componenti storici/);
      await assert.rejects(db.query("update public.studenti set id=gen_random_uuid() where id=$1", [ids[3]]), /componenti storici/);
      await db.exec("set role authenticated");
    });
    await t.test("errori in modifica fanno rollback; visualizzatore e anonimo non scrivono", async () => {
      const c = await salva(ids.slice(4,6));
      await assert.rejects(salva([ids[4],ids[2]], c), /attivi/);
      assert.equal((await db.query("select attiva from public.coppie_studenti where id=$1", [c])).rows[0].attiva, true);
      await db.query("select set_config('test.ruolo','viewer',false)");
      await assert.rejects(salva([ids[6]]), /amministratori/);
      await assert.rejects(conferma([voce]), /amministratori/);
      assert.equal((await db.query("select count(*)::int n from public.assegnazioni_gruppi")).rows[0].n, 4);
      await assert.rejects(db.query("insert into public.assegnazioni_gruppi values (gen_random_uuid(),$1)", [c]), /permission denied/);
      await db.exec("set role anon");
      await assert.rejects(salva([ids[6]]), /permission denied/);
      await assert.rejects(db.query("select * from public.assegnazioni_gruppi"), /permission denied/);
    });
  } finally { await db.close(); }
});
