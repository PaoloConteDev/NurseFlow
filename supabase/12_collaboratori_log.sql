-- Eseguire DOPO la 11. Ripetibile; non riscrive dati né recupera eventi passati.
begin;

-- Supporta sia il ruolo testuale con CHECK sia un eventuale enum preesistente.
do $$
declare v_tipo text; v_enum boolean; v record;
begin
  select format('%I.%I', n.nspname,t.typname), t.typtype='e' into v_tipo,v_enum
  from pg_attribute a join pg_type t on t.oid=a.atttypid join pg_namespace n on n.oid=t.typnamespace
  where a.attrelid='public.profili'::regclass and a.attname='ruolo';
  if v_enum then execute format('alter type %s add value if not exists %L',v_tipo,'collaboratore'); end if;
  for v in select conname from pg_constraint where conrelid='public.profili'::regclass and contype='c'
    and conkey = array[(select attnum from pg_attribute where attrelid='public.profili'::regclass and attname='ruolo')]::smallint[] loop
    execute format('alter table public.profili drop constraint %I',v.conname);
  end loop;
end $$;
alter table public.profili add constraint profili_ruolo_check
  check (ruolo::text in ('amministratore','collaboratore','visualizzatore','tutor'));

create or replace function public.utente_puo_scrivere() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.profili where id=auth.uid() and ruolo::text in ('amministratore','collaboratore'));
$$;
create or replace function public.utente_puo_leggere() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.profili where id=auth.uid() and ruolo::text in ('amministratore','collaboratore','visualizzatore'));
$$;
revoke all on function public.utente_puo_scrivere(),public.utente_puo_leggere() from public,anon;
grant execute on function public.utente_puo_scrivere(),public.utente_puo_leggere() to authenticated;

-- Conserva cmd, ruoli, privilegi e altri predicati delle policy installate.
-- Profili, Auth e Log sono ESCLUSI: utente_amministratore resta strettamente admin.
do $$
declare v record; v_ruoli text; v_sql text;
begin
  for v in select * from pg_policies where schemaname='public'
    and tablename in ('studenti','coppie_studenti','reparti','periodi_rotazione','assegnazioni','reparti_frequentati','assegnazioni_gruppi')
    and (coalesce(qual,'') like '%utente_amministratore(%' or coalesce(with_check,'') like '%utente_amministratore(%') loop
    select string_agg(case when r='public' then 'public' else quote_ident(r) end,',') into v_ruoli from unnest(v.roles) r;
    v_sql:=format('create policy %I on public.%I as %s for %s to %s',v.policyname,v.tablename,v.permissive,v.cmd,v_ruoli);
    if v.qual is not null then v_sql:=v_sql||' using ('||replace(v.qual,'utente_amministratore(',case when v.cmd='SELECT' then 'utente_puo_leggere(' else 'utente_puo_scrivere(' end)||')'; end if;
    if v.with_check is not null then v_sql:=v_sql||' with check ('||replace(v.with_check,'utente_amministratore(','utente_puo_scrivere(')||')'; end if;
    execute format('drop policy %I on public.%I',v.policyname,v.tablename);
    execute v_sql;
  end loop;
  -- Aggiorna soltanto le RPC del gestionale, preservando ogni validazione.
  for v in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('salva_coppia_gruppo','modifica_coppia','chiudi_studente','salva_reparti_frequentati','conferma_rotazione','conferma_rotazione_base') loop
    v_sql:=pg_get_functiondef(v.oid);
    if v_sql like '%utente_amministratore(%' then
      execute replace(replace(v_sql,'utente_amministratore(','utente_puo_scrivere('),'Operazione riservata agli amministratori.','Operazione riservata agli utenti con permessi di scrittura.');
    end if;
  end loop;
end $$;

create table if not exists public.log_operazioni (
  id uuid primary key default gen_random_uuid(),
  data_ora timestamptz not null default clock_timestamp(),
  autore_id uuid,
  autore_email text,
  autore_nome text,
  autore_ruolo text,
  entita text not null,
  operazione text not null,
  record_id text,
  prima jsonb,
  dopo jsonb,
  richiesta_id uuid
);
comment on table public.log_operazioni is 'Eventi salvati dall’attivazione della migrazione 12. Snapshot autore senza FK; password/token mai registrati.';
create index if not exists log_operazioni_data_idx on public.log_operazioni(data_ora desc,id desc);
create index if not exists log_operazioni_autore_idx on public.log_operazioni(autore_id);
create index if not exists log_operazioni_richiesta_idx on public.log_operazioni(richiesta_id);
alter table public.log_operazioni enable row level security;
drop policy if exists lettura_admin on public.log_operazioni;
create policy lettura_admin on public.log_operazioni for select to authenticated using(public.utente_amministratore());
revoke all on public.log_operazioni from public,anon,authenticated;
grant select on public.log_operazioni to authenticated;

-- Funzione interna: i client non possono inventare o cancellare eventi.
create or replace function public.scrivi_log_operazione(p_entita text,p_operazione text,p_record_id text,p_prima jsonb,p_dopo jsonb,p_richiesta_id uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_autore uuid:=auth.uid(); v_email text; v_nome text; v_ruolo text;
begin
  -- L'accesso Auth aggiorna last_sign_in_at senza un JWT dell'utente.
  if p_entita='utenze' and p_operazione='accesso' then v_autore:=p_record_id::uuid; end if;
  select u.email,p.nome_completo,p.ruolo::text into v_email,v_nome,v_ruolo
  from auth.users u left join public.profili p on p.id=u.id where u.id=v_autore;
  insert into public.log_operazioni(autore_id,autore_email,autore_nome,autore_ruolo,entita,operazione,record_id,prima,dopo,richiesta_id)
  values(v_autore,v_email,v_nome,v_ruolo,p_entita,p_operazione,p_record_id,p_prima,p_dopo,p_richiesta_id) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.scrivi_log_operazione(text,text,text,jsonb,jsonb,uuid) from public,anon,authenticated;

create or replace function public.registra_modifica_gestionale() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prima jsonb; v_dopo jsonb; v_id text;
begin
  if tg_op<>'INSERT' then v_prima:=to_jsonb(old); end if;
  if tg_op<>'DELETE' then v_dopo:=to_jsonb(new); end if;
  if v_prima is not distinct from v_dopo then return null; end if;
  v_id:=coalesce(v_dopo->>'id',v_prima->>'id',v_dopo->>'assegnazione_id',v_prima->>'assegnazione_id');
  perform public.scrivi_log_operazione(tg_table_name,case tg_op when 'INSERT' then 'creazione' when 'UPDATE' then 'modifica' else 'eliminazione' end,v_id,v_prima,v_dopo);
  return null;
end $$;
revoke all on function public.registra_modifica_gestionale() from public,anon,authenticated;
do $$
declare v_tabella text;
begin
  foreach v_tabella in array array['studenti','coppie_studenti','reparti','periodi_rotazione','assegnazioni','reparti_frequentati','assegnazioni_gruppi','profili'] loop
    if to_regclass('public.'||v_tabella) is null then raise exception 'Manca la tabella %. Eseguire prima le migrazioni fino alla 11.',v_tabella; end if;
    execute format('drop trigger if exists trg_log_operazioni on public.%I',v_tabella);
    execute format('create trigger trg_log_operazioni after insert or update or delete on public.%I for each row execute function public.registra_modifica_gestionale()',v_tabella);
  end loop;
end $$;

-- Auth viene filtrato esplicitamente: nessun hash, token o metadato privato.
create or replace function public.registra_modifica_auth() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prima jsonb; v_dopo jsonb; v_op text;
begin
  if tg_op<>'INSERT' then v_prima:=jsonb_build_object('id',old.id,'email',old.email); end if;
  if tg_op<>'DELETE' then v_dopo:=jsonb_build_object('id',new.id,'email',new.email); end if;
  if tg_op='UPDATE' then
    if to_jsonb(old)->'last_sign_in_at' is distinct from to_jsonb(new)->'last_sign_in_at' then
      v_op:='accesso'; v_dopo:=v_dopo||jsonb_build_object('ultimo_accesso',to_jsonb(new)->'last_sign_in_at');
    elsif to_jsonb(old)->'encrypted_password' is distinct from to_jsonb(new)->'encrypted_password' then v_op:='cambio_password';
    elsif v_prima is distinct from v_dopo then v_op:='modifica';
    else return null; end if;
  else v_op:=case tg_op when 'INSERT' then 'creazione' else 'eliminazione' end; end if;
  perform public.scrivi_log_operazione('utenze',v_op,coalesce(v_dopo->>'id',v_prima->>'id'),v_prima,v_dopo);
  return null;
end $$;
revoke all on function public.registra_modifica_auth() from public,anon,authenticated;
drop trigger if exists trg_log_operazioni on auth.users;
create trigger trg_log_operazioni after insert or update or delete on auth.users for each row execute function public.registra_modifica_auth();

-- Protezione dell'ultimo amministratore anche per modifiche/delezioni dirette.
create or replace function public.proteggi_ultimo_amministratore() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_table_schema='public' then
    if tg_op='UPDATE' then
      if new.ruolo::text='amministratore' and new.id=old.id then return new; end if;
    end if;
  end if;
  perform pg_advisory_xact_lock(12092026);
  if exists(select 1 from public.profili where id=old.id and ruolo::text='amministratore')
    and not exists(select 1 from public.profili where id<>old.id and ruolo::text='amministratore') then
    raise exception 'Non puoi eliminare o rimuovere i permessi dell’ultimo amministratore.';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.proteggi_ultimo_amministratore() from public,anon,authenticated;
drop trigger if exists trg_proteggi_admin on public.profili;
create trigger trg_proteggi_admin before delete or update of ruolo,id on public.profili for each row execute function public.proteggi_ultimo_amministratore();
drop trigger if exists trg_proteggi_admin on auth.users;
create trigger trg_proteggi_admin before delete on auth.users for each row execute function public.proteggi_ultimo_amministratore();

-- Preflight e risultato collegano la chiamata Auth server all'admin reale.
create or replace function public.avvia_operazione_utenza(p_azione text,p_email text default null,p_utente_id uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_email text;
begin
  if not coalesce(public.utente_amministratore(),false) then raise exception 'Operazione riservata agli amministratori.'; end if;
  if p_azione='eliminazione' then
    if p_utente_id=auth.uid() then raise exception 'Non puoi eliminare l’account con cui sei collegato.'; end if;
    select email into v_email from auth.users where id=p_utente_id;
    if not found then raise exception 'Utenza non disponibile.'; end if;
    if exists(select 1 from public.profili where id=p_utente_id and ruolo::text='amministratore')
      and (select count(*) from public.profili where ruolo::text='amministratore')<=1 then raise exception 'Non puoi eliminare l’ultimo amministratore.'; end if;
  elsif p_azione='creazione' and nullif(trim(p_email),'') is not null then v_email:=trim(p_email);
  else raise exception 'Operazione non valida.'; end if;
  return public.scrivi_log_operazione('utenze','richiesta_'||p_azione,p_utente_id::text,null,jsonb_build_object('email',v_email));
end $$;
create or replace function public.completa_operazione_utenza(p_richiesta_id uuid,p_esito text,p_utente_id uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_richiesta public.log_operazioni;
begin
  if not coalesce(public.utente_amministratore(),false) then raise exception 'Operazione riservata agli amministratori.'; end if;
  select * into v_richiesta from public.log_operazioni where id=p_richiesta_id and autore_id=auth.uid() and operazione in ('richiesta_creazione','richiesta_eliminazione') for update;
  if not found or p_esito not in ('successo','errore','annullata') then raise exception 'Richiesta non valida.'; end if;
  if exists(select 1 from public.log_operazioni where richiesta_id=p_richiesta_id) then raise exception 'Richiesta già completata.'; end if;
  if v_richiesta.operazione='richiesta_eliminazione' and p_utente_id::text is distinct from v_richiesta.record_id then raise exception 'Utenza non corrispondente.'; end if;
  if p_esito='successo' then
    if v_richiesta.operazione='richiesta_creazione' and not exists(select 1 from auth.users u join public.profili p on p.id=u.id where u.id=p_utente_id and u.email=v_richiesta.dopo->>'email') then raise exception 'Creazione non completata.'; end if;
    if v_richiesta.operazione='richiesta_eliminazione' and exists(select 1 from auth.users where id=p_utente_id) then raise exception 'Eliminazione non completata.'; end if;
  end if;
  perform public.scrivi_log_operazione('utenze',replace(v_richiesta.operazione,'richiesta_','')||'_'||p_esito,p_utente_id::text,null,v_richiesta.dopo,p_richiesta_id);
end $$;
revoke all on function public.avvia_operazione_utenza(text,text,uuid),public.completa_operazione_utenza(uuid,text,uuid) from public,anon;
grant execute on function public.avvia_operazione_utenza(text,text,uuid),public.completa_operazione_utenza(uuid,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
