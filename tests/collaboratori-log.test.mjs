import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

// Contratto precedente simulato: lo schema base non è in questo checkout.
// Le migrazioni 08-12 sono eseguite integralmente, con RLS e trigger reali.
test("collaboratori e Log: RLS, RPC, eventi atomici e protezioni utenze", async (t) => {
  const db = new PGlite();
  const admin = "00000000-0000-4000-8000-000000000001";
  const collab = "00000000-0000-4000-8000-000000000002";
  const viewer = "00000000-0000-4000-8000-000000000003";
  const ruolo = async (id) => { await db.exec("set role authenticated"); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]); };
  const sistema = async () => { await db.exec("reset role"); await db.exec("select set_config('request.jwt.claim.sub','',false)"); };
  const conteggio = async () => (await db.query("select count(*)::int n from public.log_operazioni")).rows[0].n;
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key default gen_random_uuid(),email text,last_sign_in_at timestamptz,encrypted_password text,confirmation_token text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth,public to authenticated,anon;
      create table public.profili(id uuid primary key references auth.users(id) on delete cascade,nome_completo text,ruolo text not null check(ruolo in ('amministratore','visualizzatore','tutor')));
      create function public.utente_amministratore() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.profili where id=auth.uid() and ruolo='amministratore') $$;
      create function public.utente_puo_leggere() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.profili where id=auth.uid() and ruolo in ('amministratore','visualizzatore')) $$;
      alter table public.profili enable row level security;
      create policy proprio_profilo on public.profili for select to authenticated using(id=auth.uid());
      grant select on public.profili to authenticated;
      create table public.studenti(id uuid primary key default gen_random_uuid(),nome text,ctrl_status smallint not null default 0);
      create table public.coppie_studenti(id uuid primary key default gen_random_uuid(),studente_1_id uuid not null references public.studenti(id),studente_2_id uuid references public.studenti(id),attiva boolean not null default true,data_creazione date default current_date,data_fine date,note text);
      create table public.reparti(id uuid primary key default gen_random_uuid(),nome text,capienza_massima integer);
      create table public.periodi_rotazione(id uuid primary key default gen_random_uuid(),stato text default 'bozza');
      create table public.assegnazioni(id uuid primary key default gen_random_uuid(),periodo_rotazione_id uuid references public.periodi_rotazione(id),reparto_id uuid references public.reparti(id),coppia_id uuid references public.coppie_studenti(id),studente_id uuid references public.studenti(id),forzatura_regole boolean default false,tipo_assegnazione text,motivo_forzatura text,unique(periodo_rotazione_id,studente_id));
      create function public.conferma_rotazione(p_periodo_rotazione_id uuid,p_assegnazioni jsonb) returns integer language plpgsql security definer set search_path=public as $$
      declare v jsonb; n integer:=0;
      begin
        if not public.utente_amministratore() then raise exception 'Solo admin'; end if;
        for v in select value from jsonb_array_elements(p_assegnazioni) loop
          insert into public.assegnazioni(periodo_rotazione_id,reparto_id,coppia_id,studente_id) values(p_periodo_rotazione_id,(v->>'reparto_id')::uuid,(v->>'coppia_id')::uuid,(v->>'studente_id')::uuid);
          n:=n+1;
        end loop;
        update public.periodi_rotazione set stato='generata' where id=p_periodo_rotazione_id;
        return n;
      end; $$;
      do $$ declare v text; begin
        foreach v in array array['studenti','coppie_studenti','reparti','periodi_rotazione','assegnazioni'] loop
          execute format('alter table public.%I enable row level security',v);
          execute format('create policy lettura on public.%I for select to authenticated using(public.utente_puo_leggere())',v);
          execute format('create policy scrittura on public.%I for all to authenticated using(public.utente_amministratore()) with check(public.utente_amministratore())',v);
          execute format('grant select,insert,update on public.%I to authenticated',v);
        end loop;
      end $$;
      insert into auth.users(id,email) values('${admin}','admin@test.it'),('${collab}','collab@test.it'),('${viewer}','viewer@test.it');
      insert into public.profili values('${admin}','Admin','amministratore'),('${collab}','Operatore','visualizzatore'),('${viewer}','Visitatore','visualizzatore');
    `);
    for (const nome of ["08_reparti_frequentati_senza_date.sql","09_chiusura_studente_coppia_orfana.sql","10_modifica_coppia.sql","11_coppie_multiple.sql"]) await db.exec(await readFile(new URL(`../supabase/${nome}`, import.meta.url), "utf8"));
    const sql = await readFile(new URL("../supabase/12_collaboratori_log.sql", import.meta.url), "utf8");
    await t.test("installazione ripetibile senza eventi retroattivi e senza allargare i permessi admin", async () => {
      await db.exec(sql); await db.exec(sql);
      assert.equal(await conteggio(), 0);
      await db.query("update public.profili set ruolo='collaboratore' where id=$1", [collab]);
      await ruolo(collab);
      const flags = (await db.query("select public.utente_puo_leggere() lettura,public.utente_puo_scrivere() scrittura,public.utente_amministratore() admin")).rows[0];
      assert.deepEqual(flags, { lettura: true, scrittura: true, admin: false });
      await assert.rejects(db.query("update public.profili set ruolo='amministratore' where id=$1",[collab]), /permission denied/);
    });
    let studenti, gruppo, reparto, periodo;
    await t.test("Collaboratore salva anagrafiche, reparti, gruppi, pregressi e conferma rotazioni", async () => {
      studenti=(await db.query("insert into public.studenti(nome) values('Uno'),('Due'),('Tre'),('Quattro') returning id")).rows.map(r=>r.id);
      await db.query("update public.studenti set nome='Uno modificato' where id=$1",[studenti[0]]);
      reparto=(await db.query("insert into public.reparti(nome) values('Reparto prova') returning id")).rows[0].id;
      periodo=(await db.query("insert into public.periodi_rotazione default values returning id")).rows[0].id;
      gruppo=(await db.query("select public.salva_coppia_gruppo($1::uuid[]) id",[studenti.slice(0,3)])).rows[0].id;
      await db.query("select public.salva_reparti_frequentati($1,$2::uuid[])",[studenti[3],[reparto]]);
      await db.query("select public.salva_reparti_frequentati($1,'{}'::uuid[])",[studenti[3]]);
      const n=(await db.query("select public.conferma_rotazione($1,$2::jsonb) n",[periodo,JSON.stringify([{coppia_id:gruppo,reparto_id:reparto}])])).rows[0].n;
      assert.equal(n,3);
      await assert.rejects(db.query("select public.conferma_rotazione_base($1,'[]')",[periodo]), /permission denied/);
      await db.query("select public.chiudi_studente($1)",[studenti[2]]);
      assert.deepEqual((await db.query("select public.componenti_coppia(c) ids from public.coppie_studenti c where attiva")).rows[0].ids,studenti.slice(0,2));
    });
    await t.test("Log leggibile solo da admin, non falsificabile né cancellabile dai client", async () => {
      assert.equal(await conteggio(),0);
      await assert.rejects(db.query("insert into public.log_operazioni(entita,operazione) values('studenti','falso')"),/permission denied/);
      await assert.rejects(db.query("select public.scrivi_log_operazione('studenti','falso',null,null,null)"),/permission denied/);
      await assert.rejects(db.query("select public.avvia_operazione_utenza('creazione','nuovo@test.it')"),/amministratori/);
      await ruolo(viewer);
      assert.ok((await db.query("select * from public.studenti")).rows.length);
      assert.equal(await conteggio(),0);
      await assert.rejects(db.query("insert into public.studenti(nome) values('Negato')"),/row-level security/);
      await assert.rejects(db.query("select public.salva_reparti_frequentati($1,'{}'::uuid[])",[studenti[0]]),/scrittura/);
      await assert.rejects(db.query("select public.salva_coppia_gruppo($1::uuid[])",[[studenti[3]]]),/scrittura/);
      await assert.rejects(db.query("select public.conferma_rotazione($1,'[]')",[periodo]),/amministratori|scrittura/);
      await db.exec("set role anon");
      await assert.rejects(db.query("select * from public.log_operazioni"),/permission denied/);
      await ruolo(admin);
      assert.ok(await conteggio()>10);
      await assert.rejects(db.query("delete from public.log_operazioni"),/permission denied/);
      await assert.rejects(db.query("update public.log_operazioni set operazione='falso'"),/permission denied/);
      const eventi=(await db.query("select * from public.log_operazioni where autore_id=$1 order by data_ora",[collab])).rows;
      assert.ok(eventi.length>10);
      assert.ok(eventi.every(e=>e.autore_email==='collab@test.it' && e.autore_ruolo==='collaboratore'));
      assert.ok(eventi.some(e=>e.entita==='assegnazioni_gruppi'));
      assert.ok(eventi.some(e=>e.entita==='studenti' && e.prima?.nome==='Uno' && e.dopo?.nome==='Uno modificato'));
    });
    await t.test("errore in una transazione annulla anche gli eventi e la reinstallazione preserva il registro", async () => {
      const n=await conteggio();
      await ruolo(collab);
      const c=(await db.query("select id from public.coppie_studenti where attiva")).rows[0].id;
      await assert.rejects(db.query("select public.salva_coppia_gruppo($1::uuid[],$2)",[[studenti[0],studenti[2]],c]),/attivi/);
      await ruolo(admin); assert.equal(await conteggio(),n);
      await sistema(); await db.exec(sql);
      await ruolo(admin); assert.equal(await conteggio(),n);
    });
    await t.test("Auth registra accessi e password senza hash/token; il registro conserva gli autori eliminati", async () => {
      await sistema();
      await db.query("update auth.users set encrypted_password='HASH-PRIVATO',confirmation_token='TOKEN-PRIVATO' where id=$1",[collab]);
      await db.query("update auth.users set last_sign_in_at=now() where id=$1",[collab]);
      await ruolo(admin);
      const richiesta=(await db.query("select public.avvia_operazione_utenza('eliminazione',null,$1) id",[collab])).rows[0].id;
      await assert.rejects(db.query("select public.completa_operazione_utenza($1,'successo',$2)",[richiesta,collab]),/non completata/);
      await sistema(); await db.query("delete from auth.users where id=$1",[collab]);
      await ruolo(admin);
      await db.query("select public.completa_operazione_utenza($1,'successo',$2)",[richiesta,collab]);
      await assert.rejects(db.query("select public.completa_operazione_utenza($1,'successo',$2)",[richiesta,collab]),/già completata/);
      const eventi=(await db.query("select * from public.log_operazioni")).rows;
      assert.ok(eventi.some(e=>e.autore_id===collab && e.autore_email==='collab@test.it'));
      assert.ok(eventi.some(e=>e.operazione==='eliminazione_successo' && e.autore_id===admin && e.richiesta_id===richiesta));
      assert.ok(eventi.some(e=>e.operazione==='accesso' && e.autore_id===collab && e.autore_email==='collab@test.it'));
      assert.ok(eventi.some(e=>e.operazione==='cambio_password'));
      assert.doesNotMatch(JSON.stringify(eventi),/HASH-PRIVATO|TOKEN-PRIVATO|encrypted_password|confirmation_token/);
    });
    await t.test("account collegato e ultimo amministratore protetti anche tramite SQL diretto", async () => {
      await assert.rejects(db.query("select public.avvia_operazione_utenza('eliminazione',null,$1)",[admin]),/collegato/);
      await sistema();
      await assert.rejects(db.query("delete from auth.users where id=$1",[admin]),/ultimo amministratore/);
      await assert.rejects(db.query("delete from public.profili where id=$1",[admin]),/ultimo amministratore/);
      await assert.rejects(db.query("update public.profili set ruolo='visualizzatore' where id=$1",[admin]),/ultimo amministratore/);
      await db.query("update public.profili set nome_completo='Admin aggiornato' where id=$1",[admin]);
      const altro=(await db.query("insert into auth.users(email) values('admin2@test.it') returning id")).rows[0].id;
      await db.query("insert into public.profili(id,ruolo) values($1,'amministratore')",[altro]);
      await ruolo(altro);
      const r=(await db.query("select public.avvia_operazione_utenza('eliminazione',null,$1) id",[admin])).rows[0].id;
      await sistema(); await db.query("delete from auth.users where id=$1",[admin]);
      await ruolo(altro); await db.query("select public.completa_operazione_utenza($1,'successo',$2)",[r,admin]);
      assert.ok((await db.query("select * from public.log_operazioni where autore_id=$1",[admin])).rows.length);
    });
  } finally { await db.close(); }
});
