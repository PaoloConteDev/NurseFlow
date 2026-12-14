-- Quando viene chiuso uno studente, conserva la coppia completa nello storico
-- e crea una nuova coppia orfana per il compagno ancora attivo.
-- L'intera operazione avviene nella stessa transazione dell'UPDATE studente.

begin;

create or replace function public.gestisci_chiusura_studente_coppia()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  coppia_attiva public.coppie_studenti%rowtype;
  compagno_id uuid;
begin
  if old.ctrl_status = 0 and new.ctrl_status = 1 then
    select c.*
      into coppia_attiva
      from public.coppie_studenti c
     where c.attiva
       and (c.studente_1_id = new.id or c.studente_2_id = new.id)
     order by c.data_creazione desc, c.id
     limit 1
     for update;

    if found then
      update public.coppie_studenti
         set attiva = false,
             data_fine = (now() at time zone 'Europe/Rome')::date
       where id = coppia_attiva.id;

      -- Una coppia già orfana deve soltanto essere terminata.
      if coppia_attiva.studente_2_id is not null then
        compagno_id := case
          when coppia_attiva.studente_1_id = new.id then coppia_attiva.studente_2_id
          else coppia_attiva.studente_1_id
        end;

        -- La seconda verifica rende la migrazione sicura anche in presenza di
        -- dati concorrenti o di controlli aggiuntivi installati nel database.
        if exists (
          select 1
            from public.studenti s
           where s.id = compagno_id
             and s.ctrl_status = 0
        ) and not exists (
          select 1
            from public.coppie_studenti c
           where c.attiva
             and (c.studente_1_id = compagno_id or c.studente_2_id = compagno_id)
        ) then
          insert into public.coppie_studenti (studente_1_id, studente_2_id)
          values (compagno_id, null);
        end if;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists "00_chiusura_studente_coppia_orfana" on public.studenti;
create trigger "00_chiusura_studente_coppia_orfana"
before update of ctrl_status on public.studenti
for each row
execute function public.gestisci_chiusura_studente_coppia();

create or replace function public.chiudi_studente(p_studente_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.studenti
     set ctrl_status = 1
   where id = p_studente_id
     and ctrl_status = 0;

  if not found and not exists (
    select 1
      from public.studenti
     where id = p_studente_id
       and ctrl_status = 1
  ) then
    raise exception 'Studente non trovato o chiusura non autorizzata.';
  end if;
end;
$$;

revoke all on function public.chiudi_studente(uuid) from public, anon;
grant execute on function public.chiudi_studente(uuid) to authenticated;

commit;
