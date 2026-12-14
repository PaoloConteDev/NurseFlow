-- 18 · Festività nazionali automatiche
--
-- Le festività nazionali italiane bloccano le lezioni senza doverle inserire in
-- Anagrafica → Festività: 1/1, 6/1, Lunedì dell'Angelo (calcolato da Pasqua),
-- 25/4, 1/5, 2/6, 15/8, 4/10 (dal 2026), 1/11, 8/12, 25/12, 26/12.
-- Estende il trigger valida_anno_lezione (migrazioni 14, 16 e 17) mantenendo
-- gli altri controlli; come per weekend e festività, scatta solo su INSERT o
-- quando la data cambia.
--
-- Idempotente. Richiede la migrazione 17.

begin;

-- Domenica di Pasqua, calendario gregoriano (algoritmo di Meeus/Jones/Butcher).
create or replace function public.data_pasqua(p_anno int) returns date
language plpgsql immutable set search_path=public,pg_temp as $$
declare a int:=p_anno%19; b int:=p_anno/100; c int:=p_anno%100; d int; e int; f int; g int; h int; i int; k int; l int; m int;
begin
  d:=b/4; e:=b%4; f:=(b+8)/25; g:=(b-f+1)/3; h:=(19*a+b-d-g+15)%30;
  i:=c/4; k:=c%4; l:=(32+2*e+2*i-h-k)%7; m:=(a+11*h+22*l)/451;
  return make_date(p_anno,(h+l-7*m+114)/31,((h+l-7*m+114)%31)+1);
end $$;

-- Nome della festività nazionale che cade nella data, oppure null.
create or replace function public.festivita_nazionale(p_data date) returns text
language sql immutable set search_path=public,pg_temp as $$
  select case
    when p_data = public.data_pasqua(extract(year from p_data)::int) + 1 then 'Lunedì dell''Angelo (Pasquetta)'
    else case to_char(p_data,'MM-DD')
      when '01-01' then 'Capodanno'
      when '01-06' then 'Epifania'
      when '04-25' then 'Festa della Liberazione'
      when '05-01' then 'Festa dei Lavoratori'
      when '06-02' then 'Festa della Repubblica'
      when '08-15' then 'Ferragosto (Assunzione di Maria)'
      when '10-04' then case when extract(year from p_data) >= 2026 then 'Festa di San Francesco d''Assisi' end
      when '11-01' then 'Tutti i Santi (Ognissanti)'
      when '12-08' then 'Immacolata Concezione'
      when '12-25' then 'Natale'
      when '12-26' then 'Santo Stefano'
    end
  end
$$;
grant execute on function public.data_pasqua(int), public.festivita_nazionale(date) to authenticated;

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
      if not found then v_festa:=public.festivita_nazionale(new.data); end if;
      if v_festa is not null then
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

commit;
