import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eWeekend, filtraLezioni, limitiAnnoAccademico, validaDataLezione } from "../lib/didattica.ts";

test("calendario: separa anno accademico, canale e anno di corso", () => {
  const dati = {
    blocchi: [{ id: "b1", anno_corso: 1 }, { id: "b2", anno_corso: 2 }],
    materie: [{ id: "fisica", blocco_id: "b1" }, { id: "altra", blocco_id: "b2" }], docenti: [],
    insegnamenti: [
      { id: "a", materia_id: "fisica", anno_accademico: "2026/2027", canale: "A" },
      { id: "b", materia_id: "fisica", anno_accademico: "2026/2027", canale: "B" },
      { id: "storico", materia_id: "fisica", anno_accademico: "2025/2026", canale: "A" },
      { id: "secondo", materia_id: "altra", anno_accademico: "2026/2027", canale: "A" },
    ],
    lezioni: [
      { id: "2", insegnamento_id: "a", data: "2026-11-03", ora_inizio: "10:00" },
      { id: "1", insegnamento_id: "a", data: "2026-11-03", ora_inizio: "08:00" },
      { id: "3", insegnamento_id: "b", data: "2026-11-03", ora_inizio: "08:00" },
      { id: "4", insegnamento_id: "storico", data: "2025-11-03", ora_inizio: "08:00" },
      { id: "5", insegnamento_id: "secondo", data: "2026-11-03", ora_inizio: "09:00" },
    ],
  };
  assert.deepEqual(filtraLezioni(dati, "2026/2027", "A", "1").map((l) => l.id), ["1", "2"]);
  assert.deepEqual(filtraLezioni(dati, "2026/2027", "B", "tutti").map((l) => l.id), ["3"]);
  assert.deepEqual(filtraLezioni(dati, "2025/2026", "A", "tutti").map((l) => l.id), ["4"]);
  assert.deepEqual(filtraLezioni(dati, "2026/2027", "A", "tutti").map((l) => l.id), ["1", "5", "2"]);
  assert.deepEqual(limitiAnnoAccademico("2026/2027"), { inizio: "2026-11-01", fine: "2027-10-31" });
  for (const anno of ["2026/2028", "2026", "x/y"]) assert.throws(() => limitiAnnoAccademico(anno), /consecutivi/);
});

test("lezioni: sabato e domenica non sono ammessi", () => {
  assert.deepEqual(["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-18"].map(eWeekend), [true, true, false, false]);
  assert.throws(() => validaDataLezione("2026-12-13"), /sabato o domenica/);
  assert.doesNotThrow(() => validaDataLezione("2026-12-14"));
});

// Contratto delle migrazioni precedenti simulato; la 14 viene eseguita integralmente.
test("didattica SQL: vincoli, storico, Log e permessi effettivi", async (t) => {
  const db = new PGlite();
  const utenti = {
    amministratore: "00000000-0000-4000-8000-000000000001",
    collaboratore: "00000000-0000-4000-8000-000000000002",
    visualizzatore: "00000000-0000-4000-8000-000000000003",
    tutor: "00000000-0000-4000-8000-000000000004",
    senzaProfilo: "00000000-0000-4000-8000-000000000005",
  };
  async function ruolo(nome) {
    await db.exec("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [utenti[nome]]);
  }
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
      insert into public.studenti(nome) values('Studente esistente');
      insert into public.reparti(nome) values('Reparto esistente');
      create table public.log_operazioni(id uuid default gen_random_uuid(),entita text,operazione text);
      create function public.registra_modifica_gestionale() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into log_operazioni(entita,operazione) values(tg_table_name,tg_op); return null; end $$;
      create function public.chiudi_studente(p_id uuid) returns void language plpgsql security definer set search_path=public as $$ begin if not utente_puo_scrivere() then raise exception 'scrittura negata'; end if; update studenti set nome='Chiuso' where id=p_id; end $$;
      grant select,insert,update,delete on public.studenti,public.reparti,public.reparti_frequentati to authenticated;
    `);
    for (const [nome, id] of Object.entries(utenti).filter(([nome]) => nome !== "senzaProfilo")) await db.query("insert into profili values($1,$2)", [id, nome]);
    const prima = (await db.query("select * from studenti")).rows;
    const sql = await readFile(new URL("../supabase/14_didattica.sql", import.meta.url), "utf8");
    await db.exec(sql); await db.exec(sql);
    assert.deepEqual((await db.query("select * from studenti")).rows, prima);
    assert.equal((await db.query("select count(*)::int n from log_operazioni")).rows[0].n, 0);
    let blocco, materia, docente, incarico, lezione;
    await t.test("admin crea blocco, materie e docenti diversi per canale e anno", async () => {
      await ruolo("amministratore");
      blocco = (await db.query("insert into blocchi_corso(nome,codice,anno_corso) values('A.1 Nozioni di Fisica, Biochimica e Biologia','A5001',1) returning id")).rows[0].id;
      for (const [settore, nome] of [["FIS/07", "Fisica"], ["BIO/10", "Biochimica"], ["BIO/13", "Biologia Applicata"]]) {
        const riga = (await db.query("insert into materie(blocco_id,settore,nome) values($1,$2,$3) returning id", [blocco, settore, nome])).rows[0];
        if (settore === "FIS/07") materia = riga.id;
      }
      docente = (await db.query("insert into docenti(nome,cognome) values('Mario','Rossi') returning id")).rows[0].id;
      const altro = (await db.query("insert into docenti(nome,cognome) values('Anna','Verdi') returning id")).rows[0].id;
      incarico = (await db.query("insert into insegnamenti(materia_id,docente_id,anno_accademico,canale) values($1,$2,'2026/2027','A') returning id", [materia, docente])).rows[0].id;
      await db.query("insert into insegnamenti(materia_id,docente_id,anno_accademico,canale) values($1,$2,'2026/2027','B'),($1,$2,'2025/2026','A')", [materia, altro]);
      assert.equal((await db.query("select * from insegnamenti")).rows.length, 3);
      await assert.rejects(db.query("insert into blocchi_corso(nome,codice,anno_corso) values('Duplicato','A5001',2)"), /unique/);
      await assert.rejects(db.query("insert into blocchi_corso(nome,codice,anno_corso) values('Altro','A5002',4)"), /check/);
      await assert.rejects(db.query("insert into insegnamenti(materia_id,docente_id,anno_accademico,canale) values($1,$2,'2026/2028','A')", [materia, docente]), /check/);
      await assert.rejects(db.query("insert into materie(blocco_id,settore,nome) values(gen_random_uuid(),'X','Orfana')"), /foreign key/);
    });
    await t.test("collaboratore gestisce lezioni ma non modifica anagrafica, neppure tramite RPC", async () => {
      await ruolo("collaboratore");
      assert.equal((await db.query("select * from materie")).rows.length, 3);
      for (const query of ["insert into docenti(nome,cognome) values('X','Y')", "insert into blocchi_corso(nome,codice,anno_corso) values('X','Y',1)", "insert into studenti(nome) values('X')", "update studenti set nome='X'", "update reparti set nome='X'"]) await assert.rejects(db.query(query), /row-level security|Anagrafica riservata/);
      await assert.rejects(db.query("select chiudi_studente($1)", [prima[0].id]), /Anagrafica riservata/);
      await assert.rejects(db.query("insert into reparti_frequentati(studente_id) values($1)", [prima[0].id]), /Anagrafica riservata/);
      assert.equal((await db.query("update docenti set nome='Negato' returning id")).rows.length, 0);
      lezione = (await db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine,aula) values($1,'2026-11-01','09:00','11:00','Aula 1') returning id", [incarico])).rows[0].id;
      await db.query("update lezioni set aula='Aula 2' where id=$1", [lezione]);
      await db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,'2027-10-31','09:00','10:00')", [incarico]);
      for (const data of ["2026-10-31", "2027-11-01"]) await assert.rejects(db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,$2,'09:00','10:00')", [incarico, data]), /anno accademico/);
      await assert.rejects(db.query("update lezioni set ora_fine='08:00' where id=$1", [lezione]), /check/);
    });
    await t.test("sola lettura, tutor, account senza profilo e anonimo", async () => {
      await ruolo("visualizzatore");
      assert.equal((await db.query("select * from lezioni")).rows.length, 2);
      await assert.rejects(db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,'2027-01-01','09:00','10:00')", [incarico]), /row-level security/);
      assert.equal((await db.query("update lezioni set aula='Negato' returning id")).rows.length, 0);
      for (const nome of ["tutor", "senzaProfilo"]) { await ruolo(nome); assert.equal((await db.query("select * from lezioni")).rows.length, 0); assert.equal((await db.query("select * from blocchi_corso")).rows.length, 0); }
      await db.exec("set role anon"); await assert.rejects(db.query("select * from lezioni"), /permission denied/);
    });
    await t.test("anno con lezioni protetto, nessuna modifica pregressa e log conservato", async () => {
      await ruolo("amministratore");
      await assert.rejects(db.query("update insegnamenti set anno_accademico='2027/2028' where id=$1", [incarico]), /incompatibile/);
      assert.deepEqual((await db.query("select * from studenti")).rows, prima);
      await db.exec("reset role");
      const eventi = (await db.query("select * from log_operazioni")).rows;
      assert.ok(eventi.some((e) => e.entita === "lezioni" && e.operazione === "UPDATE"));
      const n = eventi.length;
      await db.exec(sql);
      assert.equal((await db.query("select count(*)::int n from log_operazioni")).rows[0].n, n);
    });
    await t.test("migrazione 16: niente lezioni nel weekend, le esistenti restano", async () => {
      const sql16 = await readFile(new URL("../supabase/16_lezioni_no_weekend.sql", import.meta.url), "utf8");
      await db.exec(sql16); await db.exec(sql16);
      await ruolo("collaboratore");
      for (const data of ["2026-11-07", "2026-11-08"]) await assert.rejects(db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,$2,'09:00','10:00')", [incarico, data]), /sabato o domenica/);
      const feriale = (await db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,'2026-11-09','09:00','10:00') returning id", [incarico])).rows[0].id;
      await assert.rejects(db.query("update lezioni set data='2026-11-14' where id=$1", [feriale]), /sabato o domenica/);
      await db.query("update lezioni set aula='Aula 3' where id=$1", [lezione]);
      await db.query("update lezioni set data='2026-11-02' where id=$1", [lezione]);
      for (const data of ["2026-10-31", "2027-11-02"]) await assert.rejects(db.query("insert into lezioni(insegnamento_id,data,ora_inizio,ora_fine) values($1,$2,'09:00','10:00')", [incarico, data]), /anno accademico/);
      await db.exec("reset role");
    });
  } finally { await db.close(); }
});
