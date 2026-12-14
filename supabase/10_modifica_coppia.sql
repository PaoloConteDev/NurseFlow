-- Corregge una coppia attiva senza riscrivere lo storico delle assegnazioni.
-- La coppia precedente viene terminata e ne viene creata una nuova con i
-- componenti corretti, nella stessa transazione PostgreSQL.

begin;

create or replace function public.modifica_coppia(
  p_coppia_id uuid,
  p_studente_1_id uuid,
  p_studente_2_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  coppia_attuale public.coppie_studenti%rowtype;
  nuova_coppia_id uuid;
  numero_componenti integer;
begin
  if p_studente_1_id is null then
    raise exception 'Selezionare almeno uno studente.';
  end if;
  if p_studente_2_id is not null and p_studente_1_id = p_studente_2_id then
    raise exception 'I due componenti della coppia devono essere diversi.';
  end if;

  select c.*
    into coppia_attuale
    from public.coppie_studenti c
   where c.id = p_coppia_id
     and c.attiva
   for update;

  if not found then
    raise exception 'La coppia non è più attiva. Ricaricare i dati e riprovare.';
  end if;

  -- Invertire primo e secondo componente non costituisce una modifica.
  if (
    coppia_attuale.studente_2_id is null
    and p_studente_2_id is null
    and coppia_attuale.studente_1_id = p_studente_1_id
  ) or (
    coppia_attuale.studente_2_id is not null
    and p_studente_2_id is not null
    and (
      (coppia_attuale.studente_1_id = p_studente_1_id and coppia_attuale.studente_2_id = p_studente_2_id)
      or
      (coppia_attuale.studente_1_id = p_studente_2_id and coppia_attuale.studente_2_id = p_studente_1_id)
    )
  ) then
    return coppia_attuale.id;
  end if;

  select count(*)::integer
    into numero_componenti
    from public.studenti s
   where s.ctrl_status = 0
     and s.id in (p_studente_1_id, p_studente_2_id);

  if numero_componenti <> (case when p_studente_2_id is null then 1 else 2 end) then
    raise exception 'È possibile selezionare soltanto studenti attivi.';
  end if;

  if exists (
    select 1
      from public.coppie_studenti c
     where c.attiva
       and c.id <> p_coppia_id
       and (
         c.studente_1_id in (p_studente_1_id, p_studente_2_id)
         or c.studente_2_id in (p_studente_1_id, p_studente_2_id)
       )
  ) then
    raise exception 'Uno degli studenti appartiene già a un’altra coppia attiva.';
  end if;

  update public.coppie_studenti
     set attiva = false,
         data_fine = (now() at time zone 'Europe/Rome')::date
   where id = coppia_attuale.id;

  insert into public.coppie_studenti (studente_1_id, studente_2_id, note)
  values (p_studente_1_id, p_studente_2_id, coppia_attuale.note)
  returning id into nuova_coppia_id;

  return nuova_coppia_id;
end;
$$;

revoke all on function public.modifica_coppia(uuid, uuid, uuid) from public, anon;
grant execute on function public.modifica_coppia(uuid, uuid, uuid) to authenticated;

commit;
