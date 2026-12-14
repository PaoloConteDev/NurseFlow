-- Consente di rappresentare una coppia temporaneamente composta da un solo studente.
-- Le assegnazioni di queste coppie vengono salvate come assegnazioni individuali,
-- così capienza e storico personale continuano a essere validati dal database.

begin;

alter table public.coppie_studenti
  alter column studente_2_id drop not null;

comment on column public.coppie_studenti.studente_2_id is
  'Secondo componente; NULL identifica una coppia orfana composta dal solo studente_1_id.';

commit;
