-- Dopo le migrazioni 12 e 13. Atomica e ripetibile, senza dati dimostrativi.
begin;

create table if not exists public.blocchi_corso (
  id uuid primary key default gen_random_uuid(),
  nome text not null check(length(btrim(nome)) > 0),
  codice text not null unique check(length(btrim(codice)) > 0),
  anno_corso smallint not null check(anno_corso between 1 and 3)
);
create table if not exists public.materie (
  id uuid primary key default gen_random_uuid(),
  blocco_id uuid not null references public.blocchi_corso(id),
  settore text not null check(length(btrim(settore)) > 0),
  nome text not null check(length(btrim(nome)) > 0),
  unique(blocco_id,settore,nome)
);
create table if not exists public.docenti (
  id uuid primary key default gen_random_uuid(),
  nome text not null check(length(btrim(nome)) > 0),
  cognome text not null check(length(btrim(cognome)) > 0)
);
create table if not exists public.insegnamenti (
  id uuid primary key default gen_random_uuid(),
  materia_id uuid not null references public.materie(id),
  docente_id uuid not null references public.docenti(id),
  anno_accademico text not null check(anno_accademico ~ '^[0-9]{4}/[0-9]{4}$' and substring(anno_accademico,6,4)::int = substring(anno_accademico,1,4)::int+1),
  canale text not null check(canale in ('A','B')),
  unique(materia_id,docente_id,anno_accademico,canale)
);
create table if not exists public.lezioni (
  id uuid primary key default gen_random_uuid(),
  insegnamento_id uuid not null references public.insegnamenti(id),
  data date not null,
  ora_inizio time not null,
  ora_fine time not null check(ora_fine > ora_inizio),
  aula text not null default '',
  unique(insegnamento_id,data,ora_inizio)
);
create index if not exists materie_blocco_idx on public.materie(blocco_id);
create index if not exists insegnamenti_calendario_idx on public.insegnamenti(anno_accademico,canale);
create index if not exists insegnamenti_docente_idx on public.insegnamenti(docente_id);
create index if not exists lezioni_calendario_idx on public.lezioni(data,insegnamento_id);

-- Gli orari seguono Europe/Rome e l'anno accademico novembre-ottobre.
create or replace function public.valida_anno_lezione() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare v_anno text;
begin
  if tg_table_name='lezioni' then
    select anno_accademico into v_anno from public.insegnamenti where id=new.insegnamento_id;
    if new.data < make_date(substring(v_anno,1,4)::int,11,1) or new.data > make_date(substring(v_anno,6,4)::int,10,31) then
      raise exception 'La data della lezione deve rientrare nell’anno accademico % (novembre-ottobre).',v_anno;
    end if;
  elsif new.anno_accademico is distinct from old.anno_accademico then
    if exists(select 1 from public.lezioni where insegnamento_id=new.id and
      (data < make_date(substring(new.anno_accademico,1,4)::int,11,1) or data > make_date(substring(new.anno_accademico,6,4)::int,10,31))) then
      raise exception 'Anno accademico incompatibile con le lezioni già salvate.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_valida_anno on public.lezioni;
create trigger trg_valida_anno before insert or update on public.lezioni for each row execute function public.valida_anno_lezione();
drop trigger if exists trg_valida_anno on public.insegnamenti;
create trigger trg_valida_anno before update on public.insegnamenti for each row execute function public.valida_anno_lezione();
revoke all on function public.valida_anno_lezione() from public,anon,authenticated;

do $$ declare v text; begin
  foreach v in array array['blocchi_corso','materie','docenti','insegnamenti','lezioni'] loop
    execute format('alter table public.%I enable row level security',v);
    execute format('revoke all on public.%I from public,anon,authenticated',v);
    execute format('grant select,insert,update on public.%I to authenticated',v);
    execute format('drop policy if exists lettura_didattica on public.%I',v);
    execute format('create policy lettura_didattica on public.%I for select to authenticated using(public.utente_puo_leggere())',v);
    execute format('drop policy if exists inserimento_didattica on public.%I',v);
    execute format('drop policy if exists modifica_didattica on public.%I',v);
    if v='lezioni' then
      execute format('create policy inserimento_didattica on public.%I for insert to authenticated with check(public.utente_puo_scrivere())',v);
      execute format('create policy modifica_didattica on public.%I for update to authenticated using(public.utente_puo_scrivere()) with check(public.utente_puo_scrivere())',v);
    else
      execute format('create policy inserimento_didattica on public.%I for insert to authenticated with check(public.utente_amministratore())',v);
      execute format('create policy modifica_didattica on public.%I for update to authenticated using(public.utente_amministratore()) with check(public.utente_amministratore())',v);
    end if;
    execute format('drop trigger if exists trg_log_operazioni on public.%I',v);
    execute format('create trigger trg_log_operazioni after insert or update or delete on public.%I for each row execute function public.registra_modifica_gestionale()',v);
  end loop;
end $$;

-- Protegge l'anagrafica anche nelle RPC security definer già installate.
-- Le letture operative per Planning, coppie e storico restano disponibili.
create or replace function public.proteggi_anagrafica() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.utente_amministratore() then raise exception 'Anagrafica riservata agli amministratori.'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.proteggi_anagrafica() from public,anon,authenticated;
do $$ declare v text; begin
  foreach v in array array['studenti','reparti','reparti_frequentati'] loop
    execute format('drop trigger if exists trg_anagrafica_admin on public.%I',v);
    execute format('create trigger trg_anagrafica_admin before insert or update or delete on public.%I for each row execute function public.proteggi_anagrafica()',v);
  end loop;
end $$;
commit;
