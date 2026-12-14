-- Dopo le migrazioni 07-10. Atomica e ripetibile: conserva le coppie storiche.
-- I primi due campi restano compatibili con le validazioni precedenti.
begin;

alter table public.coppie_studenti
  add column if not exists studenti_aggiuntivi_ids uuid[] not null default '{}';

create or replace function public.componenti_coppia(c public.coppie_studenti)
returns uuid[] language sql immutable set search_path = public, pg_temp
as $$ select array_remove(array[c.studente_1_id, c.studente_2_id], null) || c.studenti_aggiuntivi_ids $$;

create or replace function public.valida_componenti_gruppo()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare ids uuid[];
begin
  ids := public.componenti_coppia(new);
  if cardinality(ids) < 1 or array_position(ids, null) is not null
     or cardinality(ids) <> (select count(distinct id) from unnest(ids) id)
     or (new.studente_2_id is null and cardinality(new.studenti_aggiuntivi_ids) > 0) then
    raise exception 'Selezionare studenti distinti e almeno un componente.';
  end if;
  if tg_op = 'UPDATE' then
    if public.componenti_coppia(old) is distinct from ids then
      raise exception 'I componenti storici sono immutabili: usare salva_coppia_gruppo.';
    end if;
  end if;
  if new.attiva then
    -- Serializza le operazioni sui membri, anche su quelli aggiuntivi.
    perform id from public.studenti where id = any(ids) order by id for update;
    if (select count(*) from public.studenti where id = any(ids) and ctrl_status = 0) <> cardinality(ids) then
      raise exception 'È possibile selezionare soltanto studenti attivi.';
    end if;
    if exists (select 1 from public.coppie_studenti c where c.attiva and c.id <> new.id
               and public.componenti_coppia(c) && ids) then
      raise exception 'Uno degli studenti appartiene già a un’altra coppia attiva.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists "00_gruppo_componenti" on public.coppie_studenti;
create trigger "00_gruppo_componenti" before insert or update on public.coppie_studenti
for each row execute function public.valida_componenti_gruppo();

-- Gli UUID aggiuntivi hanno la stessa protezione dei due FK storici, anche
-- quando uno studente viene eliminato o cambia ID tramite SQL amministrativo.
create or replace function public.proteggi_componenti_aggiuntivi()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and old.id = new.id then return new; end if;
  if exists (select 1 from public.coppie_studenti c where old.id = any(c.studenti_aggiuntivi_ids)) then
    raise exception 'Studente referenziato dai componenti storici di una coppia.' using errcode = '23503';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists "00_proteggi_componenti_aggiuntivi" on public.studenti;
create trigger "00_proteggi_componenti_aggiuntivi" before delete or update of id on public.studenti
for each row execute function public.proteggi_componenti_aggiuntivi();

create or replace function public.salva_coppia_gruppo(p_studenti_ids uuid[], p_coppia_id uuid default null)
returns uuid language plpgsql security invoker set search_path = public, pg_temp
as $$
declare originale public.coppie_studenti%rowtype; nuovo_id uuid;
begin
  if not coalesce(public.utente_amministratore(), false) then
    raise exception 'Operazione riservata agli amministratori.';
  end if;
  if p_studenti_ids is null or cardinality(p_studenti_ids) < 1
     or array_ndims(p_studenti_ids) <> 1 or array_lower(p_studenti_ids, 1) <> 1
     or array_position(p_studenti_ids, null) is not null
     or cardinality(p_studenti_ids) <> (select count(distinct id) from unnest(p_studenti_ids) id) then
    raise exception 'Selezionare studenti distinti e almeno un componente.';
  end if;
  if p_coppia_id is not null then
    select * into originale from public.coppie_studenti where id = p_coppia_id and attiva for update;
    if not found then raise exception 'La coppia non è più attiva. Ricaricare i dati.'; end if;
    if public.componenti_coppia(originale) @> p_studenti_ids and public.componenti_coppia(originale) <@ p_studenti_ids then
      return originale.id;
    end if;
    update public.coppie_studenti set attiva = false, data_fine = (now() at time zone 'Europe/Rome')::date where id = originale.id;
  end if;
  insert into public.coppie_studenti(studente_1_id, studente_2_id, studenti_aggiuntivi_ids, note)
    values (p_studenti_ids[1], p_studenti_ids[2], coalesce(p_studenti_ids[3:cardinality(p_studenti_ids)], '{}'::uuid[]), originale.note)
    returning id into nuovo_id;
  return nuovo_id;
end;
$$;

-- Anche i vecchi client modificano tramite la stessa transazione.
create or replace function public.modifica_coppia(p_coppia_id uuid, p_studente_1_id uuid, p_studente_2_id uuid default null)
returns uuid language sql security invoker set search_path = public, pg_temp
as $$ select public.salva_coppia_gruppo(array_remove(array[p_studente_1_id, p_studente_2_id], null), p_coppia_id) $$;

create or replace function public.gestisci_chiusura_studente_coppia()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare c public.coppie_studenti%rowtype; rimasti uuid[];
begin
  if old.ctrl_status = 0 and new.ctrl_status = 1 then
    for c in select * from public.coppie_studenti g where g.attiva and new.id = any(public.componenti_coppia(g)) order by g.id for update loop
      update public.coppie_studenti set attiva = false, data_fine = (now() at time zone 'Europe/Rome')::date where id = c.id;
      select array_agg(u.id order by u.pos) into rimasti
        from unnest(public.componenti_coppia(c)) with ordinality u(id, pos)
        join public.studenti s on s.id = u.id where u.id <> new.id and s.ctrl_status = 0;
      if cardinality(rimasti) > 0 then
        insert into public.coppie_studenti(studente_1_id, studente_2_id, studenti_aggiuntivi_ids, note)
          values (rimasti[1], rimasti[2], coalesce(rimasti[3:cardinality(rimasti)], '{}'::uuid[]), c.note);
      end if;
    end loop;
  end if;
  return new;
end;
$$;
drop trigger if exists "00_chiusura_studente_coppia_orfana" on public.studenti;
create trigger "00_chiusura_studente_coppia_orfana" before update of ctrl_status on public.studenti
for each row execute function public.gestisci_chiusura_studente_coppia();

-- Le unità con >2 membri vengono salvate come assegnazioni individuali nella
-- stessa conferma. La RPC originale continua a validare anno, storico, capienza,
-- sovrapposizioni e forzature su ogni studente, senza presupporre due membri.
-- Il collegamento all'unità d'origine resta disponibile per audit e storico.
create table if not exists public.assegnazioni_gruppi (
  assegnazione_id uuid primary key references public.assegnazioni(id) on delete restrict,
  coppia_id uuid not null references public.coppie_studenti(id) on delete restrict
);
alter table public.assegnazioni_gruppi enable row level security;
drop policy if exists lettura_gestionale on public.assegnazioni_gruppi;
create policy lettura_gestionale on public.assegnazioni_gruppi for select to authenticated
  using (public.utente_puo_leggere());
revoke all on public.assegnazioni_gruppi from public, anon, authenticated;
grant select on public.assegnazioni_gruppi to authenticated;
do $$
begin
  if to_regprocedure('public.conferma_rotazione_base(uuid,jsonb)') is null then
    alter function public.conferma_rotazione(uuid,jsonb) rename to conferma_rotazione_base;
  end if;
end;
$$;

create or replace function public.conferma_rotazione(p_periodo_rotazione_id uuid, p_assegnazioni jsonb)
returns integer language plpgsql security definer set search_path = public, pg_temp
as $$
declare voce jsonb; espanse jsonb := '[]'; c public.coppie_studenti%rowtype; membro uuid;
        numero integer; gruppi uuid[] := '{}';
begin
  if not coalesce(public.utente_amministratore(), false) then
    raise exception 'Conferma riservata agli amministratori.';
  end if;
  if p_assegnazioni is null or jsonb_typeof(p_assegnazioni) <> 'array' then
    raise exception 'Elenco assegnazioni non valido.';
  end if;
  -- Stesso ordine dei lock per conferme concorrenti.
  perform id from public.coppie_studenti where id in
    (select (v->>'coppia_id')::uuid from jsonb_array_elements(p_assegnazioni) v where v->>'coppia_id' is not null)
    order by id for update;
  for voce in select value from jsonb_array_elements(p_assegnazioni) loop
    if voce->>'coppia_id' is not null then
      if voce->>'studente_id' is not null then raise exception 'Selezionare una coppia oppure uno studente.'; end if;
      select * into c from public.coppie_studenti where id = (voce->>'coppia_id')::uuid and attiva;
      if not found then raise exception 'La coppia non è più attiva.'; end if;
      if cardinality(public.componenti_coppia(c)) > 2 then
        gruppi := array_append(gruppi, c.id);
        foreach membro in array public.componenti_coppia(c) loop
          espanse := espanse || jsonb_build_array((voce - 'coppia_id') || jsonb_build_object('studente_id', membro));
        end loop;
      else
        espanse := espanse || jsonb_build_array(voce);
      end if;
    else
      espanse := espanse || jsonb_build_array(voce);
    end if;
  end loop;
  numero := public.conferma_rotazione_base(p_periodo_rotazione_id, espanse);
  insert into public.assegnazioni_gruppi(assegnazione_id, coppia_id)
    select a.id, g.id from public.assegnazioni a join public.coppie_studenti g
      on g.id = any(gruppi) and a.studente_id = any(public.componenti_coppia(g))
    where a.periodo_rotazione_id = p_periodo_rotazione_id;
  return numero;
end;
$$;

-- Non esporre il percorso che aggira l'espansione dei gruppi.
revoke all on function public.conferma_rotazione_base(uuid,jsonb) from public, anon, authenticated;
revoke all on function public.conferma_rotazione(uuid,jsonb) from public, anon;
revoke all on function public.salva_coppia_gruppo(uuid[],uuid) from public, anon;
revoke all on function public.modifica_coppia(uuid,uuid,uuid) from public, anon;
revoke all on function public.valida_componenti_gruppo() from public, anon, authenticated;
revoke all on function public.proteggi_componenti_aggiuntivi() from public, anon, authenticated;
revoke all on function public.gestisci_chiusura_studente_coppia() from public, anon, authenticated;
grant execute on function public.conferma_rotazione(uuid,jsonb) to authenticated;
grant execute on function public.salva_coppia_gruppo(uuid[],uuid) to authenticated;
grant execute on function public.modifica_coppia(uuid,uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
