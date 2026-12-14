-- Registra i reparti frequentati prima dell'uso del gestionale quando le date
-- non sono disponibili. Queste voci influenzano le rotazioni future, ma non
-- compaiono nel Planning e non occupano posti in alcun periodo.

begin;

create table if not exists public.reparti_frequentati (
  id uuid primary key default gen_random_uuid(),
  studente_id uuid not null references public.studenti(id) on delete cascade,
  reparto_id uuid not null references public.reparti(id) on delete restrict,
  constraint reparti_frequentati_studente_reparto_unique unique (studente_id, reparto_id)
);

comment on table public.reparti_frequentati is
  'Reparti già frequentati dai singoli studenti senza date note.';

alter table public.reparti_frequentati enable row level security;

drop policy if exists lettura_gestionale on public.reparti_frequentati;
create policy lettura_gestionale on public.reparti_frequentati
  for select to authenticated
  using (public.utente_puo_leggere());

drop policy if exists scrittura_amministratori on public.reparti_frequentati;
create policy scrittura_amministratori on public.reparti_frequentati
  for all to authenticated
  using (public.utente_amministratore())
  with check (public.utente_amministratore());

grant select, insert, update, delete on public.reparti_frequentati to authenticated;
revoke all on public.reparti_frequentati from anon;

create or replace function public.salva_reparti_frequentati(
  p_studente_id uuid,
  p_reparto_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reparto_ids uuid[] := coalesce(p_reparto_ids, '{}'::uuid[]);
  v_totale integer;
begin
  if not public.utente_amministratore() then
    raise exception 'Operazione riservata agli amministratori.';
  end if;

  if not exists (select 1 from public.studenti where id = p_studente_id) then
    raise exception 'Studente non disponibile.';
  end if;

  if exists (
    select 1
    from unnest(v_reparto_ids) as ids(id)
    left join public.reparti r on r.id = ids.id
    where r.id is null
  ) then
    raise exception 'Uno o più reparti non sono disponibili.';
  end if;

  delete from public.reparti_frequentati
  where studente_id = p_studente_id
    and not (reparto_id = any(v_reparto_ids));

  insert into public.reparti_frequentati (studente_id, reparto_id)
  select distinct p_studente_id, ids.id
  from unnest(v_reparto_ids) as ids(id)
  on conflict (studente_id, reparto_id) do nothing;

  select count(distinct ids.id)::integer
  into v_totale
  from unnest(v_reparto_ids) as ids(id);

  return v_totale;
end;
$$;

revoke all on function public.salva_reparti_frequentati(uuid, uuid[]) from public, anon;
grant execute on function public.salva_reparti_frequentati(uuid, uuid[]) to authenticated;

create or replace function public.controlla_reparti_frequentati_pregressi()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_gia_frequentato boolean;
begin
  select exists (
    select 1
    from public.reparti_frequentati rf
    where rf.reparto_id = new.reparto_id
      and (
        (new.studente_id is not null and rf.studente_id = new.studente_id)
        or (
          new.coppia_id is not null
          and exists (
            select 1
            from public.coppie_studenti c
            where c.id = new.coppia_id
              and (rf.studente_id = c.studente_1_id or rf.studente_id = c.studente_2_id)
          )
        )
      )
  ) into v_gia_frequentato;

  if v_gia_frequentato and not new.forzatura_regole then
    raise exception 'Reparto già frequentato da almeno uno studente.';
  end if;

  if v_gia_frequentato then
    new.tipo_assegnazione := 'manuale';
    new.motivo_forzatura := concat_ws('; ', nullif(new.motivo_forzatura, ''), 'reparto indicato come già frequentato');
  end if;

  return new;
end;
$$;

drop trigger if exists trg_controlla_reparti_frequentati_pregressi on public.assegnazioni;
create trigger trg_controlla_reparti_frequentati_pregressi
before insert or update of reparto_id, coppia_id, studente_id, forzatura_regole
on public.assegnazioni
for each row execute function public.controlla_reparti_frequentati_pregressi();

notify pgrst, 'reload schema';

commit;
