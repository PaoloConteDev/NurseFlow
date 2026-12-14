# NurseFlow — passaggio di consegne per Claude

**14 dicembre 2026 · Europe/Rome**

NurseFlow è il gestionale didattico del corso di laurea in Infermieristica. La copia di lavoro è `D:\Nurseflow`. Se usi Claude Code sullo stesso PC, apri questa cartella e parti da questo documento. Tutti i percorsi qui sotto sono relativi a quella cartella. Dal 14 dicembre 2026 il progetto è nel repository privato https://github.com/PaoloConteDev/NurseFlow (branch `main`). `outputs/`, `tmp/` e i file `.env` restano solo sul PC originale. Il quadro deriva dai sorgenti, dalle migrazioni, dai registri locali e dalle verifiche eseguite il 14 dicembre.

## Stato del progetto

- **Tirocinio** comprende Panoramica, Planning, Coppie e Turnazioni. Sono disponibili anagrafiche, assegnazioni di reparto con anteprima e conferma, storico individuale, reparti pregressi e due esportazioni PDF.
- **Corsi** include il piano di studi, i docenti per anno accademico e canale, e il calendario mensile delle lezioni con agenda e filtri. La configurazione è in **Anagrafica → Didattica**. L'attivazione dipende dalla migrazione SQL 14.
- **Esami** ha una schermata dedicata. Calendario degli appelli e prenotazioni sono ancora da implementare. Il calendario delle lezioni permette di inserire e correggere gli orari. Il rilevamento dei conflitti fra aula, docente e canale è ancora da implementare.
- **Anagrafica** raccoglie Studenti, Reparti, Didattica, Utenze e Log. La migrazione 14 riserva agli amministratori le scritture sulle anagrafiche e sul catalogo didattico. I collaboratori mantengono le operazioni su coppie, periodi, rotazioni e lezioni. I visualizzatori possono consultare i dati operativi ed esportare i PDF. Il ruolo tutor è inattivo. La consultazione autorizzata dei dati del tirocinio può comprendere entrambi i canali.
- Sono pronti quattro lotti di importazione per lo storico dei tirocini del secondo e del terzo anno, con SQL, trascrizioni e verifiche locali. L'esecuzione sul Supabase remoto resta da accertare.

## Architettura e regole da preservare

**Frontend e dati.** App Router di Next.js, React 19, TypeScript, Tailwind 4 e componenti shadcn. Gli script locali usano Vinext/Vite. La pagina `/` carica `GestionaleConnesso`, con login Supabase email/password. L'account Auth deve avere un record abilitato in `profili`. Il gestionale usa Supabase PostgreSQL via `@supabase/supabase-js`, con RLS e funzioni RPC per le operazioni transazionali. Le letture principali sono paginate per caricare anche lo storico. Il prototipo `app/gestionale-tirocini.tsx` e `lib/rotazione/demo-data.ts` sono riferimenti separati. `db/`, `drizzle/` ed `examples/d1/` appartengono alla struttura di partenza e il gestionale attivo persiste i dati in Supabase.

**Studenti e anno di corso.** `studenti.anno_accademico` rappresenta l'anno di immatricolazione, `gruppo` è il canale A/B e `ctrl_status = 0` identifica gli studenti attivi. L'anno di corso deriva dall'immatricolazione, con cambio il **1º novembre in Europe/Rome** e valore `X` per fuori corso. `anno_corso` è uno snapshot di compatibilità. L'anno di accesso per le rotazioni si calcola alla data di inizio del periodo. Esempio: chi si è immatricolato nel 2025/2026 entra al secondo anno il 1º novembre 2026.

**Coppie e gruppi.** Un'unità attiva può avere uno, due o più studenti. Ciascuno può appartenere a una sola unità attiva. La modifica termina la precedente e ne crea una nuova per preservare i membri storici. Chiudendo uno studente, la transazione mantiene insieme i compagni rimasti attivi, anche se ne resta uno solo. Le coppie storiche di due mantengono il loro formato. Una coppia orfana genera un'assegnazione individuale. I gruppi più grandi producono assegnazioni individuali con riferimento all'unità storica in `assegnazioni_gruppi`.

**Rotazioni.** Dopo aver configurato studenti, gruppi e reparti, si crea un periodo. Ricerca e filtri determinano i gruppi eleggibili, con tutti i componenti inclusi nei criteri. Gli studenti senza gruppo sono segnalati. Il motore greedy valuta prima i gruppi con meno alternative e bilancia il carico fra i reparti idonei. Contano anno minimo, stato del reparto, capienza in singoli studenti, occupazione dei periodi sovrapposti e reparti già assegnati o frequentati. `capienza_massima = NULL` equivale a illimitata. L'anteprima resta in memoria e può essere corretta, con conferma esplicita per le forzature segnalate. La RPC `conferma_rotazione` ripete i controlli lato database, salva le assegnazioni e aggiorna il periodo nella stessa transazione.

**Planning, storico e PDF.** Il Planning mostra le assegnazioni confermate per singolo studente. La vista iniziale è «In corso oggi», calcolata dalle date inclusive del periodo a Roma. Sono disponibili i filtri per reparto, studente o matricola, anno, canale e periodo. Le presenze giornaliere sono fuori dal perimetro di questa vista. Lo storico senza date vive in `reparti_frequentati`, compare nella scheda studente e influisce sulle proposte, senza occupare posti nei periodi. **Esporta PDF** offre la vista filtrata oppure l'intero anno accademico, includendo i periodi parzialmente sovrapposti. Il PDF annuale usa l'anno di corso alla data di inizio del periodo e il canale attuale. **Studenti → Stampa riassunto** produce un PDF per coorti di immatricolazione, diviso per anno di corso e canale, con reparti pregressi e turnazioni concluse deduplicati. Comprende chi è privo di storico e può includere gli studenti chiusi. I PDF sono generati nel browser con pdfmake.

**Corsi e lezioni.** Il piano di studi è comune ai canali. `blocchi_corso` contiene codice, titolo e anno di corso, `materie` contiene le materie dei blocchi, `docenti` i docenti. `insegnamenti` collega materia e docente per anno accademico e canale e ammette più docenti. `lezioni` eredita anno/canale dall'insegnamento e tiene data, orari locali e aula facoltativa. Il database valida che la fine sia successiva all'inizio, che la data rientri nell'anno accademico e che il cambio di anno di un insegnamento sia compatibile con le lezioni esistenti. Per preservare gli incarichi storici si crea un nuovo insegnamento per il nuovo anno.

**Utenze e Log.** `/api/utenze` verifica il bearer token presso Supabase Auth e il ruolo amministrativo prima di usare la service role key sul server. L'interfaccia consente elenco paginato degli account, creazione e cancellazione con conferma. La creazione annulla l'account appena creato se fallisce il salvataggio del profilo. L'API protegge l'account in uso e il database protegge l'ultimo amministratore. Il Log è amministrativo, paginato e filtrabile, con operazione, autore e dettagli prima/dopo. I trigger e le RPC registrano le operazioni a partire dalla migrazione 12, compresi gli eventi Auth previsti.

## Dove prendere i file

| Area | File e cartelle |
| --- | --- |
| Documentazione precedente | [README.md](README.md) e [supabase/README.md](supabase/README.md). Alcuni passaggi descrivono fasi precedenti. Per i ruoli correnti fanno fede frontend e migrazione 14. |
| Accesso, menu e tirocinio | [app/page.tsx](app/page.tsx), [app/gestionale-connesso.tsx](app/gestionale-connesso.tsx), [app/presenze-studenti.tsx](app/presenze-studenti.tsx), [lib/dati-gestionale.ts](lib/dati-gestionale.ts). |
| Motore e modello | [lib/rotazione/motore.ts](lib/rotazione/motore.ts), [lib/rotazione/types.ts](lib/rotazione/types.ts), [lib/rotazione/coppie.ts](lib/rotazione/coppie.ts), [lib/rotazione/presenze.ts](lib/rotazione/presenze.ts). |
| Didattica | [app/corsi.tsx](app/corsi.tsx), [lib/didattica.ts](lib/didattica.ts), [lib/dati-didattica.ts](lib/dati-didattica.ts), [supabase/14_didattica.sql](supabase/14_didattica.sql). |
| Auth, permessi, Utenze e Log | [lib/supabase.ts](lib/supabase.ts), [lib/permessi.ts](lib/permessi.ts), [app/api/utenze/route.ts](app/api/utenze/route.ts), [lib/server/utenze.ts](lib/server/utenze.ts), [app/utenze.tsx](app/utenze.tsx), [app/log-operazioni.tsx](app/log-operazioni.tsx). |
| Esportazioni | [app/esporta-planning.tsx](app/esporta-planning.tsx), [app/stampa-riassunto-studenti.tsx](app/stampa-riassunto-studenti.tsx), `lib/pdf/`, `lib/rotazione/planning-report.ts`, `lib/rotazione/riassunto-studenti.ts`. |
| Setup e build | [package.json](package.json), `package-lock.json`, [.env.example](.env.example), [vite.config.ts](vite.config.ts), `build/`, `scripts/`, `.openai/hosting.json`. |
| Test e prove | `tests/`; [scripts/verifica-planning-pdf.mjs](scripts/verifica-planning-pdf.mjs), [scripts/verifica-riassunto-pdf.mjs](scripts/verifica-riassunto-pdf.mjs); immagini di verifica in `outputs/` e `presenze-verifica.jpg`. |

### Database e importazioni

In `supabase/` sono presenti le migrazioni **07–14**.

| Migrazione | Funzione |
| --- | --- |
| 07–10 | Coppie orfane, storico manuale senza date, chiusura studente con gestione del compagno, modifica coppie con conservazione dello storico. |
| 11 | Gruppi con più di due studenti e conferme compatibili con le assegnazioni precedenti. |
| 12 | Collaboratori, log e tracciamento delle operazioni sulle utenze, protezione dell'ultimo amministratore. |
| 13 | Anno accademico da novembre. Richiede la funzione SQL introdotta con la 03. |
| 14 | Catalogo didattico, lezioni e aggiornamento dei permessi sulle anagrafiche. Richiede le migrazioni 12 e 13. |

**Installazione da zero.** `supabase/schema.sql` è l'esportazione in sola lettura dello schema del progetto Supabase «Planning Tirocini» (14 dicembre 2026): comprende tutte le migrazioni fino alla 15 e serve solo per un progetto nuovo e vuoto. Non riapplicare dopo di esso le migrazioni numerate. Gli script `02`–`06` originari restano assenti. Il test sull'import studenti è stato rimosso.

I quattro lotti preparati il **9 novembre 2026** si trovano sotto `outputs/importazioni/`. Le cifre sono quelle documentate nelle trascrizioni e nelle verifiche locali PGlite.

| Lotto | Cartella operativa | Evidenze locali |
| --- | --- | --- |
| Storico terzo anno, canale A, fonte `Reparti.docx` | `2026-11-09_canale_a/` | 45 studenti, 292 associazioni distinte. [Verifica](tmp/docx/canale-a/verifica.txt) |
| Storico terzo anno, canale B, fonte `STORICO TIROCINIO STUDENTI CANALE B.pdf` | `2026-11-09_canale_b/` | 46 studenti, 312 associazioni distinte. Sono presenti anche script di rettifica mirata. [Verifica](tmp/pdfs/canale-b/verifica.txt) |
| Planning terzo anno A/B dal 1º settembre al 30 novembre 2026, fonte fotografica | `2026-11-09_planning_ab/` | 83 voci, 40 A e 43 B. Nella prova con i primi due lotti già presenti, 81 associazioni risultavano già registrate e 2 nuove. [Verifica](tmp/planning-settembre-novembre-2026/verifica.txt) |
| Planning secondo anno dal 1º ottobre al 22 dicembre 2026, fonte PDF | `2026-11-09_secondo_anno_ottobre_dicembre/` | 97 nominativi, 53 A e 44 B. [Verifica](tmp/pdfs/planning-secondo-anno/verifica.txt) |

Ogni lotto ha `CONTROLLO_*.sql` in sola lettura, `IMPORTA_*_DA_SQL_EDITOR.sql` per l'inserimento, diagnostica dei reparti e trascrizioni CSV. Le cartelle citate nelle verifiche conservano anche dati intermedi e generatori. I documenti sorgente originali non sono stati trovati nella copia locale. Gli import aggiungono voci a `reparti_frequentati`. Sono transazionali e ripetibili, escludono gli studenti chiusi e bloccano la scrittura se gli abbinamenti fra gli attivi sono mancanti o ambigui. Per accertare cosa è già entrato in Supabase, partire dai `CONTROLLO_*.sql` e dal Log. Prima di eseguire un file di import dal SQL Editor, verificare profilo amministrativo, canale, anno, reparti e anomalie riportate. Il SQL usa l'identità di un profilo amministratore già esistente per attribuire il Log.

## Avvio e stato operativo

Requisito di progetto: **Node ≥ 22.13**. Il PC è stato verificato con Node 22.14. Da PowerShell nella cartella del progetto:

```powershell
npm.cmd ci
npm.cmd run dev
```

L'app locale si apre su `http://127.0.0.1:5173`. Il client legge `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. La `.env.local` esistente contiene le due impostazioni pubbliche. Per l'API Utenze serve inoltre `SUPABASE_SERVICE_ROLE_KEY` nell'ambiente **server**, assente dalla configurazione locale rilevata. Sul Worker questa chiave va configurata come secret. Il nome corretto per la chiave pubblica è quello di `.env.example` e `lib/supabase.ts`. `supabase/README.md` cita ancora il vecchio nome `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Per compilare si usa `npm.cmd run build`. L'output locale esistente è `dist/`; `dist/server/wrangler.json` configura il Worker e `npm.cmd start` lo serve localmente con Wrangler. Il [log di deploy](tmp/deploy-icona-log.txt) documenta la pubblicazione su Cloudflare Workers del 9 ottobre 2026. La build locale più recente ha file datati 9 novembre. La corrispondenza fra il sito attuale, la build locale e lo stato delle migrazioni remote è da verificare nei pannelli Cloudflare e Supabase. [Indirizzo del sito dal log](https://nurseflow.planning-tirocini.workers.dev)

### Verifiche del passaggio di consegne

- `node node_modules/typescript/bin/tsc --noEmit --incremental false` concluso con esito positivo.
- `npm test` (14 dicembre, dopo il ripristino di `supabase/schema.sql`): 97 test, tutti passati. `tests/database.test.mjs` installa `schema.sql` in un PostgreSQL in memoria e verifica permessi per ruolo, gruppi, rotazioni, Log e didattica.
- Le verifiche locali delle migrazioni usano PGlite. I log sotto `tmp/` raccolgono gli esiti delle build precedenti e delle prove degli import. Per questo passaggio ho mantenuto la build esistente e svolto verifiche locali, senza eseguire migrazioni, import o pubblicazioni.

## Come passare il materiale a Claude

Sul PC basta dare a Claude Code accesso alla cartella di progetto e indicargli `HANDOFF_CLAUDE.md`. Se trasferisci il progetto su un altro sistema, porta l'intero albero dei sorgenti e i file di configurazione, comprese `supabase/`, `tests/`, `.openai/hosting.json`, `package.json`, `package-lock.json` e questo documento. Le dipendenze si rigenerano con `npm ci`. Cartelle come `node_modules/`, `.next/`, `.vinext/`, `.npm-cache/`, `.sites-runtime/`, `.wrangler/` e `dist/` sono riproducibili o specifiche della macchina. Prendi le impostazioni del nuovo ambiente da `.env.example` e recupera le chiavi server dall'ambiente autorizzato. Escludi `.env.local`, credenziali e dati identificativi da eventuali upload. `outputs/importazioni/`, alcuni file in `tmp/`, screenshot e l'eventuale dump SQL possono contenere dati degli studenti o degli amministratori. Tienili nella cartella locale e usa copie anonimizzate quando serve condividere esempi esternamente.
