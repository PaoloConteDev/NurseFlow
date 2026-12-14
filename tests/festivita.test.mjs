import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { contaGiorni, festivitaDelGiorno, festivitaNazionali, pasqua, validaDataNonFestiva, validaFestivita } from "../lib/festivita.ts";

const feste = [
  { id: "1", data_inizio: "2026-12-08", data_fine: "2026-12-08", descrizione: "Immacolata" },
  { id: "2", data_inizio: "2026-12-23", data_fine: "2027-01-06", descrizione: "Vacanze di Natale" },
  { id: "3", data_inizio: "2027-04-25", data_fine: "2027-04-25", descrizione: "  " },
];

test("festività: giorni singoli e intervalli con estremi inclusi", () => {
  assert.equal(festivitaDelGiorno("2026-12-08", feste)?.id, "1");
  assert.equal(festivitaDelGiorno("2026-12-07", feste), undefined);
  for (const data of ["2026-12-23", "2026-12-31", "2027-01-06"]) assert.equal(festivitaDelGiorno(data, feste)?.id, "2");
  assert.equal(festivitaDelGiorno("2027-01-07", feste), undefined);
  assert.throws(() => validaDataNonFestiva("2027-01-02", feste), /giorno festivo \(Vacanze di Natale\)/);
  assert.throws(() => validaDataNonFestiva("2027-04-25", feste), /giorno festivo \(festività\)/);
  assert.doesNotThrow(() => validaDataNonFestiva("2026-12-09", feste));
  assert.deepEqual(feste.map(contaGiorni), [1, 15, 1]);
});

test("festività: intervallo valido e senza lezioni già programmate", () => {
  assert.doesNotThrow(() => validaFestivita("2026-12-08", "2026-12-08", []));
  assert.throws(() => validaFestivita("2026-12-09", "2026-12-08", []), /fine non può precedere/);
  assert.throws(() => validaFestivita("", "2026-12-08", []), /Indica le date/);
  assert.throws(() => validaFestivita("2026-12-01", "2026-12-10", [{ data: "2026-12-10" }, { data: "2026-12-11" }]), /1 lezioni già programmate/);
});

test("festività nazionali: date fisse, Pasquetta calcolata e San Francesco dal 2026", () => {
  assert.deepEqual([2024, 2025, 2026, 2027, 2028, 2038].map(pasqua), ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2038-04-25"]);
  const anno2027 = festivitaNazionali(2027);
  assert.equal(anno2027.length, 12);
  assert.deepEqual(anno2027.map((f) => f.data_inizio), ["2027-01-01", "2027-01-06", "2027-03-29", "2027-04-25", "2027-05-01", "2027-06-02", "2027-08-15", "2027-10-04", "2027-11-01", "2027-12-08", "2027-12-25", "2027-12-26"]);
  assert.equal(festivitaNazionali(2025).length, 11);
  assert.equal(festivitaDelGiorno("2027-03-29", [])?.descrizione, "Lunedì dell'Angelo (Pasquetta)");
  assert.equal(festivitaDelGiorno("2027-03-28", []), undefined);
  assert.throws(() => validaDataNonFestiva("2027-06-02", []), /giorno festivo \(Festa della Repubblica\)/);
  assert.throws(() => validaDataNonFestiva("2027-10-04", []), /San Francesco/);
  assert.doesNotThrow(() => validaDataNonFestiva("2025-10-04", []));
  assert.doesNotThrow(() => validaDataNonFestiva("2027-03-30", []));
});

// Contratto delle migrazioni precedenti simulato come in didattica.test.mjs; 14, 16 e 17 eseguite integralmente.
test("festività SQL: permessi, Log, blocco delle lezioni e delle festività sopra lezioni esistenti", async (t) => {
  const db = new PGlite();
  const utenti = {
    amministratore: "00000000-0000-4000-8000-000000000001",
    collaboratore: "00000000-0000-4000-8000-000000000002",
    visualizzatore: "00000000-0000-4000-8000-000000000003",
    senzaProfilo: "00000000-0000-4000-8000-000000000005",
  };
  async function ruolo(nome) {
    await db.exec("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [utenti[nome]]);
  }
  const lezione = (ins, data) => db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,$2,'09:00','10:00') returning id", [ins, data]);
  try {
    await db.exec(`create role authenticated; create role anon; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth,public to authenticated,anon;
      create table public.profili(id uuid primary key,ruolo text);
      create function public.utente_amministratore() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from profili where id=auth.uid() and ruolo='amministratore') $$;
      create function public.utente_puo_leggere() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from profili where id=auth.uid() and ruolo in ('amministratore','collaboratore','visualizzatore')) $$;
      create function public.utente_puo_scrivere() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from profili where id=auth.uid() and ruolo in ('amministratore','collaboratore')) $$;
      create table public.studenti(id uuid primary key default gen_random_uuid(),nome text);
      create table public.reparti(id uuid primary key default gen_random_uuid(),nome text);
      create table public.reparti_frequentati(id uuid primary key default gen_random_uuid(),studente_id uuid references public.studenti(id));
      create table public.log_operazioni(id uuid default gen_random_uuid(),entita text,operazione text);
      create function public.registra_modifica_gestionale() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into log_operazioni(entita,operazione) values(tg_table_name,tg_op); return null; end $$;
    `);
    for (const [nome, id] of Object.entries(utenti).filter(([nome]) => nome !== "senzaProfilo")) await db.query("insert into profili values($1,$2)", [id, nome]);
    for (const file of ["14_didattica.sql", "16_lezioni_no_weekend.sql"]) await db.exec(await readFile(new URL(`../supabase/${file}`, import.meta.url), "utf8"));
    const sql17 = await readFile(new URL("../supabase/17_festivita.sql", import.meta.url), "utf8");
    await db.exec(sql17); await db.exec(sql17);
    const sql18 = await readFile(new URL("../supabase/18_festivita_nazionali.sql", import.meta.url), "utf8");
    await db.exec(sql18); await db.exec(sql18);

    await ruolo("amministratore");
    const blocco = (await db.query("insert into blocchi_corso(nome,codice,anno_corso) values('Primo','B1',1) returning id")).rows[0].id;
    const materia = (await db.query("insert into materie(blocco_id,settore,nome) values($1,'MED/45','Infermieristica generale') returning id", [blocco])).rows[0].id;
    const docente = (await db.query("insert into docenti(nome,cognome) values('Anna','Bianchi') returning id")).rows[0].id;
    const ins = (await db.query("insert into insegnamenti(materia_id,docente_id,anno_accademico,canale) values($1,$2,'2026/2027','A') returning id", [materia, docente])).rows[0].id;
    const esistente = (await lezione(ins, "2026-12-10")).rows[0].id;
    let natale;

    await t.test("amministratore gestisce le festività; il database rifiuta intervalli invertiti e festività sopra lezioni", async () => {
      await ruolo("amministratore");
      await db.query("insert into festivita(data_inizio,data_fine,descrizione) values('2026-12-08','2026-12-08','Immacolata')");
      natale = (await db.query("insert into festivita(data_inizio,data_fine,descrizione) values('2026-12-23','2027-01-06','Vacanze di Natale') returning id")).rows[0].id;
      await assert.rejects(db.query("insert into festivita(data_inizio,data_fine) values('2027-02-10','2027-02-09')"), /festivita_intervallo/);
      await assert.rejects(db.query("insert into festivita(data_inizio,data_fine,descrizione) values('2026-12-09','2026-12-11','Ponte')"), /1 lezioni già programmate/);
      await assert.rejects(db.query("update festivita set data_inizio='2026-12-10' where id=$1", [natale]), /lezioni già programmate/);
      await db.query("update festivita set descrizione='Natale' where id=$1", [natale]);
    });

    await t.test("niente lezioni nei giorni festivi, né nuove né spostate; il weekend resta bloccato", async () => {
      await ruolo("collaboratore");
      for (const data of ["2026-12-08", "2026-12-23", "2026-12-31", "2027-01-06"]) await assert.rejects(lezione(ins, data), /giorno festivo/);
      await assert.rejects(lezione(ins, "2027-01-04"), /giorno festivo \(Natale\)/);
      await assert.rejects(db.query("update lezioni set data='2026-12-28' where id=$1", [esistente]), /giorno festivo/);
      await assert.rejects(lezione(ins, "2026-12-12"), /sabato o domenica/);
      await assert.rejects(lezione(ins, "2027-11-02"), /anno accademico/);
      await lezione(ins, "2027-01-07");
      await db.query("update lezioni set aula='Aula 2' where id=$1", [esistente]);
    });

    await t.test("migrazione 18: festività nazionali bloccate senza inserirle, Pasquetta compresa", async () => {
      await db.exec("reset role");
      assert.deepEqual((await db.query("select public.data_pasqua(y)::text p from unnest(array[2024,2025,2026,2027,2028,2038]) y")).rows.map((r) => r.p), ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2038-04-25"]);
      await ruolo("collaboratore");
      for (const [data, nome] of [["2027-03-29", "Pasquetta"], ["2027-06-02", "Repubblica"], ["2027-10-04", "San Francesco"], ["2026-12-08", "Immacolata"]]) await assert.rejects(lezione(ins, data), new RegExp(`giorno festivo \\(.*${nome}`));
      await lezione(ins, "2027-03-30");
      await db.exec("reset role");
    });
    await t.test("collaboratori e visualizzatori leggono soltanto; senza profilo e anonimo non vedono nulla", async () => {
      for (const nome of ["collaboratore", "visualizzatore"]) {
        await ruolo(nome);
        assert.equal((await db.query("select * from festivita")).rows.length, 2);
        await assert.rejects(db.query("insert into festivita(data_inizio,data_fine) values('2027-03-01','2027-03-01')"), /row-level security/);
        assert.equal((await db.query("update festivita set descrizione='X' returning id")).rows.length, 0);
        assert.equal((await db.query("delete from festivita returning id")).rows.length, 0);
      }
      await ruolo("senzaProfilo");
      assert.equal((await db.query("select * from festivita")).rows.length, 0);
      await db.exec("set role anon"); await assert.rejects(db.query("select * from festivita"), /permission denied/);
    });

    await t.test("eliminata la festività, le lezioni tornano possibili; ogni modifica finisce nel Log", async () => {
      await ruolo("amministratore");
      await db.query("delete from festivita where id=$1", [natale]);
      await ruolo("collaboratore");
      await lezione(ins, "2026-12-28");
      await db.exec("reset role");
      const eventi = (await db.query("select operazione from log_operazioni where entita='festivita'")).rows.map((r) => r.operazione).sort();
      assert.deepEqual(eventi, ["DELETE", "INSERT", "INSERT", "UPDATE"]);
    });
  } finally { await db.close(); }
});
