-- NurseFlow · schema completo del database (Supabase PostgreSQL)
--
-- Esportato in sola lettura dal progetto Supabase «Planning Tirocini» il 14/12/2026.
-- Corrisponde allo stato del database dopo tutte le migrazioni installate
-- (fino a 15_periodi_dividi_canali.sql): tabelle, vincoli, indici, funzioni,
-- trigger, RLS, policy e permessi. Non contiene dati.
--
-- Uso: SOLO per creare un progetto nuovo e vuoto (SQL Editor di Supabase).
-- Non eseguirlo su un database già installato e non riapplicare dopo questo
-- file le migrazioni numerate: sono già comprese.
--
-- Nota: sul database esportato reparti.capienza_massima è obbligatoria
-- (NOT NULL), come risulta online.

begin;

-- =====================================================================
-- Tabelle
-- =====================================================================

create table public.studenti (
  id uuid default gen_random_uuid() not null,
  nome text not null,
  cognome text not null,
  matricola text,
  anno_accademico text not null,
  anno_corso text not null,
  gruppo text,
  ctrl_status integer default 0 not null,
  note text,
  creato_il timestamp with time zone default now() not null,
  aggiornato_il timestamp with time zone default now() not null
);

create table public.coppie_studenti (
  id uuid default gen_random_uuid() not null,
  studente_1_id uuid not null,
  studente_2_id uuid,
  attiva boolean default true not null,
  data_creazione date default ((now() AT TIME ZONE 'Europe/Rome'::text))::date not null,
  data_fine date,
  note text,
  creato_il timestamp with time zone default now() not null,
  aggiornato_il timestamp with time zone default now() not null,
  studenti_aggiuntivi_ids uuid[] default '{}'::uuid[] not null
);

create table public.reparti (
  id uuid default gen_random_uuid() not null,
  nome text not null,
  descrizione text,
  anno_minimo_accesso integer not null,
  capienza_massima integer not null,
  attivo boolean default true not null,
  note text,
  creato_il timestamp with time zone default now() not null,
  aggiornato_il timestamp with time zone default now() not null
);

create table public.periodi_rotazione (
  id uuid default gen_random_uuid() not null,
  nome text not null,
  data_inizio date not null,
  data_fine date not null,
  stato text default 'bozza'::text not null,
  creato_il timestamp with time zone default now() not null,
  aggiornato_il timestamp with time zone default now() not null,
  dividi_canali boolean default false not null
);

create table public.profili (
  id uuid not null,
  nome_completo text,
  ruolo text default 'visualizzatore'::text not null,
  creato_il timestamp with time zone default now() not null,
  aggiornato_il timestamp with time zone default now() not null
);

create table public.assegnazioni (
  id uuid default gen_random_uuid() not null,
  periodo_rotazione_id uuid not null,
  reparto_id uuid not null,
  coppia_id uuid,
  studente_id uuid,
  tipo_assegnazione text default 'automatica'::text not null,
  forzatura_regole boolean default false not null,
  motivo_forzatura text,
  creato_il timestamp with time zone default now() not null,
  creato_da uuid
);

create table public.reparti_frequentati (
  id uuid default gen_random_uuid() not null,
  studente_id uuid not null,
  reparto_id uuid not null
);

create table public.assegnazioni_gruppi (
  assegnazione_id uuid not null,
  coppia_id uuid not null
);

create table public.log_operazioni (
  id uuid default gen_random_uuid() not null,
  data_ora timestamp with time zone default clock_timestamp() not null,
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

create table public.blocchi_corso (
  id uuid default gen_random_uuid() not null,
  nome text not null,
  codice text not null,
  anno_corso smallint not null
);

create table public.materie (
  id uuid default gen_random_uuid() not null,
  blocco_id uuid not null,
  settore text not null,
  nome text not null
);

create table public.docenti (
  id uuid default gen_random_uuid() not null,
  nome text not null,
  cognome text not null
);

create table public.insegnamenti (
  id uuid default gen_random_uuid() not null,
  materia_id uuid not null,
  docente_id uuid not null,
  anno_accademico text not null,
  canale text not null
);

create table public.lezioni (
  id uuid default gen_random_uuid() not null,
  insegnamento_id uuid not null,
  data date not null,
  ora_inizio time without time zone not null,
  ora_fine time without time zone not null,
  aula text default ''::text not null
);

-- =====================================================================
-- Vincoli
-- =====================================================================

alter table public.studenti add constraint studenti_pkey PRIMARY KEY (id);
alter table public.studenti add constraint studenti_matricola_key UNIQUE (matricola);
alter table public.studenti add constraint studenti_anno_accademico_check CHECK ((anno_accademico ~ '^[0-9]{4}/[0-9]{4}$'::text));
alter table public.studenti add constraint studenti_anno_corso_check CHECK ((anno_corso = ANY (ARRAY['1'::text, '2'::text, '3'::text, 'X'::text])));
alter table public.studenti add constraint studenti_cognome_check CHECK ((length(btrim(cognome)) > 0));
alter table public.studenti add constraint studenti_ctrl_status_check CHECK ((ctrl_status = ANY (ARRAY[0, 1])));
alter table public.studenti add constraint studenti_gruppo_check CHECK (((gruppo = ANY (ARRAY['A'::text, 'B'::text])) OR (gruppo IS NULL)));
alter table public.studenti add constraint studenti_nome_check CHECK ((length(btrim(nome)) > 0));

alter table public.coppie_studenti add constraint coppie_studenti_pkey PRIMARY KEY (id);
alter table public.coppie_studenti add constraint coppie_studenti_check CHECK ((studente_1_id <> studente_2_id));
alter table public.coppie_studenti add constraint coppie_studenti_check1 CHECK (((data_fine IS NULL) OR (data_fine >= data_creazione)));
alter table public.coppie_studenti add constraint coppie_studenti_studente_1_id_fkey FOREIGN KEY (studente_1_id) REFERENCES public.studenti(id);
alter table public.coppie_studenti add constraint coppie_studenti_studente_2_id_fkey FOREIGN KEY (studente_2_id) REFERENCES public.studenti(id);

alter table public.reparti add constraint reparti_pkey PRIMARY KEY (id);
alter table public.reparti add constraint reparti_nome_key UNIQUE (nome);
alter table public.reparti add constraint reparti_anno_minimo_accesso_check CHECK ((anno_minimo_accesso = ANY (ARRAY[1, 2, 3])));
alter table public.reparti add constraint reparti_capienza_massima_check CHECK ((capienza_massima > 0));
alter table public.reparti add constraint reparti_nome_check CHECK ((length(btrim(nome)) > 0));

alter table public.periodi_rotazione add constraint periodi_rotazione_pkey PRIMARY KEY (id);
alter table public.periodi_rotazione add constraint periodi_rotazione_check CHECK ((data_fine >= data_inizio));
alter table public.periodi_rotazione add constraint periodi_rotazione_nome_check CHECK ((length(btrim(nome)) > 0));
alter table public.periodi_rotazione add constraint periodi_rotazione_stato_check CHECK ((stato = ANY (ARRAY['bozza'::text, 'generata'::text, 'attiva'::text, 'completata'::text])));

alter table public.profili add constraint profili_pkey PRIMARY KEY (id);
alter table public.profili add constraint profili_ruolo_check CHECK ((ruolo = ANY (ARRAY['amministratore'::text, 'collaboratore'::text, 'visualizzatore'::text, 'tutor'::text])));
alter table public.profili add constraint profili_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.assegnazioni add constraint assegnazioni_pkey PRIMARY KEY (id);
alter table public.assegnazioni add constraint assegnazioni_check CHECK (((coppia_id IS NULL) <> (studente_id IS NULL)));
alter table public.assegnazioni add constraint assegnazioni_check1 CHECK (((NOT forzatura_regole) OR (tipo_assegnazione = 'manuale'::text)));
alter table public.assegnazioni add constraint assegnazioni_tipo_assegnazione_check CHECK ((tipo_assegnazione = ANY (ARRAY['automatica'::text, 'manuale'::text])));
alter table public.assegnazioni add constraint assegnazioni_coppia_id_fkey FOREIGN KEY (coppia_id) REFERENCES public.coppie_studenti(id);
alter table public.assegnazioni add constraint assegnazioni_creato_da_fkey FOREIGN KEY (creato_da) REFERENCES auth.users(id);
alter table public.assegnazioni add constraint assegnazioni_periodo_rotazione_id_fkey FOREIGN KEY (periodo_rotazione_id) REFERENCES public.periodi_rotazione(id);
alter table public.assegnazioni add constraint assegnazioni_reparto_id_fkey FOREIGN KEY (reparto_id) REFERENCES public.reparti(id);
alter table public.assegnazioni add constraint assegnazioni_studente_id_fkey FOREIGN KEY (studente_id) REFERENCES public.studenti(id);

alter table public.reparti_frequentati add constraint reparti_frequentati_pkey PRIMARY KEY (id);
alter table public.reparti_frequentati add constraint reparti_frequentati_studente_reparto_unique UNIQUE (studente_id, reparto_id);
alter table public.reparti_frequentati add constraint reparti_frequentati_reparto_id_fkey FOREIGN KEY (reparto_id) REFERENCES public.reparti(id) ON DELETE RESTRICT;
alter table public.reparti_frequentati add constraint reparti_frequentati_studente_id_fkey FOREIGN KEY (studente_id) REFERENCES public.studenti(id) ON DELETE CASCADE;

alter table public.assegnazioni_gruppi add constraint assegnazioni_gruppi_pkey PRIMARY KEY (assegnazione_id);
alter table public.assegnazioni_gruppi add constraint assegnazioni_gruppi_assegnazione_id_fkey FOREIGN KEY (assegnazione_id) REFERENCES public.assegnazioni(id) ON DELETE RESTRICT;
alter table public.assegnazioni_gruppi add constraint assegnazioni_gruppi_coppia_id_fkey FOREIGN KEY (coppia_id) REFERENCES public.coppie_studenti(id) ON DELETE RESTRICT;

alter table public.log_operazioni add constraint log_operazioni_pkey PRIMARY KEY (id);

alter table public.blocchi_corso add constraint blocchi_corso_pkey PRIMARY KEY (id);
alter table public.blocchi_corso add constraint blocchi_corso_codice_key UNIQUE (codice);
alter table public.blocchi_corso add constraint blocchi_corso_anno_corso_check CHECK (((anno_corso >= 1) AND (anno_corso <= 3)));
alter table public.blocchi_corso add constraint blocchi_corso_codice_check CHECK ((length(btrim(codice)) > 0));
alter table public.blocchi_corso add constraint blocchi_corso_nome_check CHECK ((length(btrim(nome)) > 0));

alter table public.materie add constraint materie_pkey PRIMARY KEY (id);
alter table public.materie add constraint materie_blocco_id_settore_nome_key UNIQUE (blocco_id, settore, nome);
alter table public.materie add constraint materie_nome_check CHECK ((length(btrim(nome)) > 0));
alter table public.materie add constraint materie_settore_check CHECK ((length(btrim(settore)) > 0));
alter table public.materie add constraint materie_blocco_id_fkey FOREIGN KEY (blocco_id) REFERENCES public.blocchi_corso(id);

alter table public.docenti add constraint docenti_pkey PRIMARY KEY (id);
alter table public.docenti add constraint docenti_cognome_check CHECK ((length(btrim(cognome)) > 0));
alter table public.docenti add constraint docenti_nome_check CHECK ((length(btrim(nome)) > 0));

alter table public.insegnamenti add constraint insegnamenti_pkey PRIMARY KEY (id);
alter table public.insegnamenti add constraint insegnamenti_materia_id_docente_id_anno_accademico_canale_key UNIQUE (materia_id, docente_id, anno_accademico, canale);
alter table public.insegnamenti add constraint insegnamenti_anno_accademico_check CHECK (((anno_accademico ~ '^[0-9]{4}/[0-9]{4}$'::text) AND (("substring"(anno_accademico, 6, 4))::integer = (("substring"(anno_accademico, 1, 4))::integer + 1))));
alter table public.insegnamenti add constraint insegnamenti_canale_check CHECK ((canale = ANY (ARRAY['A'::text, 'B'::text])));
alter table public.insegnamenti add constraint insegnamenti_docente_id_fkey FOREIGN KEY (docente_id) REFERENCES public.docenti(id);
alter table public.insegnamenti add constraint insegnamenti_materia_id_fkey FOREIGN KEY (materia_id) REFERENCES public.materie(id);

alter table public.lezioni add constraint lezioni_pkey PRIMARY KEY (id);
alter table public.lezioni add constraint lezioni_insegnamento_id_data_ora_inizio_key UNIQUE (insegnamento_id, data, ora_inizio);
alter table public.lezioni add constraint lezioni_check CHECK ((ora_fine > ora_inizio));
alter table public.lezioni add constraint lezioni_insegnamento_id_fkey FOREIGN KEY (insegnamento_id) REFERENCES public.insegnamenti(id);

-- =====================================================================
-- Indici
-- =====================================================================

CREATE INDEX coppie_studente_1 ON public.coppie_studenti USING btree (studente_1_id);
CREATE INDEX coppie_studente_2 ON public.coppie_studenti USING btree (studente_2_id);
CREATE INDEX assegnazioni_periodo ON public.assegnazioni USING btree (periodo_rotazione_id);
CREATE INDEX assegnazioni_reparto ON public.assegnazioni USING btree (reparto_id);
CREATE UNIQUE INDEX assegnazioni_studente_periodo_unica ON public.assegnazioni USING btree (studente_id, periodo_rotazione_id) WHERE (studente_id IS NOT NULL);
CREATE UNIQUE INDEX assegnazioni_coppia_periodo_unica ON public.assegnazioni USING btree (coppia_id, periodo_rotazione_id) WHERE (coppia_id IS NOT NULL);
CREATE INDEX log_operazioni_richiesta_idx ON public.log_operazioni USING btree (richiesta_id);
CREATE INDEX log_operazioni_autore_idx ON public.log_operazioni USING btree (autore_id);
CREATE INDEX log_operazioni_data_idx ON public.log_operazioni USING btree (data_ora DESC, id DESC);
CREATE INDEX materie_blocco_idx ON public.materie USING btree (blocco_id);
CREATE INDEX insegnamenti_calendario_idx ON public.insegnamenti USING btree (anno_accademico, canale);
CREATE INDEX insegnamenti_docente_idx ON public.insegnamenti USING btree (docente_id);
CREATE INDEX lezioni_calendario_idx ON public.lezioni USING btree (data, insegnamento_id);

-- =====================================================================
-- Commenti
-- =====================================================================

comment on table public.reparti_frequentati is 'Reparti già frequentati dai singoli studenti senza date note.';
comment on table public.log_operazioni is 'Eventi salvati dall’attivazione della migrazione 12. Snapshot autore senza FK; password/token mai registrati.';
comment on column public.studenti.anno_accademico is 'Anno di immatricolazione immutato dal passaggio del 1 settembre; nome legacy mantenuto per compatibilità';
comment on column public.studenti.anno_corso is 'Snapshot derivato al salvataggio; per lettura e assegnazioni ricalcolare dalla data di riferimento';
comment on column public.studenti.gruppo is 'Canale A/B; nome legacy mantenuto per compatibilità';
comment on column public.coppie_studenti.studente_2_id is 'Secondo componente; NULL identifica una coppia orfana composta dal solo studente_1_id.';
comment on column public.periodi_rotazione.dividi_canali is 'Se vero, la capienza di ogni reparto è divisa a metà fra Canale A e Canale B nelle proposte di rotazione.';

-- =====================================================================
-- Funzioni: permessi
-- =====================================================================

CREATE OR REPLACE FUNCTION public.utente_amministratore()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists(select 1 from public.profili where id = auth.uid() and ruolo = 'amministratore');
$function$
;

CREATE OR REPLACE FUNCTION public.utente_puo_leggere()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists(select 1 from public.profili where id=auth.uid() and ruolo::text in ('amministratore','collaboratore','visualizzatore'));
$function$
;

CREATE OR REPLACE FUNCTION public.utente_puo_scrivere()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists(select 1 from public.profili where id=auth.uid() and ruolo::text in ('amministratore','collaboratore'));
$function$
;

-- =====================================================================
-- Funzioni: anno di corso, studenti, coppie, periodi
-- =====================================================================

CREATE OR REPLACE FUNCTION public.calcola_anno_corso_immatricolazione(p_immatricolazione text, p_data date DEFAULT ((now() AT TIME ZONE 'Europe/Rome'::text))::date)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
      return v_risultato::text;
    end;
    $function$
;

CREATE OR REPLACE FUNCTION public.imposta_aggiornato_il()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform pg_advisory_xact_lock(835421,1);
  new.aggiornato_il = now(); return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.verifica_studente_in_coppia_attiva()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform pg_advisory_xact_lock(835421,1);
  if tg_op = 'UPDATE' and (new.studente_1_id <> old.studente_1_id or new.studente_2_id <> old.studente_2_id) then
    raise exception 'Termina la coppia e creane una nuova: i componenti storici non possono essere modificati';
  end if;
  if tg_op = 'UPDATE' and not old.attiva and new.attiva then
    raise exception 'Una coppia terminata non può essere riattivata; crea una nuova coppia';
  end if;
  if tg_op = 'UPDATE' and new.data_creazione <> old.data_creazione then
    raise exception 'La data di creazione della coppia è storica e non può essere modificata';
  end if;
  if new.attiva then
    if exists(select 1 from public.studenti where id in (new.studente_1_id,new.studente_2_id) and ctrl_status <> 0) then
      raise exception 'Gli studenti chiusi non possono appartenere a una coppia attiva';
    end if;
    if exists(select 1 from public.coppie_studenti c where c.attiva and c.id <> new.id and
      (c.studente_1_id in (new.studente_1_id,new.studente_2_id) or c.studente_2_id in (new.studente_1_id,new.studente_2_id))) then
      raise exception 'Uno studente appartiene già a una coppia attiva';
    end if;
    new.data_fine = null;
  elsif new.data_fine is null then
    new.data_fine = (now() at time zone 'Europe/Rome')::date;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.verifica_studente()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform pg_advisory_xact_lock(835421,1);
  new.anno_corso = public.calcola_anno_corso_immatricolazione(new.anno_accademico);
  if new.anno_corso <> 'X' and new.gruppo is null then raise exception 'Indicare il canale A o B'; end if;
  if new.ctrl_status = 1 then
    update public.coppie_studenti set attiva = false, data_fine = greatest(data_creazione,(now() at time zone 'Europe/Rome')::date)
      where attiva and (studente_1_id = new.id or studente_2_id = new.id);
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.verifica_periodo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform pg_advisory_xact_lock(835421,1);
  if tg_op = 'UPDATE' and exists(select 1 from public.assegnazioni where periodo_rotazione_id = old.id) and
    (new.data_inizio <> old.data_inizio or new.data_fine <> old.data_fine or new.stato = 'bozza') then
    raise exception 'Le date di un periodo confermato non possono essere modificate né il periodo riportato in bozza';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.componenti_coppia(c coppie_studenti)
 RETURNS uuid[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$ select array_remove(array[c.studente_1_id, c.studente_2_id], null) || c.studenti_aggiuntivi_ids $function$
;

CREATE OR REPLACE FUNCTION public.valida_componenti_gruppo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.proteggi_componenti_aggiuntivi()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'UPDATE' and old.id = new.id then return new; end if;
  if exists (select 1 from public.coppie_studenti c where old.id = any(c.studenti_aggiuntivi_ids)) then
    raise exception 'Studente referenziato dai componenti storici di una coppia.' using errcode = '23503';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.gestisci_chiusura_studente_coppia()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.chiudi_studente(p_studente_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.salva_coppia_gruppo(p_studenti_ids uuid[], p_coppia_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare originale public.coppie_studenti%rowtype; nuovo_id uuid;
begin
  if not coalesce(public.utente_puo_scrivere(), false) then
    raise exception 'Operazione riservata agli utenti con permessi di scrittura.';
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
$function$
;

CREATE OR REPLACE FUNCTION public.modifica_coppia(p_coppia_id uuid, p_studente_1_id uuid, p_studente_2_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO 'public', 'pg_temp'
AS $function$ select public.salva_coppia_gruppo(array_remove(array[p_studente_1_id, p_studente_2_id], null), p_coppia_id) $function$
;

CREATE OR REPLACE FUNCTION public.salva_reparti_frequentati(p_studente_id uuid, p_reparto_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_reparto_ids uuid[] := coalesce(p_reparto_ids, '{}'::uuid[]);
  v_totale integer;
begin
  if not public.utente_puo_scrivere() then
    raise exception 'Operazione riservata agli utenti con permessi di scrittura.';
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
$function$
;

-- =====================================================================
-- Funzioni: assegnazioni e conferma della rotazione
-- =====================================================================

CREATE OR REPLACE FUNCTION public.verifica_assegnazione()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  componenti uuid[];
  periodo public.periodi_rotazione%rowtype;
  reparto public.reparti%rowtype;
  coppia public.coppie_studenti%rowtype;
  avvisi text[] = array[]::text[];
  occupazione integer;
begin
  perform pg_advisory_xact_lock(835421,1);
  select * into strict periodo from public.periodi_rotazione where id = new.periodo_rotazione_id;
  select * into strict reparto from public.reparti where id = new.reparto_id;
  if new.coppia_id is not null then
    select * into strict coppia from public.coppie_studenti where id = new.coppia_id;
    if not coppia.attiva then raise exception 'La coppia non è più attiva'; end if;
    componenti = array[coppia.studente_1_id,coppia.studente_2_id];
  elsif new.studente_id is not null then
    componenti = array[new.studente_id];
  else raise exception 'Indicare una coppia oppure uno studente';
  end if;
  if exists(select 1 from public.studenti where id = any(componenti) and ctrl_status <> 0) then
    raise exception 'Uno studente è chiuso e non può essere assegnato';
  end if;
  if exists(select 1 from public.assegnazioni a left join public.coppie_studenti c on c.id = a.coppia_id
    where a.id <> new.id and a.periodo_rotazione_id = new.periodo_rotazione_id and
    (a.studente_id = any(componenti) or c.studente_1_id = any(componenti) or c.studente_2_id = any(componenti))) then
    raise exception 'Uno studente ha già un assegnazione in questo periodo';
  end if;
  if not reparto.attivo then avvisi = array_append(avvisi,'reparto non attivo'); end if;
  if exists(select 1 from public.studenti where id = any(componenti) and
    case when public.calcola_anno_corso_immatricolazione(anno_accademico,periodo.data_inizio) = 'X' then 3
      else public.calcola_anno_corso_immatricolazione(anno_accademico,periodo.data_inizio)::integer end < reparto.anno_minimo_accesso) then
    avvisi = array_append(avvisi,'anno di corso non abilitato');
  end if;
  if exists(select 1 from public.assegnazioni a join public.periodi_rotazione p on p.id = a.periodo_rotazione_id
    left join public.coppie_studenti c on c.id = a.coppia_id
    where a.id <> new.id and a.reparto_id = new.reparto_id and p.data_fine < periodo.data_inizio and
    (a.studente_id = any(componenti) or c.studente_1_id = any(componenti) or c.studente_2_id = any(componenti))) then
    avvisi = array_append(avvisi,'reparto già frequentato');
  end if;
  -- Massima presenza contemporanea: considera anche periodi sovrapposti.
  select coalesce(max(presenze.numero),0) into occupazione from (
    select sum(case when a.coppia_id is not null then 2 else 1 end)::integer numero
    from (
      select periodo.data_inizio giorno union
      select p.data_inizio from public.periodi_rotazione p
      where p.data_inizio between periodo.data_inizio and periodo.data_fine
    ) giorni
    join public.periodi_rotazione p on giorni.giorno between p.data_inizio and p.data_fine
    join public.assegnazioni a on a.periodo_rotazione_id = p.id
    where a.reparto_id = new.reparto_id and a.id <> new.id
    group by giorni.giorno
  ) presenze;
  if occupazione + cardinality(componenti) > reparto.capienza_massima then
    avvisi = array_append(avvisi,'capienza massima superata');
  end if;
  if cardinality(avvisi) > 0 then
    if new.tipo_assegnazione <> 'manuale' or not new.forzatura_regole then
      raise exception 'Assegnazione non conforme: %. Confermare una forzatura manuale',array_to_string(avvisi,', ');
    end if;
    new.motivo_forzatura = concat_ws(' · ',nullif(new.motivo_forzatura,''),array_to_string(avvisi,', '));
  else new.forzatura_regole = false;
  end if;
  new.creato_da = auth.uid();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.controlla_reparti_frequentati_pregressi()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.conferma_rotazione_base(p_periodo_rotazione_id uuid, p_assegnazioni jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare periodo public.periodi_rotazione%rowtype; voce jsonb; numero integer = 0;
begin
  if not public.utente_puo_scrivere() then raise exception 'Operazione riservata agli amministratori'; end if;
  perform pg_advisory_xact_lock(835421,1);
  select * into strict periodo from public.periodi_rotazione where id = p_periodo_rotazione_id for update;
  if periodo.stato <> 'bozza' or exists(select 1 from public.assegnazioni where periodo_rotazione_id = periodo.id) then
    raise exception 'Rotazione già confermata. Ricaricare i dati prima di procedere';
  end if;
  if p_assegnazioni is null or jsonb_typeof(p_assegnazioni) is distinct from 'array' then
    raise exception 'Elenco assegnazioni non valido';
  end if;
  if jsonb_array_length(p_assegnazioni) = 0 then
    raise exception 'Non ci sono assegnazioni da salvare';
  end if;
  for voce in select value from jsonb_array_elements(p_assegnazioni) loop
    insert into public.assegnazioni(periodo_rotazione_id,reparto_id,coppia_id,studente_id,tipo_assegnazione,forzatura_regole,motivo_forzatura,creato_da)
    values(periodo.id,(voce->>'reparto_id')::uuid,nullif(voce->>'coppia_id','')::uuid,nullif(voce->>'studente_id','')::uuid,
      coalesce(voce->>'tipo_assegnazione','automatica'),coalesce((voce->>'forzatura_regole')::boolean,false),voce->>'motivo_forzatura',auth.uid());
    numero = numero + 1;
  end loop;
  update public.periodi_rotazione set stato = 'generata' where id = periodo.id;
  return numero;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.conferma_rotazione(p_periodo_rotazione_id uuid, p_assegnazioni jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare voce jsonb; espanse jsonb := '[]'; c public.coppie_studenti%rowtype; membro uuid;
        numero integer; gruppi uuid[] := '{}';
begin
  if not coalesce(public.utente_puo_scrivere(), false) then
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
$function$
;

-- =====================================================================
-- Funzioni: Log operazioni e utenze
-- =====================================================================

CREATE OR REPLACE FUNCTION public.scrivi_log_operazione(p_entita text, p_operazione text, p_record_id text, p_prima jsonb, p_dopo jsonb, p_richiesta_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_id uuid; v_autore uuid:=auth.uid(); v_email text; v_nome text; v_ruolo text;
begin
  -- L'accesso Auth aggiorna last_sign_in_at senza un JWT dell'utente.
  if p_entita='utenze' and p_operazione='accesso' then v_autore:=p_record_id::uuid; end if;
  select u.email,p.nome_completo,p.ruolo::text into v_email,v_nome,v_ruolo
  from auth.users u left join public.profili p on p.id=u.id where u.id=v_autore;
  insert into public.log_operazioni(autore_id,autore_email,autore_nome,autore_ruolo,entita,operazione,record_id,prima,dopo,richiesta_id)
  values(v_autore,v_email,v_nome,v_ruolo,p_entita,p_operazione,p_record_id,p_prima,p_dopo,p_richiesta_id) returning id into v_id;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.registra_modifica_gestionale()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_prima jsonb; v_dopo jsonb; v_id text;
begin
  if tg_op<>'INSERT' then v_prima:=to_jsonb(old); end if;
  if tg_op<>'DELETE' then v_dopo:=to_jsonb(new); end if;
  if v_prima is not distinct from v_dopo then return null; end if;
  v_id:=coalesce(v_dopo->>'id',v_prima->>'id',v_dopo->>'assegnazione_id',v_prima->>'assegnazione_id');
  perform public.scrivi_log_operazione(tg_table_name,case tg_op when 'INSERT' then 'creazione' when 'UPDATE' then 'modifica' else 'eliminazione' end,v_id,v_prima,v_dopo);
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.registra_modifica_auth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.proteggi_ultimo_amministratore()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.avvia_operazione_utenza(p_azione text, p_email text DEFAULT NULL::text, p_utente_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.completa_operazione_utenza(p_richiesta_id uuid, p_esito text, p_utente_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$
;

-- =====================================================================
-- Funzioni: didattica e anagrafiche
-- =====================================================================

CREATE OR REPLACE FUNCTION public.valida_anno_lezione()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.proteggi_anagrafica()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not public.utente_amministratore() then raise exception 'Anagrafica riservata agli amministratori.'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $function$
;

-- =====================================================================
-- Trigger
-- =====================================================================

CREATE TRIGGER verifica_studente BEFORE INSERT OR UPDATE ON public.studenti FOR EACH ROW EXECUTE FUNCTION public.verifica_studente();
CREATE TRIGGER studenti_aggiornato_il BEFORE UPDATE ON public.studenti FOR EACH ROW EXECUTE FUNCTION public.imposta_aggiornato_il();
CREATE TRIGGER "00_chiusura_studente_coppia_orfana" BEFORE UPDATE OF ctrl_status ON public.studenti FOR EACH ROW EXECUTE FUNCTION public.gestisci_chiusura_studente_coppia();
CREATE TRIGGER "00_proteggi_componenti_aggiuntivi" BEFORE DELETE OR UPDATE OF id ON public.studenti FOR EACH ROW EXECUTE FUNCTION public.proteggi_componenti_aggiuntivi();
CREATE TRIGGER trg_anagrafica_admin BEFORE INSERT OR DELETE OR UPDATE ON public.studenti FOR EACH ROW EXECUTE FUNCTION public.proteggi_anagrafica();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.studenti FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER "00_gruppo_componenti" BEFORE INSERT OR UPDATE ON public.coppie_studenti FOR EACH ROW EXECUTE FUNCTION public.valida_componenti_gruppo();
CREATE TRIGGER verifica_coppia_attiva BEFORE INSERT OR UPDATE ON public.coppie_studenti FOR EACH ROW EXECUTE FUNCTION public.verifica_studente_in_coppia_attiva();
CREATE TRIGGER coppie_studenti_aggiornato_il BEFORE UPDATE ON public.coppie_studenti FOR EACH ROW EXECUTE FUNCTION public.imposta_aggiornato_il();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.coppie_studenti FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER reparti_aggiornato_il BEFORE UPDATE ON public.reparti FOR EACH ROW EXECUTE FUNCTION public.imposta_aggiornato_il();
CREATE TRIGGER trg_anagrafica_admin BEFORE INSERT OR DELETE OR UPDATE ON public.reparti FOR EACH ROW EXECUTE FUNCTION public.proteggi_anagrafica();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.reparti FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER verifica_periodo BEFORE INSERT OR UPDATE ON public.periodi_rotazione FOR EACH ROW EXECUTE FUNCTION public.verifica_periodo();
CREATE TRIGGER periodi_rotazione_aggiornato_il BEFORE UPDATE ON public.periodi_rotazione FOR EACH ROW EXECUTE FUNCTION public.imposta_aggiornato_il();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.periodi_rotazione FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER profili_aggiornato_il BEFORE UPDATE ON public.profili FOR EACH ROW EXECUTE FUNCTION public.imposta_aggiornato_il();
CREATE TRIGGER trg_proteggi_admin BEFORE DELETE OR UPDATE OF ruolo, id ON public.profili FOR EACH ROW EXECUTE FUNCTION public.proteggi_ultimo_amministratore();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.profili FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER verifica_assegnazione BEFORE INSERT OR UPDATE ON public.assegnazioni FOR EACH ROW EXECUTE FUNCTION public.verifica_assegnazione();
CREATE TRIGGER trg_controlla_reparti_frequentati_pregressi BEFORE INSERT OR UPDATE OF reparto_id, coppia_id, studente_id, forzatura_regole ON public.assegnazioni FOR EACH ROW EXECUTE FUNCTION public.controlla_reparti_frequentati_pregressi();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.assegnazioni FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.assegnazioni_gruppi FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER trg_anagrafica_admin BEFORE INSERT OR DELETE OR UPDATE ON public.reparti_frequentati FOR EACH ROW EXECUTE FUNCTION public.proteggi_anagrafica();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.reparti_frequentati FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.blocchi_corso FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.materie FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.docenti FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();
CREATE TRIGGER trg_valida_anno BEFORE UPDATE ON public.insegnamenti FOR EACH ROW EXECUTE FUNCTION public.valida_anno_lezione();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.insegnamenti FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();
CREATE TRIGGER trg_valida_anno BEFORE INSERT OR UPDATE ON public.lezioni FOR EACH ROW EXECUTE FUNCTION public.valida_anno_lezione();
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON public.lezioni FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_gestionale();

-- Trigger sugli account Supabase Auth (Log e protezione dell'ultimo amministratore)
CREATE TRIGGER trg_log_operazioni AFTER INSERT OR DELETE OR UPDATE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.registra_modifica_auth();
CREATE TRIGGER trg_proteggi_admin BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.proteggi_ultimo_amministratore();

-- =====================================================================
-- Row Level Security e policy
-- =====================================================================

alter table public.studenti enable row level security;
alter table public.coppie_studenti enable row level security;
alter table public.reparti enable row level security;
alter table public.periodi_rotazione enable row level security;
alter table public.profili enable row level security;
alter table public.assegnazioni enable row level security;
alter table public.reparti_frequentati enable row level security;
alter table public.assegnazioni_gruppi enable row level security;
alter table public.log_operazioni enable row level security;
alter table public.blocchi_corso enable row level security;
alter table public.materie enable row level security;
alter table public.docenti enable row level security;
alter table public.insegnamenti enable row level security;
alter table public.lezioni enable row level security;

create policy lettura_gestionale on public.studenti for select to authenticated using (public.utente_puo_leggere());
create policy gestione_amministratori on public.studenti for all to authenticated using (public.utente_puo_scrivere()) with check (public.utente_puo_scrivere());

create policy lettura_gestionale on public.coppie_studenti for select to authenticated using (public.utente_puo_leggere());
create policy gestione_amministratori on public.coppie_studenti for all to authenticated using (public.utente_puo_scrivere()) with check (public.utente_puo_scrivere());

create policy lettura_gestionale on public.reparti for select to authenticated using (public.utente_puo_leggere());
create policy gestione_amministratori on public.reparti for all to authenticated using (public.utente_puo_scrivere()) with check (public.utente_puo_scrivere());

create policy lettura_gestionale on public.periodi_rotazione for select to authenticated using (public.utente_puo_leggere());
create policy gestione_amministratori on public.periodi_rotazione for all to authenticated using (public.utente_puo_scrivere()) with check (public.utente_puo_scrivere());

create policy lettura_proprio_profilo on public.profili for select to authenticated using ((id = auth.uid()));
create policy lettura_amministratori on public.profili for select to authenticated using (public.utente_amministratore());

create policy lettura_gestionale on public.assegnazioni for select to authenticated using (public.utente_puo_leggere());
create policy lettura_amministratori on public.assegnazioni for select to authenticated using (public.utente_puo_leggere());

create policy lettura_gestionale on public.reparti_frequentati for select to authenticated using (public.utente_puo_leggere());
create policy scrittura_amministratori on public.reparti_frequentati for all to authenticated using (public.utente_puo_scrivere()) with check (public.utente_puo_scrivere());

create policy lettura_gestionale on public.assegnazioni_gruppi for select to authenticated using (public.utente_puo_leggere());

create policy lettura_admin on public.log_operazioni for select to authenticated using (public.utente_amministratore());

create policy lettura_didattica on public.blocchi_corso for select to authenticated using (public.utente_puo_leggere());
create policy inserimento_didattica on public.blocchi_corso for insert to authenticated with check (public.utente_amministratore());
create policy modifica_didattica on public.blocchi_corso for update to authenticated using (public.utente_amministratore()) with check (public.utente_amministratore());

create policy lettura_didattica on public.materie for select to authenticated using (public.utente_puo_leggere());
create policy inserimento_didattica on public.materie for insert to authenticated with check (public.utente_amministratore());
create policy modifica_didattica on public.materie for update to authenticated using (public.utente_amministratore()) with check (public.utente_amministratore());

create policy lettura_didattica on public.docenti for select to authenticated using (public.utente_puo_leggere());
create policy inserimento_didattica on public.docenti for insert to authenticated with check (public.utente_amministratore());
create policy modifica_didattica on public.docenti for update to authenticated using (public.utente_amministratore()) with check (public.utente_amministratore());

create policy lettura_didattica on public.insegnamenti for select to authenticated using (public.utente_puo_leggere());
create policy inserimento_didattica on public.insegnamenti for insert to authenticated with check (public.utente_amministratore());
create policy modifica_didattica on public.insegnamenti for update to authenticated using (public.utente_amministratore()) with check (public.utente_amministratore());

create policy lettura_didattica on public.lezioni for select to authenticated using (public.utente_puo_leggere());
create policy inserimento_didattica on public.lezioni for insert to authenticated with check (public.utente_puo_scrivere());
create policy modifica_didattica on public.lezioni for update to authenticated using (public.utente_puo_scrivere()) with check (public.utente_puo_scrivere());

-- =====================================================================
-- Permessi sulle tabelle (anon: nessun accesso)
-- =====================================================================

revoke all on all tables in schema public from anon, authenticated;

grant select on public.studenti, public.coppie_studenti, public.reparti, public.periodi_rotazione,
  public.profili, public.assegnazioni, public.reparti_frequentati, public.assegnazioni_gruppi,
  public.log_operazioni, public.blocchi_corso, public.materie, public.docenti, public.insegnamenti,
  public.lezioni to authenticated;
grant insert, update on public.studenti, public.coppie_studenti, public.reparti, public.periodi_rotazione,
  public.blocchi_corso, public.materie, public.docenti, public.insegnamenti, public.lezioni to authenticated;
grant delete, insert, references, trigger, truncate, update on public.reparti_frequentati to authenticated;

-- =====================================================================
-- Permessi sulle funzioni
-- =====================================================================

-- RPC e funzioni richiamabili dagli utenti collegati
revoke all on function public.utente_amministratore() from public, anon;
revoke all on function public.utente_puo_leggere() from public, anon;
revoke all on function public.utente_puo_scrivere() from public, anon;
revoke all on function public.calcola_anno_corso_immatricolazione(text, date) from public, anon;
revoke all on function public.salva_reparti_frequentati(uuid, uuid[]) from public, anon;
revoke all on function public.chiudi_studente(uuid) from public, anon;
revoke all on function public.modifica_coppia(uuid, uuid, uuid) from public, anon;
revoke all on function public.salva_coppia_gruppo(uuid[], uuid) from public, anon;
revoke all on function public.conferma_rotazione(uuid, jsonb) from public, anon;
revoke all on function public.avvia_operazione_utenza(text, text, uuid) from public, anon;
revoke all on function public.completa_operazione_utenza(uuid, text, uuid) from public, anon;

grant execute on function public.utente_amministratore() to authenticated;
grant execute on function public.utente_puo_leggere() to authenticated;
grant execute on function public.utente_puo_scrivere() to authenticated;
grant execute on function public.calcola_anno_corso_immatricolazione(text, date) to authenticated;
grant execute on function public.salva_reparti_frequentati(uuid, uuid[]) to authenticated;
grant execute on function public.chiudi_studente(uuid) to authenticated;
grant execute on function public.modifica_coppia(uuid, uuid, uuid) to authenticated;
grant execute on function public.salva_coppia_gruppo(uuid[], uuid) to authenticated;
grant execute on function public.conferma_rotazione(uuid, jsonb) to authenticated;
grant execute on function public.avvia_operazione_utenza(text, text, uuid) to authenticated;
grant execute on function public.completa_operazione_utenza(uuid, text, uuid) to authenticated;

-- Funzioni interne: non richiamabili direttamente dall'API
revoke all on function public.conferma_rotazione_base(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.gestisci_chiusura_studente_coppia() from public, anon, authenticated;
revoke all on function public.valida_componenti_gruppo() from public, anon, authenticated;
revoke all on function public.proteggi_componenti_aggiuntivi() from public, anon, authenticated;
revoke all on function public.scrivi_log_operazione(text, text, text, jsonb, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.registra_modifica_gestionale() from public, anon, authenticated;
revoke all on function public.registra_modifica_auth() from public, anon, authenticated;
revoke all on function public.proteggi_ultimo_amministratore() from public, anon, authenticated;
revoke all on function public.valida_anno_lezione() from public, anon, authenticated;
revoke all on function public.proteggi_anagrafica() from public, anon, authenticated;

commit;
