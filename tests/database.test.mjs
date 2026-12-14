import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

// Verifica supabase/schema.sql, l'esportazione completa dello schema in produzione
// (tutte le migrazioni fino alla 15). Lo script viene installato senza modifiche
// su un PostgreSQL vuoto in memoria, con una versione minima dello schema auth di Supabase.
// Le date dei periodi sono nel 2027 per non dipendere dal giorno in cui girano i test.
test("schema PostgreSQL completo: installazione, permessi per ruolo, coppie, rotazioni e Log", async (t) => {
  const db = new PGlite();
  const utenti = {
    admin: "00000000-0000-4000-8000-000000000001",
    collab: "00000000-0000-4000-8000-000000000002",
    viewer: "00000000-0000-4000-8000-000000000003",
    tutor: "00000000-0000-4000-8000-000000000004",
    senzaProfilo: "00000000-0000-4000-8000-000000000005",
  };
  const ruolo = async (id) => { await db.exec("set role authenticated"); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]); };
  const sistema = async () => { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub','',false)"); };
  const reset = async () => {
    await sistema();
    await db.exec("truncate public.assegnazioni_gruppi,public.assegnazioni,public.reparti_frequentati,public.coppie_studenti,public.studenti,public.periodi_rotazione,public.reparti,public.log_operazioni cascade");
    await ruolo(utenti.admin);
  };
  // Immatricolazione 2024/2025: 3° anno nei periodi del 2027. 2026/2027: 1° anno.
  const studente = async (nome, immatricolazione = "2024/2025", canale = "A") =>
    (await db.query("insert into public.studenti(nome,cognome,anno_accademico,gruppo) values ($1,'Test',$2,$3) returning *", [nome, immatricolazione, canale])).rows[0];
  const gruppo = async (...s) => (await db.query("select public.salva_coppia_gruppo($1::uuid[]) id", [s.map((x) => x.id)])).rows[0].id;
  const reparto = async (nome = "Medicina", minimo = 1, capienza = 8) =>
    (await db.query("insert into public.reparti(nome,anno_minimo_accesso,capienza_massima) values ($1,$2,$3) returning *", [nome, minimo, capienza])).rows[0];
  const periodo = async (inizio = "2027-01-01", fine = "2027-03-31") =>
    (await db.query("insert into public.periodi_rotazione(nome,data_inizio,data_fine) values ('Periodo',$1,$2) returning *", [inizio, fine])).rows[0];
  const voce = (coppia, r, forzatura = false) => ({ coppia_id: coppia, reparto_id: r.id, tipo_assegnazione: forzatura ? "manuale" : "automatica", forzatura_regole: forzatura });
  const conferma = (p, voci) => db.query("select public.conferma_rotazione($1,$2::jsonb) n", [p.id, JSON.stringify(voci)]);
  const conta = async (tabella) => (await db.query(`select count(*)::int n from public.${tabella}`)).rows[0].n;

  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key, email text, last_sign_in_at timestamptz, encrypted_password text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public, auth to authenticated, anon;`);
    const schema = await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8");

    await t.test("installazione su database vuoto: tabelle protette da RLS, policy, trigger e nessun permesso anonimo", async () => {
      await db.exec(schema);
      const tabelle = (await db.query("select relname, relrowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r' order by relname")).rows;
      assert.equal(tabelle.length, 14);
      assert.ok(tabelle.every((r) => r.relrowsecurity), "RLS attiva su ogni tabella");
      assert.equal((await db.query("select count(*)::int n from pg_policies where schemaname='public'")).rows[0].n, 31);
      assert.equal((await db.query("select count(*)::int n from pg_proc where pronamespace='public'::regnamespace")).rows[0].n, 28);
      assert.equal((await db.query("select count(*)::int n from information_schema.role_table_grants where table_schema='public' and grantee='anon'")).rows[0].n, 0);
      for (const f of ["conferma_rotazione_base(uuid,jsonb)", "scrivi_log_operazione(text,text,text,jsonb,jsonb,uuid)", "proteggi_anagrafica()"]) {
        assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') ok", [f])).rows[0].ok, false, f);
      }
      // Un secondo tentativo fallisce senza lasciare modifiche a metà (transazione unica).
      await assert.rejects(db.exec(schema), /already exists/);
      await db.exec("rollback");
      assert.equal((await db.query("select count(*)::int n from pg_policies where schemaname='public'")).rows[0].n, 31);
    });

    await sistema();
    await db.query(`insert into auth.users(id,email) values ($1,'admin@example.test'),($2,'collab@example.test'),($3,'viewer@example.test'),($4,'tutor@example.test'),($5,'senza@example.test')`,
      [utenti.admin, utenti.collab, utenti.viewer, utenti.tutor, utenti.senzaProfilo]);
    await db.query(`insert into public.profili(id,nome_completo,ruolo) values ($1,'Admin','amministratore'),($2,'Collaboratore','collaboratore'),($3,'Visualizzatore','visualizzatore'),($4,'Tutor','tutor')`,
      [utenti.admin, utenti.collab, utenti.viewer, utenti.tutor]);
    assert.equal((await db.query("insert into auth.users(id,email) values (gen_random_uuid(),'x@example.test') returning id")).rows.length, 1);
    assert.equal((await db.query("insert into public.profili(id) select id from auth.users where email='x@example.test' returning ruolo")).rows[0].ruolo, "visualizzatore", "ruolo predefinito sicuro");

    await t.test("anno di corso calcolato dall'immatricolazione (anno accademico da novembre)", async () => {
      await reset();
      for (const [data, atteso] of [["2025-11-01", "1"], ["2026-10-31", "1"], ["2026-11-01", "2"], ["2027-11-01", "3"], ["2028-11-01", "X"]]) {
        assert.equal((await db.query("select public.calcola_anno_corso_immatricolazione('2025/2026',$1::date) corso", [data])).rows[0].corso, atteso, data);
      }
      await assert.rejects(db.query("select public.calcola_anno_corso_immatricolazione('2025/2027')"), /anni consecutivi/);
      await assert.rejects(db.query("select public.calcola_anno_corso_immatricolazione('2099/2100')"), /futuro/);
      const s = await studente("Corso");
      await db.query("update public.studenti set anno_corso='1' where id=$1", [s.id]);
      const corso = (await db.query("select public.calcola_anno_corso_immatricolazione('2024/2025') c")).rows[0].c;
      assert.equal((await db.query("select anno_corso from public.studenti where id=$1", [s.id])).rows[0].anno_corso, corso, "il corso non si può impostare a mano");
      await assert.rejects(db.query("insert into public.studenti(nome,cognome,anno_accademico) values ('Senza','Canale','2026/2027')"), /canale A o B/);
    });

    await t.test("anonimo, tutor e account senza profilo non vedono i dati", async () => {
      await reset(); await studente("Riservato");
      await db.exec("set role anon");
      await assert.rejects(db.query("select * from public.studenti"), /permission denied/);
      for (const id of [utenti.tutor, utenti.senzaProfilo]) {
        await ruolo(id);
        assert.equal((await db.query("select public.utente_puo_leggere() ok")).rows[0].ok, false);
        for (const tabella of ["studenti", "coppie_studenti", "reparti", "periodi_rotazione", "assegnazioni", "lezioni", "log_operazioni"]) assert.equal(await conta(tabella), 0, tabella);
        assert.equal(await conta("profili"), id === utenti.tutor ? 1 : 0, "vede solo il proprio profilo");
        await assert.rejects(db.query("select public.conferma_rotazione(gen_random_uuid(),'[]')"), /riservata agli amministratori/);
      }
    });

    await t.test("visualizzatore: legge tutto il gestionale ma non scrive né vede Log e utenze", async () => {
      await reset();
      const s1 = await studente("Uno"), s2 = await studente("Due"); const r = await reparto(); const p = await periodo();
      const c = await gruppo(s1, s2); await conferma(p, [voce(c, r)]);
      await ruolo(utenti.viewer);
      assert.deepEqual((await db.query("select public.utente_puo_leggere() l, public.utente_puo_scrivere() s, public.utente_amministratore() a")).rows[0], { l: true, s: false, a: false });
      for (const [tabella, n] of [["studenti", 2], ["coppie_studenti", 1], ["reparti", 1], ["periodi_rotazione", 1], ["assegnazioni", 1]]) assert.equal(await conta(tabella), n, tabella);
      assert.equal(await conta("profili"), 1);
      assert.equal(await conta("log_operazioni"), 0);
      await assert.rejects(studente("Vietato"), /row-level security|Anagrafica riservata/);
      await assert.rejects(periodo(), /row-level security/);
      await assert.rejects(gruppo(s1), /permessi di scrittura/);
      assert.equal((await db.query("update public.periodi_rotazione set nome='X' returning *")).rows.length, 0);
      await assert.rejects(db.query("update public.profili set ruolo='amministratore' where id=$1", [utenti.viewer]), /permission denied/);
      await assert.rejects(db.query("delete from public.studenti"), /permission denied/);
      await assert.rejects(db.query("insert into public.assegnazioni(periodo_rotazione_id,reparto_id,coppia_id) values ($1,$2,$3)", [p.id, r.id, c]), /permission denied/);
    });

    await t.test("collaboratore: gestisce coppie, periodi e rotazioni; anagrafiche e Log restano agli amministratori", async () => {
      await reset();
      const s1 = await studente("Uno"), s2 = await studente("Due"), s3 = await studente("Tre"); const r = await reparto();
      await ruolo(utenti.collab);
      assert.deepEqual((await db.query("select public.utente_puo_leggere() l, public.utente_puo_scrivere() s, public.utente_amministratore() a")).rows[0], { l: true, s: true, a: false });
      const c = await gruppo(s1, s2, s3); const p = await periodo();
      assert.equal((await conferma(p, [voce(c, r)])).rows[0].n, 3, "un gruppo di tre è salvato come tre assegnazioni individuali");
      assert.equal(await conta("assegnazioni_gruppi"), 3);
      await assert.rejects(studente("Nuovo"), /Anagrafica riservata/);
      await assert.rejects(reparto("Chirurgia"), /Anagrafica riservata/);
      await assert.rejects(db.query("insert into public.docenti(nome,cognome) values ('Mario','Rossi')"), /row-level security/);
      assert.equal(await conta("log_operazioni"), 0);
      await assert.rejects(db.query("select public.conferma_rotazione_base($1,'[]')", [p.id]), /permission denied/);
      await assert.rejects(db.query("select public.avvia_operazione_utenza('creazione','nuovo@example.test')"), /riservata agli amministratori/);
    });

    await t.test("gruppi: uno studente in un solo gruppo attivo, componenti storici immutabili", async () => {
      await reset(); const s1 = await studente("Uno"), s2 = await studente("Due"), s3 = await studente("Tre");
      const c = await gruppo(s1, s2);
      await assert.rejects(gruppo(s3, s1), /già a un’altra coppia attiva/);
      await assert.rejects(db.query("update public.coppie_studenti set studente_2_id=$1 where id=$2", [s3.id, c]), /immutabili/);
      const nuova = (await db.query("select public.modifica_coppia($1,$2,$3) id", [c, s1.id, s3.id])).rows[0].id;
      assert.notEqual(nuova, c);
      assert.equal((await db.query("select attiva from public.coppie_studenti where id=$1", [c])).rows[0].attiva, false);
      await assert.rejects(db.query("update public.coppie_studenti set attiva=true where id=$1", [c]), /non può essere riattivata|già a un’altra coppia attiva/);
    });

    await t.test("chiudere uno studente termina il gruppo e lascia il compagno in una coppia orfana", async () => {
      await reset(); const s1 = await studente("Uno"), s2 = await studente("Due"); const r = await reparto(); const p = await periodo();
      const c = await gruppo(s1, s2); await conferma(p, [voce(c, r)]);
      await db.query("select public.chiudi_studente($1)", [s1.id]);
      const attive = (await db.query("select public.componenti_coppia(c) ids from public.coppie_studenti c where attiva")).rows;
      assert.deepEqual(attive.map((x) => x.ids), [[s2.id]]);
      assert.equal(await conta("assegnazioni"), 1, "lo storico resta");
      await assert.rejects(gruppo(s1, await studente("Tre")), /soltanto studenti attivi/);
    });

    await t.test("rotazione: tutto o niente, forzatura manuale esplicita, capienza e reparti già frequentati", async () => {
      await reset();
      const c1 = await gruppo(await studente("Uno"), await studente("Due"));
      const c2 = await gruppo(await studente("Tre", "2026/2027"), await studente("Quattro", "2026/2027"));
      const r3 = await reparto("Terapia intensiva", 3, 2); const p = await periodo();
      await assert.rejects(conferma(p, [voce(c1, r3), voce(c2, r3)]), /anno di corso non abilitato/);
      assert.equal(await conta("assegnazioni"), 0);
      assert.equal((await db.query("select stato from public.periodi_rotazione where id=$1", [p.id])).rows[0].stato, "bozza");
      await assert.rejects(db.query("select public.conferma_rotazione($1,null)", [p.id]), /non valido/);
      assert.equal((await conferma(p, [voce(c1, r3), voce(c2, r3, true)])).rows[0].n, 2);
      const forzata = (await db.query("select * from public.assegnazioni where coppia_id=$1", [c2])).rows[0];
      assert.equal(forzata.tipo_assegnazione, "manuale"); assert.equal(forzata.forzatura_regole, true);
      assert.match(forzata.motivo_forzatura, /anno di corso non abilitato/); assert.match(forzata.motivo_forzatura, /capienza/);
      await assert.rejects(conferma(p, [voce(c1, r3)]), /già confermata/);
      await assert.rejects(db.query("update public.periodi_rotazione set data_fine='2027-04-30' where id=$1", [p.id]), /periodo confermato/);
      // Periodo sovrapposto: capienza contemporanea; periodo successivo: reparto già frequentato.
      const medicina = await reparto("Medicina", 1, 3);
      const c3 = await gruppo(await studente("Cinque"), await studente("Sei")), c4 = await gruppo(await studente("Sette"), await studente("Otto"));
      await conferma(await periodo("2027-03-01", "2027-05-31"), [voce(c3, medicina)]);
      await assert.rejects(conferma(await periodo("2027-04-01", "2027-06-30"), [voce(c4, medicina)]), /capienza massima superata/);
      await assert.rejects(conferma(await periodo("2027-06-01", "2027-08-31"), [voce(c1, r3)]), /reparto già frequentato/);
      const s = await studente("Nove"); const r = await reparto("Ortopedia");
      await db.query("select public.salva_reparti_frequentati($1,$2::uuid[])", [s.id, [r.id]]);
      await assert.rejects(db.query("select public.conferma_rotazione($1,$2::jsonb)", [(await periodo("2027-09-01", "2027-10-31")).id, JSON.stringify([{ studente_id: s.id, reparto_id: r.id }])]), /già frequentato/);
    });

    await t.test("Log: ogni modifica registrata con autore; nessun utente può scriverlo o cancellarlo", async () => {
      await reset(); const s = await studente("Tracciato");
      await db.query("update public.studenti set note='Nota' where id=$1", [s.id]);
      const eventi = (await db.query("select operazione, autore_email, autore_ruolo from public.log_operazioni where entita='studenti' and record_id=$1 order by data_ora", [s.id])).rows;
      assert.deepEqual(eventi.map((e) => e.operazione), ["creazione", "modifica"]);
      assert.equal(eventi[0].autore_email, "admin@example.test"); assert.equal(eventi[0].autore_ruolo, "amministratore");
      await assert.rejects(db.query("insert into public.log_operazioni(entita,operazione) values ('x','y')"), /permission denied/);
      await assert.rejects(db.query("delete from public.log_operazioni"), /permission denied/);
      const richiesta = (await db.query("select public.avvia_operazione_utenza('creazione','nuovo@example.test') id")).rows[0].id;
      await db.query("select public.completa_operazione_utenza($1,'errore')", [richiesta]);
      await assert.rejects(db.query("select public.completa_operazione_utenza($1,'errore')", [richiesta]), /già completata/);
    });

    await t.test("l'ultimo amministratore non può essere eliminato né declassato", async () => {
      await sistema();
      await assert.rejects(db.query("update public.profili set ruolo='visualizzatore' where id=$1", [utenti.admin]), /ultimo amministratore/);
      await assert.rejects(db.query("delete from auth.users where id=$1", [utenti.admin]), /ultimo amministratore/);
      await ruolo(utenti.admin);
      await assert.rejects(db.query("select public.avvia_operazione_utenza('eliminazione',null,$1)", [utenti.admin]), /con cui sei collegato/);
    });

    await t.test("didattica: anagrafiche solo amministratori, lezioni dentro l'anno accademico", async () => {
      await reset();
      const blocco = (await db.query("insert into public.blocchi_corso(nome,codice,anno_corso) values ('Primo','B1',1) returning id")).rows[0].id;
      const materia = (await db.query("insert into public.materie(blocco_id,settore,nome) values ($1,'MED/45','Infermieristica generale') returning id", [blocco])).rows[0].id;
      const docente = (await db.query("insert into public.docenti(nome,cognome) values ('Anna','Bianchi') returning id")).rows[0].id;
      const ins = (await db.query("insert into public.insegnamenti(materia_id,docente_id,anno_accademico,canale) values ($1,$2,'2026/2027','A') returning id", [materia, docente])).rows[0].id;
      await ruolo(utenti.collab);
      await db.query("insert into public.lezioni(insegnamento_id,data,ora_inizio,ora_fine) values ($1,'2027-01-10','08:00','10:00')", [ins]);
      await assert.rejects(db.query("insert into public.lezioni(insegnamento_id,data,ora_inizio,ora_fine) values ($1,'2027-11-10','08:00','10:00')", [ins]), /anno accademico/);
      assert.equal((await db.query("update public.materie set nome='Altro' returning *")).rows.length, 0);
    });
  } finally { await db.close(); }
});
