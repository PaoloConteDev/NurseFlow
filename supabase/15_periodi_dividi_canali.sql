-- 15 · Periodi con posti divisi tra Canale A e Canale B
--
-- Aggiunge a periodi_rotazione l'opzione scelta alla creazione del periodo.
-- Quando è attiva, l'anteprima della rotazione riserva a ciascun canale metà
-- della capienza di ogni reparto (arrotondata per eccesso: 10 → 5 + 5,
-- 7 → al massimo 4 per canale e 7 in totale). I reparti senza limite non sono divisi.
--
-- La quota per canale è controllata dall'anteprima e, se superata, richiede la
-- forzatura motivata come le altre regole. La RPC conferma_rotazione continua a
-- ricontrollare capienza totale, anno, storico e stato del reparto; questa
-- migrazione non la modifica.
--
-- Idempotente. Richiede le migrazioni precedenti (fino alla 14).

begin;

alter table public.periodi_rotazione
  add column if not exists dividi_canali boolean not null default false;

comment on column public.periodi_rotazione.dividi_canali is
  'Se vero, la capienza di ogni reparto è divisa a metà fra Canale A e Canale B nelle proposte di rotazione.';

commit;
