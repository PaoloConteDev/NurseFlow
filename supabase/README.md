# Collegamento a Supabase

**Corsi e anagrafica amministrativa:** dopo le migrazioni 12 e 13 applicare `14_didattica.sql`. Aggiunge blocchi (nome/codice/anno 1–3), materie, docenti, assegnazioni per anno accademico e canale e lezioni. Non inserisce esempi e non riscrive dati esistenti. Le anagrafiche sono modificabili solo dagli amministratori, anche tramite le RPC precedenti; i collaboratori mantengono coppie, periodi, turnazioni e orari delle lezioni. Le letture operative restano consentite. Le nuove tabelle sono protette da RLS e registrate nel Log. Non riapplicare le migrazioni precedenti dopo la 14. Appelli e prenotazioni esami non sono ancora implementati.

Aggiornamento anno accademico: dopo le migrazioni già installate eseguire `13_anno_accademico_novembre.sql`. Allinea il calcolo del corso al periodo 1 novembre–31 ottobre senza modificare i dati. Richiede la funzione della migrazione 03 già presente nel database; non riapplicare 03 successivamente.

1. Crea un progetto Supabase e applica `schema.sql` nell'editor SQL.
2. Configura nel client `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Non inserire mai la service role key nel frontend.
4. Crea il primo record in `profili` per l'utente amministratore.

La funzione RPC `conferma_rotazione` salva tutte le assegnazioni e aggiorna il periodo nella stessa transazione PostgreSQL.

Per abilitare le coppie orfane su un database esistente, esegui anche `07_coppie_orfane.sql`. La migrazione rende facoltativo soltanto il secondo componente e non modifica le coppie o le assegnazioni già presenti.

Esegui poi `09_chiusura_studente_coppia_orfana.sql`: quando uno studente di una coppia completa viene chiuso, la coppia viene terminata e il compagno attivo viene inserito automaticamente in una nuova coppia orfana. Le operazioni sono atomiche e lo storico della coppia originale resta invariato.

Esegui infine `10_modifica_coppia.sql` per correggere i componenti delle coppie attive. La funzione termina la coppia precedente e crea quella corretta in un'unica transazione, impedendo di selezionare studenti chiusi o già occupati e senza alterare le assegnazioni storiche.

Per gestire gruppi con più di due studenti, esegui poi `11_coppie_multiple.sql`. Non riapplicare 09 o 10 dopo 11. La nuova RPC `salva_coppia_gruppo` crea o modifica gruppi di qualunque dimensione; chiudere uno studente conserva insieme i componenti ancora attivi. Le conferme dei gruppi più grandi sono salvate come assegnazioni individuali, con un collegamento storico in `assegnazioni_gruppi`, all'interno della stessa transazione e con le validazioni della conferma già installata.

La schermata Utenze usa l'API server `/api/utenze`. Configurare `SUPABASE_SERVICE_ROLE_KEY` esclusivamente sul server; non sono necessarie nuove policy di lettura pubblica dei profili. L'API verifica il ruolo amministratore prima di usare la chiave riservata.

Eseguire **`12_collaboratori_log.sql` dopo la 11**, prima di pubblicare le nuove funzioni. Aggiunge il ruolo Collaboratore con lettura e scrittura, mantenendo Utenze e Log riservati agli amministratori. Non riapplicare le migrazioni precedenti dopo la 12.

Il registro `log_operazioni` parte dall'installazione e conserva snapshot dell'autore e dei dati prima/dopo, anche se l'account viene cancellato. Trigger atomici coprono tutte le tabelle del gestionale, i profili e gli eventi Auth rilevanti, senza memorizzare password, hash, token o metadati privati. Gli utenti applicativi non possono scrivere né cancellare il Log. Le RPC `avvia_operazione_utenza` e `completa_operazione_utenza` collegano richieste ed esiti di creazione/cancellazione all'admin reale; la chiave server rimane necessaria per Auth. Trigger separati impediscono la rimozione dell'ultimo amministratore. L'API impedisce inoltre di cancellare il proprio account.
