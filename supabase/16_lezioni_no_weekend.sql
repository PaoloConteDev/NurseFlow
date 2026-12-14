-- 16 · Niente lezioni di sabato e domenica
--
-- Estende il trigger valida_anno_lezione (migrazione 14) mantenendo i controlli
-- esistenti: una lezione non può essere inserita, né spostata, in una data che
-- cade di sabato o domenica. Il controllo scatta solo su INSERT o quando la
-- data cambia, così le eventuali lezioni già salvate nel weekend non bloccano la
-- migrazione e restano modificabili (per esempio per spostarle a un giorno feriale).
--
-- Idempotente. Richiede la migrazione 14.

begin;

create or replace function public.valida_anno_lezione() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare v_anno text;
begin
  if tg_table_name='lezioni' then
    select anno_accademico into v_anno from public.insegnamenti where id=new.insegnamento_id;
    if new.data < make_date(substring(v_anno,1,4)::int,11,1) or new.data > make_date(substring(v_anno,6,4)::int,10,31) then
      raise exception 'La data della lezione deve rientrare nell’anno accademico % (novembre-ottobre).',v_anno;
    end if;
    if (tg_op='INSERT' or new.data is distinct from old.data) and extract(isodow from new.data) in (6,7) then
      raise exception 'Non si possono programmare lezioni di sabato o domenica.';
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

commit;
