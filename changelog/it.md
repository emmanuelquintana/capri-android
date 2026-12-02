# Changelog (Italiano)

Lo stesso di CHANGELOG.md (spagnolo, l’originale), in italiano: l’app lo mostra quando è in italiano.

## 1.13.0

- **Chromebook:** Capri si adatta alle finestre e alla tastiera dei Chromebook.
- **Kick e TikTok in modalità diretta, senza chiave:** incolla il link del tuo canale Kick o il tuo @utente di TikTok e Capri legge la chat della tua diretta, come con Twitch. Se TikTok non risponde, torna a leggere i commenti sul tuo schermo.
- **Menu riorganizzati e ricerca:** in alto nell’app c’è una barra di ricerca che trova qualsiasi cosa (impostazioni, funzioni, comandi, abiti…) e ti porta subito lì, con la scheda aperta. Le schede di Funzioni e delle schermate lunghe delle Impostazioni ora sono ripiegate, con nome e una riga, per vedere tutto a colpo d’occhio. I comandi sono usciti dal menu in basso (c’è un pulsante ben visibile in Novità), il lettore sta subito prima di Impostazioni e Impostazioni è sempre l’ultima. Il negozio della community passa per primo in Personalizza e compare anche in Novità, e il tour delle novità ora mostra lo scanner di sicurezza e il negozio.
- **Scanner di sicurezza (Funzioni):** controlla le tue app e qualsiasi file scelto senza chiedere permessi pericolosi (le banche si fidano ancora di Capri). Legge i segnali d'allarme di ogni app (non da uno store, servizio di accessibilità, amministratore del dispositivo, legge gli SMS…) e, se incolli la tua chiave VirusTotal gratuita, chiede se scanner noti segnalano l'app o il file: viene inviata solo l'impronta (SHA-256), mai il file. Non cancella né blocca nulla; decidi tu nelle Impostazioni di Android. Non è un antivirus completo.
- Correzione: scegliere un file per la chat e caricare una skin usavano lo stesso codice interno e potevano confondersi.
- **Capisce molto meglio ciò che dici:** ciò che sentono le sue orecchie passive (piccolo modello offline) viene trascritto di nuovo dal riconoscimento vocale del telefono, molto più preciso, con la lingua fissata e i tuoi comandi come suggerimento; il microfono alza da solo le voci basse. Se il telefono non lo permette, funziona come prima.
- **Udito più fine, con la tua chiave (facoltativo):** nelle impostazioni vocali puoi attivare che ciò che chiedi dopo il suo nome sia scritto da un modello Whisper nel cloud, con la tua chiave Groq (gratuita) o OpenAI. Dal telefono esce solo l'audio di quella richiesta, mai l'ascolto passivo, e funziona su qualsiasi Android. Se fallisce, tutto va avanti come prima.
- **Comandi sentiti male, perdonati:** se il riconoscitore scrive «maja el volumen» o «alo whatsapp», Capri lo porta al comando più simile (ora, data, musica, volume, torcia, meteo, aprire app) quando il testo così com'è non viene capito, senza toccare ciò che è per la sua IA.
- **Guardaroba rinnovato:** quattro nuovi outfit natalizi (Maglione natalizio, Renna, Babbo Natale e Schiaccianoci) e filtri per categoria (Quotidiano, Anime, Fantasy, Gamer, Cyberpunk, Natale). Le novità hanno l’etichetta «Nuovo» e la scheda di Personalizza conta e mostra da sola outfit e accessori: tutto ciò che entra nel guardaroba compare lì.
- **Accessori di Natale per qualsiasi outfit:** corna di renna con luci, cappello da schiaccianoci, corona di neve, berretto con pompon, luci di Natale, bastoncino di zucchero e regalo.
- **Nuovi effetti in movimento:** neve, luci di Natale, stelle, cuori, petali, pioggia di codice e glitch. Le aure ora si vedono intere nella miniatura (prima erano tagliate) e hanno un nome.
- **Outfit che si vedevano male:** la Cacciatrice di demoni (e altri) non ha più la gonna tagliata a rettangolo né un pezzo staccato accanto; le miniature sono nitide.
- **Inviare la tua skin è un modulo sul web:** il pulsante nello store e in «Crea la tua Capri» apre la pagina per mandare il disegno con i tuoi crediti; Emma deve solo approvarlo.
- **Il tuo account salva di più:** le skin della community che hai aggiunto tornano da sole su un telefono nuovo, insieme a guardaroba ed effetti.
- **✨ Novità**
- Le nuove impostazioni ora viaggiano con il tuo account: modalità Natale, pronomi e personalità, notizie del giorno, app musicale e player, voce nel cloud (servizio, modello e voce, mai le tue chiavi) e la Now Bar. Ciò che dipende da ogni telefono (app scelte, Home Assistant, chiavi, prestazioni) resta su di esso.
- La sua voce parla più veloce: la connessione a Fish Audio ed ElevenLabs si apre mentre la sua IA scrive, e la frase successiva viene richiesta mentre quella attuale suona, senza pause tra l'una e l'altra.
- Scegli le app che Capri può annunciare e attiva Non disturbare quando vuoi silenzio.
- Importa la musica scaricata e chiedi brani per titolo e artista; se un brano manca, Capri prova il servizio scelto.
- Capri può scegliere un modello locale in base alla memoria e allo spazio disponibili.
- Collega una diretta YouTube con la tua chiave per leggere la chat; Twitch si legge incollando solo il link, senza chiave; TikTok usa ancora lo schermo.
- Prova la conversazione continua su Android; l’interruzione dipende dalla cancellazione dell’eco del dispositivo.
- Disattiva le animazioni per tenere Capri ferma con dialoghi e controlli disponibili.
- **Negozio di skin della community:** nel suo Guardaroba un nuovo pulsante apre le skin fatte dalla community. Ognuna dice chi l’ha disegnata e se è fatta con l’IA o a mano, e puoi darle il tuo cuore. Ordinale per più votate o più recenti. Si vede solo un’anteprima leggera: la skin completa si scarica quando la aggiungi, e poi resta tra i suoi outfit da mettere quando vuoi.
- Verifica più rigorosa di aggiornamenti e modelli vocali. Associa di nuovo gli hook di Termux una volta. Le statistiche sono facoltative e Ollama su un altro dispositivo usa HTTPS.
- **Musica, riconoscimento e impostazioni.** Aggiungi file locali o collega Spotify Connect. Cerca su TIDAL e Deezer. Capri aspetta meglio le pause e puoi cercare nelle impostazioni.
- **Spotify ora si collega davvero:** l'indirizzo di ritorno ora è `capri://spotify-callback` (Spotify rifiutava il vecchio come «non sicuro») e torna da solo a Capri. La guida alla connessione è stata ridisegnata e la barra delle schede non la copre più.
- **Lettore rinnovato:** la scheda Musica è solo il lettore (con il volto di Capri), carica le tue playlist e i brani preferiti di Spotify, e i controlli rispondono subito. Chiavi, connessione e guida sono in Impostazioni › Lettore.
- **Musica in stile Spotify, con Capri:** le tue playlist sono grandi schede con copertina, aprendone una vedi i brani e toccandone uno si apre il grande player con lei accanto. «Cambia la musica in…» ora funziona a voce e in chat, e Spotify suona sempre su questo dispositivo, non su un altro del tuo account.
- **Twitch in modalità diretta:** incolla il link del tuo canale Twitch (senza chiave) e Capri legge la chat. Anche YouTube Live, con la tua chiave.
- **Capri, la tua assistente:** «spegni le luci», «accendi il ventilatore del salotto», «metti il condizionatore a 22 gradi», «apri le tapparelle». Collega Home Assistant in Impostazioni › Casa intelligente (Alexa, Google Home, Hue, IKEA, Tuya e altri si collegano a Home Assistant; non c’è un’altra via aperta). Il tuo token resta sigillato sul telefono.
- **Chiamate con la voce:** «chiama mamma», «fai una chiamata ad Ana», «chiama il 555…». Cerca il nome nei tuoi contatti (se lo permetti in Tu › I tuoi contatti), perdona gli errori del riconoscimento e apre il telefono con il numero pronto; tu tocchi chiama.
- **Sveglie e timer a voce:** «metti una sveglia alle 7», «svegliami alle 6:30», «timer di 5 minuti». Vengono impostati nell’app Orologio del telefono, in 9 lingue; anche scrivendo nella chat.
- **Notizie del giorno da sola:** ogni tanto, al posto di un commento a caso, Capri ti racconta a voce un titolo del giorno (Google News nella tua lingua, senza account). Si spegne in Impostazioni › Notizie del giorno.
- **Capisce molto meglio i tuoi comandi:** se il riconoscimento scrive male il verbo o aggiunge una parola in più davanti, Capri capisce comunque cosa intendevi. Prova tutte le versioni sentite e tiene quella che è un comando; i comandi si risolvono sul telefono, senza IA. La prima volta che attivi la modalità Natale dice «Buon Natale, choom!».
- **Più modi di chiedere ogni cosa:** pausa, successivo, volume, notizie e riproduzione ora si capiscono anche in tedesco, italiano, giapponese e vietnamita, e con «voglio ascoltare…». Capri dà al riconoscimento le parole dei suoi comandi per sbagliare meno (solo parole fisse, niente di tuo).
- **Il meteo, detto a voce:** «che tempo fa?», «domani piove?» (Open-Meteo, senza account); dille «la mia città è…».
- **Ti capisce meglio:** ignora «per favore», «puoi…?», «ehi» e corregge i nomi scritti male dal riconoscimento (spoti fai, wasap, you tube…). I rumori che non sono voce non attivano più nulla.
- **Twitch senza servizi esterni:** Capri si collega alla chat del tuo canale in modo anonimo e in sola lettura.
- **Musica:** la barra di riproduzione può essere compatta e trascinata (la posizione si salva). Nuova opzione: YouTube Music, apre il brano già in riproduzione.
- **La musica ora è una scheda** dell'app, come Chat o Giochi, nello stile di Capri: piastre con l'angolo tagliato, pulsanti gialli, il brano in riproduzione in una cornice ciano e in verde nella lista. Creare o eliminare una playlist non apre più una finestra di sistema.
- **Come ti tratta:** in Tu › Come ti tratta scegli i tuoi pronomi (lei, lui, loro, solo il nome o non supporre) e la sua personalità: dolce, sarcastica, timida o energica. Conosce anche un po' di Cyberpunk: Edgerunners, ma ne parla solo se lo fai tu.
- **Claude (Anthropic)** è ora un'IA che puoi collegare con la tua chiave.
- **Doppio tocco per coccolarla** e **Pausa** nel menu rapido: se ne va 5, 15, 30 min o 1 h e torna da sola.
- **Guarda il mio schermo** sotto il campo di testo della chat, e l'attesa prima dello scatto arriva a 10 s. Quello che dice sul tuo schermo resta nella chat così puoi risponderle.
- **Le tue app:** scegli l'app per la musica e quella per i video al posto di quelle predefinite. «Metti una sveglia alle 7» crea il promemoria. Se passi giorni senza parlarle, è un po' gelosa quando torni (si disattiva in Tu › Come ti tratta).
- Imposta gli intervalli di controllo di schermo e stream; l’IA gratuita usa almeno 45 secondi.
- Di’ «ascolta questo video» e Capri sente ciò che suona sul telefono (YouTube, TikTok…) e ti racconta cosa dicono. Servono Android 10 o successivo, permesso del microfono, cattura dello schermo e una chiave Gemini; alcune app bloccano la registrazione del loro audio.
- Di’ «Capri, canta» e ti canta una sua canzoncina per tirarti su.
- **ElevenLabs:** in Impostazioni › La sua voce nel cloud scegli Fish Audio o ElevenLabs; incolla la tua chiave e l’ID di una voce del tuo account e parla con quella in tempo reale. La chiave resta sul telefono.
- **Proietta su un altro schermo:** collega una TV o un monitor e il suo viso riempie lo schermo, si muove quando parla e mostra ciò che dice (Impostazioni › Proietta su un altro schermo).
- **Leggere le notifiche ad alta voce:** nelle impostazioni Capri può dirti da chi è ogni notifica, o leggere anche il messaggio. Spento finché non lo attivi, con i tuoi filtri e Non disturbare.
- **Conversazione continua più solida:** usa l’ingresso «chiamata» del telefono con cancellazione di eco e rumore e finisce da sola dopo 3 minuti di silenzio.
- «Metti in vibrazione» e «suoneria normale»: Capri cambia la suoneria a voce.
- **Negozio della community:** ora con ricerca per nome o autore.
- **Modalità Natale (opzionale):** neve che cade, lucine e le sue frasi di Natale. Dopo l'aggiornamento ti chiede se la vuoi; si cambia in Impostazioni › Lei.
- **200 nuove frasi con la sua voce** (55 di Natale, che suonano solo con la modalità attiva), in spagnolo e inglese. Capri le scarica da sola quando apri l'app.
- **3 nuovi minigiochi:** Prendi i regali, Fusione e Corsa di dadi.
- **4 outfit natalizi** nel suo guardaroba: maglione con cappello, renna, Babbo Natale e schiaccianoci.
- **Cortocircuito:** di’ «Capri, cortocircuito» e lo schermo trema mentre lei salta tra quattro delle tue app (mai banche o portafogli) e ti lascia nella home.
- **Installare e capire i file:** condividi (o scegli con la 📎 della chat) un APK e Capri ti dice che app è, se è nuova o vecchia e se qualche autorizzazione sembra strana; si apre l’installer di Android perché confermi tu, lei non installa mai da sola. Con qualsiasi altro file (uno zip, un installer…) ti dice cosa sembra e se è sicuro.
- **Scegli il microfono:** in Impostazioni › Voce › Orecchie scegli se le sue orecchie usano il microfono automatico, quello del telefono o quello delle cuffie (cavo, USB o Bluetooth).
- **Controlla le mie app:** di’ «Capri, controlla le mie app» e ti dice quali chiedono più autorizzazioni delicate (e quali non vengono da uno store) per dargli un’altra occhiata. Non è un antivirus e non cancella nulla: decidi tu nelle Impostazioni di Android.
- **Foto nella chat:** un pulsante 📷 nella scheda Chat scatta una foto subito e la manda a Capri: ti dice cos’è, traduce il testo o ti aiuta con ciò che mostri.
- **Cerchia per cercare (come Google Lens):** di’ «Capri, cerchia per cercare» o tocca ◯ sotto la chat: lo schermo si congela, cerchi qualcosa col dito e Capri ti dice cos’è (o traduce il testo) oppure lo manda a Google Lens.
- **Capri seduta nella chat:** si siede sulla barra dove scrivi, nella scheda Chat.
- **Parla dal vivo con un tocco:** il pulsante 🎙 della Chat ti fa parlare con Capri come in una chiamata: ti ascolta senza il suo nome, risponde a voce con frasi brevi e puoi interromperla.
- **La sua voce dove vuoi:** in Impostazioni › Voce scegli se la voce esce in automatico, dall’altoparlante del telefono o dalle cuffie.
- **Ultra leggero da solo:** sui telefoni molto modesti, «Automatico» sceglie Ultra leggero da solo la prima volta (si cambia in Impostazioni › Prestazioni).
- **Comandi aggiornati:** l’elenco di ciò che puoi chiederle ora include i nuovi (cerchia per cercare, ascolta questo video, meteo, notizie, sveglie, casa, cortocircuito…).
- **Tour della 1.13:** dopo l’aggiornamento ti mostra dove sono le novità.
- **Ogni quanto guarda il tuo schermo, a modo tuo:** ora puoi scegliere 10 s, 20 s, 30 s, 45 s, 1, 2, 3, 5, 10, 15 o 30 min o 1 h (con l’IA gratuita, minimo 45 s).

- **🎙️ GPT Live (voce in tempo reale, con la tua chiave)**: in Impostazioni > Voce > «GPT Live» aggiungi la tua chiave OpenAI e parla a Capri ad alta voce in tempo reale, interrompendola quando vuoi (o di' «Capri, parla dal vivo»). Parte solo quando lo chiedi; la chiave è salvata cifrata sul telefono. ElevenLabs e Fish Audio ora compaiono con il loro nome in «Voce nel cloud».
- **🗣️ La tua voce su tutti i telefoni (opzionale):** in Impostazioni > Orecchie puoi attivare «Ricorda la mia voce sugli altri telefoni»: la tua impronta vocale (solo numeri, mai registrazioni) viaggia con l'account e un altro telefono ti riconosce subito. Disattivato di default. E «Capri, aiutami a giocare» ora chiede consigli su ciò che vede sul tuo schermo (consiglia, non tocca nulla al posto tuo).
- **🛠️ Errori corretti**
- Si può di nuovo toccare «Consenti» nel permesso di acquisizione dello schermo: Capri si sposta mentre appare.
- L'icona di un'app disinstallata non resta più a galleggiare sullo schermo.
- «Segnala un errore» non dice più «non è possibile ora» quando il contatore fallisce.
- L'app si chiude meno da sola: se Android rifiuta l'avvio, riprova in un altro modo e lascia il motivo nel registro.
- Capri prova a usare il microfono delle cuffie collegate e aggiorna l’ascolto quando cambiano i dispositivi di ingresso.
- La voce locale scarta campioni non validi e audio molto distorto prima della riproduzione.
- Fish verifica ogni frase prima della riproduzione e scarta audio danneggiato o molto distorto.

## 1.12.4

- **🛠️ Bug corretti**
- **Si installa su più telefoni:** corretto il messaggio «App non installata perché il pacchetto sembra non valido». Il file di Capri ora pesa circa 55 MB invece di 87, quindi si scarica più in fretta ed è più difficile che arrivi tagliato.
- **Aggiornare dall’app:** se internet cade a metà, il download riprende da dove si era fermato e Capri controlla che il file sia completo prima di aprire l’installatore. Non si scarica più due volte insieme.

## 1.12.3

- **✨ Novità**
- **Pulsante «Incolla»:** dove inserisci una chiave (la tua IA, Fish Audio) o l’ID di una voce ora c’è un pulsante «Incolla» accanto che mette ciò che hai copiato con un tocco.

## 1.12.2

- **🛠️ Bug corretti**
- **Lingua:** collegando la tua IA o recuperando la copia dal tuo account, l’app e Capri non cambiano più lingua da sole.
- **Le tue impostazioni:** la copia dal PC o da un altro telefono non cambia più dimensione, voce o modalità di questo, e ciò che salvi mentre lei si avvia non va più perso.
- **Modalità DeX:** sul monitor Capri, le sue schede e la sua chat ora hanno una dimensione normale (prima erano enormi).

## 1.12.1

- **🛠️ Bug corretti**
- **Scarica la sua voce:** le sue frasi e il suo profilo si scaricano di nuovo (prima compariva «No se pudo: size»).
- **Frasi tagliate:** le sue frasi registrate non perdono più l’inizio, e quelle che si sentivano male sono state registrate di nuovo.
- **Tutorial della sua voce:** la scheda non esce più dallo schermo né copre quello che ti mostra, e il tasto Indietro lo chiude.

## 1.12.0

- **✨ Novità**
- **La sua voce cloud (Fish Audio):** con la tua chiave Fish Audio (basta il modello gratuito) parla con la sua vera voce in spagnolo, inglese, portoghese e giapponese.
- **Vedi quale voce parla:** sotto ogni risposta te lo dice un colore: blu è il cloud, verde la sua voce sul telefono, giallo le frasi registrate e grigio la voce del tuo telefono.
- **Parla prima:** inizia a parlare mentre sta ancora scrivendo la risposta.
- **«Ehi Capri» senza bip:** sente il suo nome dentro il telefono, senza mandare nulla su internet, e può imparare ad ascoltare solo te.
- **Il tuo account:** entra con Google o con la tua email, e la chat, la sua memoria e le tue impostazioni si salvano da sole e passano all'altro telefono.
- **Il tuo profilo:** la tua foto o icona e il tuo nome, anche accanto ai tuoi messaggi.
- **Più utile:** mandale PDF, Word o audio, chiedile che canzone sta suonando, falle rispondere ai messaggi, le notizie del giorno o cercare nella chat.
- **Scegli la tua IA e il modello:** salva più chiavi e scegli il modello di ognuna. Se un'IA è piena, passa da sola a un'altra.
- **Scheda Funzioni:** modalità sonno, le tue lezioni e ciò che si prende cura di te, in un posto solo. Le impostazioni sono più ordinate.
- **Crea la tua Capri:** scarica il suo design, disegnale un vestito e mandalo da Personalizza.
- **4 nuove lingue:** vietnamita, giapponese, tedesco e italiano.
- **E altro:** due widget, tre minigiochi, scuotila e le gira la testa, un volto nuovo quando guarda il telefono, ed Emma su TikTok e X.
- **🛠️ Bug corretti**
- **Microfono:** «Ehi Capri» ora sente davvero la tua domanda dopo il suo nome, e lascia libero il microfono durante chiamate e messaggi vocali.
- **La sua voce:** non si zittisce più a metà risposta, le frasi registrate suonano di nuovo e si sente nelle tue registrazioni dello schermo.
- **Se la sua voce cloud non va,** ti dice perché e continua con un'altra voce.
- **Più leggera:** meno batteria e meno calore sui telefoni semplici o vecchi.
- **Telefoni a 32 bit:** si installa di nuovo.
- **Vestiti e schermi:** niente braccia doppie né vestiti mescolati, e gli schermi interi sono al loro posto.
