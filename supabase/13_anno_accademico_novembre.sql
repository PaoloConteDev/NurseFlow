-- Applicare dopo le migrazioni già installate. Nessun aggiornamento dei dati.
-- Conserva firma, tipo di ritorno (anche enum), default, proprietario e permessi
-- della funzione esistente, usata dai trigger e dalle validazioni delle rotazioni.
begin;

do $migrazione$
declare
  v_funzione regprocedure := to_regprocedure('public.calcola_anno_corso_immatricolazione(text,date)');
  v_argomenti text;
  v_ritorno text;
begin
  if v_funzione is null then
    raise exception 'Funzione di calcolo mancante: installare prima la migrazione 03_immatricolazione_automatica.sql.';
  end if;
  select pg_get_function_arguments(v_funzione), pg_get_function_result(v_funzione)
    into v_argomenti, v_ritorno;
  execute format($definizione$
    create or replace function public.calcola_anno_corso_immatricolazione(%s)
    returns %s language plpgsql stable set search_path = public
    as $corpo$
    declare
      v_data date := coalesce($2, (now() at time zone 'Europe/Rome')::date);
      v_inizio integer;
      v_fine integer;
      v_anno integer;
      v_corso integer;
      v_risultato text;
    begin
      if $1 is null or $1 !~ '^[0-9]{4}/[0-9]{4}$' then
        raise exception 'Anno di immatricolazione non valido: usare il formato 2025/2026.';
      end if;
      v_inizio := split_part($1, '/', 1)::integer;
      v_fine := split_part($1, '/', 2)::integer;
      if v_fine <> v_inizio + 1 then
        raise exception 'L’anno di immatricolazione deve contenere due anni consecutivi.';
      end if;
      v_anno := extract(year from v_data)::integer;
      if extract(month from v_data) < 11 then v_anno := v_anno - 1; end if;
      v_corso := v_anno - v_inizio + 1;
      if v_corso < 1 then
        raise exception 'L’anno di immatricolazione è futuro rispetto alla data di riferimento.';
      end if;
      v_risultato := case when v_corso > 3 then 'X' else v_corso::text end;
      return v_risultato::%s;
    end;
    $corpo$;
  $definizione$, v_argomenti, v_ritorno, v_ritorno);
end;
$migrazione$;

commit;
