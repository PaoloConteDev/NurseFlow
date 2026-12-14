-- 17 · Festività: giorni o intervalli senza lezioni
--
-- Crea la tabella festivita (gestita dagli amministratori in Anagrafica →
-- Festività, consultabile da chi può leggere la didattica) ed estende il
-- trigger valida_anno_lezione (migrazioni 14 e 16) mantenendo i controlli su
-- anno accademico e weekend: una lezione non può essere inserita, né spostata,
-- in un giorno compreso in una festività. Come per il weekend, il controllo
-- scatta solo su INSERT o quando la data cambia.
--
-- Una festività non può essere salvata sopra lezioni già programmate: prima
-- vanno spostate o eliminate, così il calendario resta coerente.
--
-- Idempotente. Richiede le migrazioni 12, 14 e 16.

begin;

create table if not exists public.festivita (
  id uuid primary key default gen_random_uuid(),
  data_inizio date not null,
  data_fine date not null,
  descrizione text not null default '',
  constraint festivita_intervallo check (data_fine >= data_inizio)
);
create index if not exists festivita_date_idx on public.festivita(data_inizio,data_fine);
comment on table public.festivita is 'Giorni festivi o di chiusura (estremi inclusi): niente lezioni in queste date.';

alter table public.festivita enable row level security;
revoke all on public.festivita from public,anon,authenticated;
grant select,insert,update,delete on public.festivita to authenticated;
drop policy if exists lettura_festivita on public.festivita;
create policy lettura_festivita on public.festivita for select to authenticated using(public.utente_puo_leggere());
drop policy if exists inserimento_festivita on public.festivita;
create policy inserimento_festivita on public.festivita for insert to authenticated with check(public.utente_amministratore());
drop policy if exists modifica_festivita on public.festivita;
create policy modifica_festivita on public.festivita for update to authenticated using(public.utente_amministratore()) with check(public.utente_amministratore());
drop policy if exists eliminazione_festivita on public.festivita;
create policy eliminazione_festivita on public.festivita for delete to authenticated using(public.utente_amministratore());
drop trigger if exists trg_log_operazioni on public.festivita;
create trigger trg_log_operazioni after insert or update or delete on public.festivita for each row execute function public.registra_modifica_gestionale();

create or replace function public.valida_anno_lezione() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare v_anno text; v_festa text;
begin
  if tg_table_name='lezioni' then
    select anno_accademico into v_anno from public.insegnamenti where id=new.insegnamento_id;
    if new.data < make_date(substring(v_anno,1,4)::int,11,1) or new.data > make_date(substring(v_anno,6,4)::int,10,31) then
      raise exception 'La data della lezione deve rientrare nell’anno accademico % (novembre-ottobre).',v_anno;
    end if;
    if (tg_op='INSERT' or new.data is distinct from old.data) and extract(isodow from new.data) in (6,7) then
      raise exception 'Non si possono programmare lezioni di sabato o domenica.';
    end if;
    if tg_op='INSERT' or new.data is distinct from old.data then
      select coalesce(nullif(btrim(descrizione),''),'festività') into v_festa from public.festivita
      where new.data between data_inizio and data_fine order by data_inizio limit 1;
      if found then
        raise exception 'Non si possono programmare lezioni in un giorno festivo (%).',v_festa;
      end if;
    end if;
  elsif new.anno_accademico is distinct from old.anno_accademico then
    if exists(select 1 from public.lezioni where insegnamento_id=new.id and
      (data < make_date(substring(new.anno_accademico,1,4)::int,11,1) or data > make_date(substring(new.anno_accademico,6,4)::int,10,31))) then
      raise exception 'Anno accademico incompatibile con le lezioni già salvate.';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.valida_anno_lezione() from public,anon,authenticated;

-- Una festività non può coprire lezioni già programmate.
create or replace function public.valida_festivita() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_n int;
begin
  select count(*) into v_n from public.lezioni where data between new.data_inizio and new.data_fine;
  if v_n > 0 then
    raise exception 'In queste date ci sono % lezioni già programmate: spostale o eliminale prima di salvare la festività.',v_n;
  end if;
  return new;
end $$;
revoke all on function public.valida_festivita() from public,anon,authenticated;
drop trigger if exists trg_valida_festivita on public.festivita;
create trigger trg_valida_festivita before insert or update of data_inizio,data_fine on public.festivita for each row execute function public.valida_festivita();

commit;
