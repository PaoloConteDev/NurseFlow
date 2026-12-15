# NurseFlow

Gestionale didattico per corsi, esami e tirocini degli studenti di infermieristica.

## Corsi, esami, tirocinio e anagrafica

Dopo il login la pagina iniziale presenta **Corsi**, **Esami**, **Tirocinio** e, soltanto per gli amministratori, **Anagrafica**. Il menu principale mantiene le stesse aree. Tirocinio contiene Panoramica, Planning, Coppie e Turnazioni; Anagrafica contiene Studenti, Reparti, Didattica, Utenze e Log. Le schede individuali e le letture necessarie al Planning e alle coppie restano disponibili agli utenti abilitati.

Per attivare la didattica sul database esistente, applicare **`supabase/14_didattica.sql` dopo le migrazioni 12 e 13**. È una migrazione atomica e ripetibile, senza dati dimostrativi e senza riscrivere studenti o assegnazioni esistenti. Non riapplicare le migrazioni precedenti dopo la 14. L'area Tirocinio e la pagina iniziale funzionano anche prima dell'installazione: Corsi segnala l'aggiornamento necessario.

Il modello Supabase comprende:

- `blocchi_corso`: nome completo del blocco (es. «A.1 Nozioni di Fisica, Biochimica e Biologia»), codice univoco (es. `A5001`) e anno di corso 1, 2 o 3;
- `materie`: materie appartenenti al blocco, con settore scientifico disciplinare e nome (es. `FIS/07` Fisica, `BIO/10` Biochimica, `BIO/13` Biologia Applicata);
- `docenti`: nome e cognome del docente;
- `insegnamenti`: assegnazione materia–docente per anno accademico e canale A/B; sono ammessi più docenti per la stessa materia;
- `lezioni`: data, ora iniziale, ora finale e aula facoltativa, collegate a un insegnamento. L'anno accademico e il canale derivano dall'insegnamento, evitando valori discordanti.

L'amministratore configura questi dati da **Anagrafica → Didattica**, creando prima blocchi, materie e docenti, poi le assegnazioni per anno e canale. Si può aggiungere un anno accademico indicando l'anno iniziale nel campo dedicato. Il piano di studi è comune ai canali; i docenti visualizzati dipendono dall'anno accademico e dal canale selezionati. Per conservare le assegnazioni dei docenti degli anni precedenti, creare un nuovo insegnamento per il nuovo anno anziché modificare quello storico.

**Corsi → Calendario** mostra un calendario mensile con agenda, filtri per anno accademico, canale e anno di corso; selezionare un giorno restringe l'agenda a quella data. Amministratori e collaboratori possono inserire e correggere lezioni; i visualizzatori possono consultarle. Gli orari sono locali `Europe/Rome`. Anche il database verifica che la fine sia successiva all'inizio e che la data rientri nel periodo 1 novembre–31 ottobre; non consente di spostare un insegnamento su un anno incompatibile con le lezioni già salvate. Non è ancora implementato il controllo delle sovrapposizioni di aula/docente/canale.

Con la migrazione 14, **le modifiche a studenti, reparti e reparti pregressi sono riservate agli amministratori**, anche nelle RPC esistenti. Blocchi, materie, docenti e assegnazioni docenti hanno scritture RLS solo amministrative. Le scritture operative di coppie, periodi e rotazioni restano disponibili ai collaboratori. Tutte le nuove tabelle usano RLS e alimentano il Log amministrativo. La migrazione non abilita cancellazioni del catalogo o delle lezioni.

**Esami** è per ora una sezione dedicata con stato esplicito: calendario degli appelli e prenotazioni non sono ancora implementati.

Verifica dedicata: `node --experimental-strip-types --test tests/didattica.test.mjs`. Esegue la migrazione 14 su PostgreSQL locale PGlite, con un contratto simulato delle funzioni precedenti, e verifica vincoli, permessi, registro e filtri. Non applica SQL al progetto Supabase remoto.

## Funzioni incluse

- dashboard con anno accademico calcolato in timezone `Europe/Rome`;
- anagrafica studenti con anno di immatricolazione, corso automatico, canale A/B e stato `ctrl_status`;
- gestione di coppie, gruppi e studenti singoli, ricerca per nome/cognome dei componenti e conservazione dello storico;
- reparti con livello minimo e capienza facoltativa in numero di studenti (vuota = senza limite);
- sezione Planning con assegnazioni individuali filtrabili per reparto, studente/matricola, anno di corso, canale e periodo;
- generazione greedy delle rotazioni, prima per le coppie con meno alternative;
- anteprima, modifica manuale, warning e conferma delle forzature;
- storico individuale ricavato dalle assegnazioni;
- reparti già frequentati inseribili per singolo studente anche senza date;
- **Anagrafica → Studenti → Stampa riassunto**: selezione multipla degli anni accademici di immatricolazione e PDF con intestazioni Anno I, Anno II, Anno III o Fuori corso, calcolate nell’anno accademico corrente e divise per canale. Elenca ogni studente e i suoi reparti pregressi e delle turnazioni confermate già concluse, senza duplicati; comprende anche chi non ha reparti registrati. Include di base gli studenti attivi, con opzione per i chiusi. Il PDF è generato sul dispositivo;
- schema PostgreSQL/Supabase con nomenclatura italiana, RLS e RPC transazionale.

## Avvio locale

1. Copiare `.env.example` in `.env.local` e impostare URL del progetto e publishable key Supabase. La configurazione locale di questo progetto è già compilata; `.env.local` è escluso da Git.
2. In **Supabase → SQL Editor → New query**, incollare tutto `supabase/schema.sql` ed eseguire. Non inserisce dati dimostrativi e non cancella lo storico. Prima di applicarlo a un database già popolato, fare un backup e verificare le eventuali personalizzazioni delle policy: lo script reinstalla le policy delle sei tabelle del gestionale.
3. In **Authentication → Users → Add user → Create new user**, creare l'utente amministratore con email e password, confermando l'email. Non inviare password o chiavi segrete in chat.
4. Nel SQL Editor eseguire `supabase/02_primo_amministratore.sql`, sostituendo `SOSTITUISCI_CON_LA_TUA_EMAIL` con l'email dell'utente appena creato.
5. Avviare l'app e accedere con quell'utente.

```bash
npm install
npm run dev
```

Aprire `http://127.0.0.1:5173`. L'interfaccia attiva è `app/gestionale-connesso.tsx`: login Supabase Auth e dati reali delle tabelle italiane. Il vecchio prototipo `app/gestionale-tirocini.tsx` e i dati dimostrativi non vengono caricati dalla pagina.

L'anteprima di una rotazione resta in memoria finché non viene confermata; la conferma chiama una funzione PostgreSQL transazionale. Filtri e ricerca delimitano le coppie considerate: tutti i componenti devono rientrarvi. Anche gli studenti attivi senza coppia vengono assegnati, da soli, come studenti singoli. Una rotazione confermata non viene sovrascritta dall'interfaccia.

Il campo **Anno di immatricolazione** indica quando è iniziato il percorso. Il corso è calcolato automaticamente dalla differenza con l'anno accademico corrente, con cambio il 1° novembre in Europe/Rome: immatricolazione 2025/2026 → primo anno fino al 31 ottobre 2026, secondo nel 2026/2027, terzo nel 2027/2028, poi X. Il corso non è più selezionabile manualmente e non esiste più la procedura di avanzamento: l'immatricolazione non viene mai spostata dall'avanzamento del calendario. I filtri iniziali includono tutte le coorti attive, non soltanto i nuovi iscritti.

Per le rotazioni il livello di accesso è calcolato alla data di inizio del periodo, sia nell'anteprima sia nel database. Lo storico delle assegnazioni non viene riscritto.

### Aggiornamento di un database già installato

Eseguire **soltanto** `supabase/03_immatricolazione_automatica.sql` nel SQL Editor, poi premere Riprova/Ricarica nell'app. Lo script è atomico e ripetibile: sostituisce le funzioni di calcolo/validazione e rimuove la vecchia RPC di avanzamento manuale; non modifica valori di anagrafiche, canali, utenti, coppie o assegnazioni. Prima di aggiornare un database reale è comunque opportuno effettuare un backup.

Per compatibilità, nel database rimangono i nomi `anno_accademico` (ora significa anno di immatricolazione) e `gruppo` (mostrato come Canale). `anno_corso` è uno snapshot ricalcolato al salvataggio, non la fonte per leggere il corso corrente: app e controlli di assegnazione lo derivano sempre dall'immatricolazione e dalla data di riferimento. Non occorrono sincronizzazioni periodiche del database.

I valori inseriti precedentemente sono interpretati come anni di immatricolazione, secondo la nuova convenzione richiesta. Se qualche record era stato registrato invece con l'anno accademico di riferimento, o era già stato aggiornato dalla vecchia procedura di avanzamento, correggerne esplicitamente l'immatricolazione. Il sistema non può ricostruirla con certezza. Il nuovo `schema.sql` include già le modifiche per installazioni da zero.

### Capienza facoltativa e studenti nei reparti

Per un database già installato, dopo la migrazione 03 eseguire `supabase/04_capienza_facoltativa.sql` nel SQL Editor. Rimuove soltanto l'obbligo di compilare la capienza: i limiti esistenti restano invariati, così come anagrafiche e assegnazioni. È atomico e ripetibile; non serve reinstallare lo schema. Lasciare il campo vuoto per salvare `NULL` (senza limite), oppure indicare un intero positivo. Zero non significa illimitato. Accesso per anno, storico personale e gli altri vincoli restano validi anche senza limite.

Il motore bilancia le destinazioni senza trattare i reparti illimitati come sempre vuoti: per confrontare il carico usa come riferimento la maggiore capienza dichiarata tra i reparti attivi (o 2 se tutte sono vuote), senza applicarla come tetto di assegnazione.

La sezione **Planning** legge soltanto assegnazioni confermate e mostra ogni componente di una coppia in una riga distinta, conservando anche coppie terminate, reparti disattivati e studenti chiusi nello storico. La vista iniziale è **In corso oggi**, determinata dalle date inclusive del periodo in Europe/Rome, non dal suo stato manuale. Il filtro Periodo permette di vedere anche assegnazioni passate e future. Anno di corso e canale sono quelli dell'anagrafica attuale, anche nello storico. Non è un registro della frequenza effettiva: bozze, anteprime e studenti senza assegnazione non compaiono.

### Studenti singoli (coppie orfane nel database)

Per consentire un solo componente in una coppia, eseguire una volta `supabase/07_coppie_orfane.sql` nel SQL Editor. Una coppia orfana partecipa normalmente alla generazione delle rotazioni, ma occupa un solo posto. Alla conferma viene salvata come assegnazione individuale dello studente, così lo storico personale rimane valido anche dopo un futuro abbinamento con un altro orfano. La procedura per unire due coppie orfane non è ancora disponibile.

Eseguire quindi `supabase/09_chiusura_studente_coppia_orfana.sql`. Da quel momento, chiudere lo stato di uno studente appartenente a una coppia completa termina la coppia originale e crea automaticamente una coppia orfana con l'altro studente, se ancora attivo. Chiusura, termine e creazione avvengono nella stessa transazione; le coppie già orfane vengono soltanto terminate.

Per abilitare il pulsante **Modifica** sulle coppie attive, eseguire anche `supabase/10_modifica_coppia.sql`. Una correzione non riscrive i componenti della coppia storica: termina la coppia errata e ne crea una nuova con gli studenti selezionati, nella stessa transazione. In questo modo le rotazioni già confermate continuano a mostrare i componenti originali.

### Coppie con più studenti e vista reparti per anno

Per un database esistente già aggiornato alle migrazioni 07-10, eseguire **`supabase/11_coppie_multiple.sql`** nel SQL Editor. È atomica e ripetibile: aggiunge i componenti oltre il secondo senza riscrivere le coppie e le assegnazioni preesistenti. Non eseguire nuovamente le migrazioni 09 e 10 dopo la 11, perché ripristinerebbero le vecchie funzioni.

La schermata **Coppie** permette di selezionare uno, due o più studenti, cercarli e rimuoverli dalla selezione. Ogni studente può appartenere a una sola unità attiva. Modificare un gruppo termina quello precedente e crea il nuovo; chiudere un componente mantiene insieme tutti i membri ancora attivi, creando una coppia orfana se ne rimane uno. Storico, ricerca, filtri, rotazioni, Planning e PDF considerano tutti i componenti. La capienza è sempre espressa in singoli studenti.

Le conferme di unità con più di due membri vengono espanse in assegnazioni individuali nella stessa transazione della RPC di conferma già installata, che mantiene i controlli per anno, reparti frequentati, sovrapposizioni, capienza e forzature. La tabella `assegnazioni_gruppi` conserva il collegamento all'unità storica d'origine. Le coppie di due e le assegnazioni precedenti mantengono il formato esistente. La RPC interna di conferma è sottratta all'accesso dei client.

Nei filtri di **Reparti**, il toggle **Visualizzazione per anno** mostra tre colonne: dal 1°, dal 2° e dal 3° anno. Ogni reparto compare soltanto nella colonna del suo anno minimo di accesso. Ricerca e filtro anno restano applicati; le colonne senza risultati mostrano un messaggio. Su schermi piccoli le colonne si dispongono una sotto l'altra.

### Utenze gestite dall'amministratore

La schermata **Utenze** è visibile soltanto agli amministratori. Elenca tutti gli account Supabase Auth, inclusi quelli senza profilo, in pagine da 50 utenti, mostrando email, nome, permessi, data di creazione e ultimo accesso. **Nuova utenza** crea l'account con email, password e ruolo `visualizzatore`, `collaboratore` oppure `amministratore`. Il ruolo tutor rimane non abilitato e non viene proposto per le nuove utenze.

Configurare **`SUPABASE_SERVICE_ROLE_KEY` esclusivamente nell'ambiente server** (in `.env.local` per lo sviluppo, oppure tra i segreti del runtime dell'hosting). Il progetto usa già `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. La nuova chiave non deve avere il prefisso `NEXT_PUBLIC_`, entrare nel repository, essere inserita nel browser o essere condivisa in chat. Riavviare il server locale dopo la configurazione. Per Cloudflare usare un secret del Worker; la compatibilità Node del progetto rende le variabili disponibili al runtime server.

L'API `/api/utenze` verifica ad ogni richiesta il token con Supabase Auth e il ruolo corrente del chiamante usando il suo accesso ordinario. Solo dopo questa verifica usa il client amministrativo sul server. Le risposte non sono memorizzabili in cache e non includono password o metadati Auth privati. La creazione conferma l'email e salva il profilo: l'utente può accedere subito senza invio di email. Se il profilo fallisce, l'account appena creato viene eliminato; se anche l'annullamento fallisce, la schermata segnala esplicitamente di controllare l'account in Supabase. Password e permessi degli account esistenti non vengono modificati.

I test dedicati sono `tests/gruppi.test.mjs`, `tests/gruppi-migrazione.test.mjs` e `tests/utenze.test.mjs`. La fixture SQL della nuova migrazione simula il contratto precedente; non sostituisce una prova sul database reale. In questo checkout mancano lo schema di base e gli script di importazione richiamati da due suite preesistenti: tali suite non possono essere eseguite integralmente finché i file non vengono ripristinati.

### Collaboratori, cancellazione utenze e Log

Eseguire **`supabase/12_collaboratori_log.sql` dopo la migrazione 11**, prima di pubblicare questo aggiornamento. È atomica e ripetibile. Non riapplicare le migrazioni precedenti dopo la 12: ripristinerebbero funzioni o policy meno recenti. La migrazione estende le policy e le RPC di scrittura del gestionale senza estendere `utente_amministratore()` né i privilegi sui profili.

Il ruolo **Collaboratore** consulta e modifica studenti, coppie, reparti, periodi, reparti pregressi e rotazioni. Può usare Planning e PDF. **Utenze** e **Log** restano esclusivamente amministrativi, anche attraverso API e RLS; non può cambiare i propri permessi.

In **Utenze**, **Elimina** richiede una conferma esplicita con l'email dell'account. La cancellazione è definitiva: elimina l'account Auth e il profilo collegato, mantenendo i dati del gestionale e il registro. L'account collegato non è cancellabile. Trigger PostgreSQL proteggono l'ultimo amministratore anche da cancellazioni o cambi ruolo diretti e concorrenti. Se altri vincoli del database impediscono la cancellazione, l'API segnala l'errore e non rimuove i dati collegati per aggirarlo.

**Log** offre paginazione, filtri per sezione, operazione ed email dell'autore e dettaglio prima/dopo dei campi modificati. I trigger registrano creazioni, modifiche ed eliminazioni effettivamente salvate su tutte le tabelle del gestionale, compresi i cambiamenti automatici delle coppie e delle rotazioni e i profili. Gli eventi Auth includono creazioni, cancellazioni, accessi e cambi password; le richieste di gestione utenze e i loro esiti sono collegati all'amministratore che le ha avviate. Gli aggiornamenti tecnici Auth senza eventi rilevanti sono esclusi. Gli eventi dei servizi senza utente autenticato sono identificati come sistema.

Il registro inizia dall'attivazione della migrazione: gli eventi precedenti non sono ricostruibili. Letture, ricerche, anteprime non salvate e PDF locali non generano eventi di modifica. Gli snapshot dell'autore non hanno FK, quindi sopravvivono alla cancellazione dell'account. Gli account client, compresi gli amministratori, possono soltanto leggere il Log; inserimenti, modifiche ed eliminazioni sono riservati alle funzioni interne. Password, hash, token e metadati Auth privati non vengono salvati. Un errore nella transazione annulla anche gli eventi corrispondenti.

Le mutazioni dell'API Utenze richiedono che le RPC del registro siano installate: un preflight fallito impedisce la chiamata Auth. Se Auth riesce ma il collegamento dell'esito alla richiesta fallisce, la risposta conferma l'operazione svolta con un avviso; i trigger del database mantengono gli eventi effettivi. Test aggiuntivi: `tests/collaboratori-log.test.mjs` e `tests/permessi.test.mjs`.

### Reparti già frequentati senza date

Per registrare lo storico precedente all’uso del gestionale, eseguire una volta `supabase/08_reparti_frequentati_senza_date.sql` nel SQL Editor. Lo script aggiunge una relazione individuale tra studente e reparto, senza richiedere date o creare periodi fittizi.

Dalla sezione **Studenti**, usare il pulsante **Reparti** sulla riga dello studente oppure **Gestisci** nella sua scheda. È possibile selezionare più reparti e modificare la selezione in seguito. Queste voci:

- impediscono al motore di riproporre lo stesso reparto, salvo forzatura esplicita;
- sono visibili nello storico individuale anche agli utenti in sola lettura;
- non compaiono nel Planning e non occupano posti, perché non rappresentano una rotazione con date note.

Lo script è atomico e ripetibile e non modifica studenti, coppie, periodi o assegnazioni già presenti.

### Esportazione PDF del Planning

Il pulsante **Esporta PDF** offre due modalità, con riepilogo dei criteri e conteggi prima del download:

- **Vista attuale**: stesse righe e filtri della schermata, con anno di corso/canale attuali.
- **Anno accademico**: tutte le assegnazioni confermate dal 1 novembre al 31 ottobre, ignorando i filtri della schermata. Include anche periodi parzialmente sovrapposti e conserva le date originali. Il corso viene calcolato alla data originale di inizio della rotazione, il canale resta quello attuale perché non ne esiste uno storico.

Il documento A4 orizzontale è generato sul dispositivo con pdfmake e font Roboto inclusi nell'app (caricamento differito): non invia anagrafiche a servizi PDF esterni, non scrive nel database e non richiede migrazioni SQL. Riporta data/ora Europe/Rome, conteggi distinti, criteri, tabella con intestazioni ripetute e numerazione delle pagine. Un risultato vuoto può essere esportato e viene esplicitamente indicato. Bozze e anteprime non confermate sono escluse. L'esportazione usa i dati già caricati nel Planning: premere **Ricarica** se si desidera includere modifiche appena effettuate da altri utenti.

Se il browser non avvia il download automatico, la finestra mantiene un link **Scarica PDF** al documento generato. Il link viene rimosso al cambio di modalità/anno o alla chiusura; non crea un archivio pubblico dei documenti.

Verifica layout con dati fittizi (300 studenti): `node --experimental-strip-types scripts/verifica-planning-pdf.mjs`. I PDF di prova sono in `tmp/pdfs/` e non sono scaricati dal database.

### Utenze in sola lettura

Per il database esistente eseguire **una sola volta** `supabase/05_accesso_visualizzatori.sql` nel SQL Editor. Aggiunge la lettura delle cinque tabelle del gestionale al ruolo `visualizzatore`, senza modificare dati o ruoli esistenti. È atomico e ripetibile; non reinstallare `schema.sql`. Per nuove installazioni lo schema include già questa configurazione.

Per ogni nuova utenza:

1. Creare l'account da Authentication → Users in Supabase, con email e password. Non condividere password o chiavi segrete in chat.
2. Aprire `supabase/06_nuovo_visualizzatore.sql`: l'email di prova è già impostata a `guest@test.com`. Per altre utenze sostituirla con l'email desiderata e impostare `nome_visualizzatore`.
3. Eseguire lo script nel SQL Editor e accedere all'app con il nuovo account. **Non usare `02_primo_amministratore.sql` per questi utenti.**

Un account Auth da solo non dà accesso al gestionale: deve essere associato a un profilo abilitato. Lo script 06 non crea account Auth, non cambia password e rifiuta di cambiare ruolo ad amministratori o tutor. Il default della colonna `profili.ruolo` è ora `visualizzatore`, ma i profili non vengono creati automaticamente.

Il visualizzatore accede a Panoramica, Planning, Studenti, Coppie, Reparti e Rotazioni. Può cercare, filtrare, consultare lo storico (anche studenti chiusi e coppie terminate) e scaricare entrambi i PDF. Non vede comandi di creazione/modifica/chiusura o generazione delle rotazioni. Le policy RLS negano anche le scritture tramite API; dopo la migrazione 12 la conferma delle rotazioni è consentita ad amministratori e collaboratori. Ogni utente legge solo il proprio profilo; nessun utente può promuoversi tramite API. Il ruolo tutor rimane non abilitato.

La sola lettura consente di vedere **tutte le anagrafiche** e copiare/esportare i dati: assegnare questo ruolo solo a persone autorizzate. Non limita la consultazione a un canale o reparto. Dopo una modifica dei ruoli premere Ricarica (o effettuare un nuovo accesso); i permessi del database si applicano indipendentemente dalla schermata già aperta.

### Accesso e protezione dei dati

- Non usare mai una chiave `secret` o `service_role` nel frontend. La publishable key è pubblica per definizione; la protezione è affidata a Supabase Auth, privilegi PostgreSQL e RLS.
- Tutte le tabelle del gestionale sono protette: accesso anonimo negato, consultazione per amministratori, collaboratori e visualizzatori, scrittura per amministratori e collaboratori e nessuna autopromozione tramite API. Utenze e Log sono riservati agli amministratori. Tutor e account senza profilo abilitato non accedono ai dati.
- Non esiste registrazione pubblica nell'interfaccia. Per un gestionale chiuso, disabilitare anche le nuove registrazioni nelle impostazioni Auth di Supabase; creare gli utenti dal pannello.
- Usare inizialmente dati fittizi. Prima di caricare anagrafiche reali, verificare con l'istituzione la regione del progetto, le autorizzazioni al trattamento e la procedura di backup.
- Questa configurazione non pubblica il frontend su Internet: l'hosting dell'app va configurato separatamente. Impostare le stesse due variabili pubbliche nell'ambiente di build dell'hosting, poi ricompilare.

### Anno accademico da novembre

L’anno accademico va dal **1 novembre al 31 ottobre**, con cambio a mezzanotte in `Europe/Rome`. Il corso automatico, i controlli delle anteprime e il riepilogo PDF annuale seguono questo intervallo. Per esempio, chi è immatricolato nel 2025/2026 resta al primo anno fino al 31 ottobre 2026 e passa al secondo il 1 novembre 2026.

Sul database esistente eseguire **`supabase/13_anno_accademico_novembre.sql`** prima di usare salvataggi e conferme con la nuova regola. Lo script sostituisce il calcolo SQL già usato da trigger e RPC, conservando la firma e il tipo di ritorno esistenti; non modifica anagrafiche, immatricolazioni, snapshot del corso, coppie o assegnazioni. Non riapplicare la precedente migrazione 03 dopo la 13. In questo checkout lo schema base e la migrazione 03 non sono presenti: la 13 richiede che siano già installati nel database. La fixture del test dedicato non sostituisce la verifica sul database remoto.

## Verifica

```bash
npm test
npx tsc --noEmit
npm run build
```

I test includono algoritmo, corso derivato dall'immatricolazione e cambio anno in Europe/Rome, più esecuzione dello schema su PostgreSQL locale PGlite con un ambiente Auth simulato. Verificano RLS, componenti storici immutabili, duplicati, capienza con periodi sovrapposti, forzature, rollback e migrazione senza modifiche ai dati esistenti. Il runtime di test include `gen_random_uuid` senza l'estensione `pgcrypto`; l'unica riga omessa nei test è la sua installazione. Questi test non sostituiscono una prova di login e salvataggio nel progetto Supabase remoto, da eseguire dopo l'installazione dello schema.
