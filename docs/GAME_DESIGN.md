# Detector Mania: stato del progetto

Cerchi con il metal detector su una mappa condivisa da tutti. Il primo del mese il paesaggio e i tesori cambiano, il villaggio resta.
Il documento di progetto completo è di Ivan; qui c'è ciò che la versione 0.10 realizza davvero.

## Cosa c'è (0.10)

- Schermata d'ingresso con il logo (`public/logo.svg`), i giocatori collegati, i pezzi rimasti per rarità, le ultime cinque guerre tra Club e le top 10 per livello, per rank (il migliore fra 1 contro 1 e 5 contro 5, a piazzamento finito) e per Club (almeno una guerra). Si aggiorna ogni 5 secondi. Nome e logo del gioco compaiono solo lì e nel caricamento: dentro il mondo la stazione porta l'insegna «Stazione».
- Mappa del mese di 1.866 × 1.866 m: colline, boschi, laghetti, torrenti con ponti, sentieri, baite, campeggi, aree picnic. 20.005 reperti e 30.000 rottami. I cinque unici sono la Fibula delle tre rondini, lo Statere dell’eclissi, la Corona delle sette vette, la Lama del giuramento e il Cuore del lago. Elenco pubblico nella stazione, posizioni segrete.
- Segnale simulato: ID da 0 a 99, tono di ferro e tono buono, profondità, terra rossa, orientamento del pezzo, ferro vicino, meteo.
- Scavo con buche vere, zolla, pinpointer, copertura; la chiazza scura svanisce in 5-10 minuti.
- Ogni pezzo può essere raccolto una volta sola, anche se due giocatori lo prendono insieme o la connessione cade.
- Villaggio con emporio, Aggiustatutto, abiti con camerino, angolo Club, Catalogo del mese.
- L’Aggiustatutto potenzia ogni strumento fino a +9. Ogni passaggio costa 25 monete moltiplicate per il quadrato del livello di arrivo. Le probabilità da +1 a +9 sono 100%, 100%, 100%, 85%, 70%, 55%, 40%, 25% e 10%. Un fallimento costa il prezzo intero e abbassa di uno il livello di partenza. Dal +7 compaiono bagliori e scintille. Nella League si usa la dotazione standard.
- Conigli, volpi e, più raramente, cinghiali e alci fuggono verso gli alberi e i massi.
- Case, legna, tende, tavoli, tronchi e sassi sono ostacoli: la piastra ci scivola contro senza salirci, lì non si scava e i pezzi stanno ad almeno 60 cm. Nei mondi già sepolti i pezzi coperti si spostano da soli lì accanto al primo avvio.
- Una cinquantina di caddy fra villaggio, baite, campeggi, aree picnic e sentieri: E per salire e scendere, fino a 40 km/h (a piedi di corsa 17), fari automatici al buio. Uno per volta alla guida, gratis; restano dove li lasci e fanno da ostacolo. Se nessuno è nei paraggi, dopo 10 minuti tornano al parcheggio. Chi guida posa lo zaino sul sedile accanto. Non entrano nella stazione né nelle gare e non si lasciano sui ponti.
- Posteggio accanto alla stazione: due caddy in mostra, che non si guidano, e due piazzole dove arrivano quelli presi. Noleggio a 20 monete l’ora vera, fino a 12 ore, anche a gioco chiuso: avvisa a 5 minuti e a 1 minuto dalla fine, poi fa scendere chi guida e il caddy svanisce in una nuvoletta. Acquisto a 900 monete in dodici colori: il caddy è un oggetto dello zaino, si rivende a 450, si scambia e va all’asta. C (a sinistra del 4) lo fa apparire accanto a sé e lo ripone; senza caddy nello zaino, o in città, il pulsante è spento. Entrando in città in caddy si scende in una nuvoletta: quello comprato torna nello zaino, quello affittato al posteggio, quello libero al suo posto nella valle. Affittati e comprati li guida solo chi li ha presi (`server/caddies.ts`, `src/client/rental.ts`).
- A bordo in tre: guida, passeggero accanto, terzo accovacciato sul tetto; sui caddy privati si sale come passeggeri solo con il proprietario alla guida. Busto, testa e zaino nel cesto sono masse trascinate dalle variazioni di velocità (`src/client/rider.ts`); le mani seguono il volante, che gira con le ruote. Chi sta sul tetto sembra sempre sul punto di cadere e non cade mai: scivola fino all'orlo, mulina un braccio, alza una gamba e si riprende. `\equipaggio` mette due passeggeri di prova sul caddy che si guida, visti solo da chi scrive.
- La carta mostra boschi, sentieri, luoghi, caddy liberi e giocatori; i pezzi sepolti solo in modalità god.
- Giorno e notte, sole, nuvole, vento, nebbia, pioggia, neve, torcia a batterie con lo stesso fascio di The Dark Seed: segue lo sguardo, fa ombra, si vede nella nebbia; si vedono anche le torce dei giocatori vicini.
- Di corsa e in città il metal detector va nello zaino con l'asta rientrata e non suona; rallentando fuori città torna in mano. Il filo della piastra è avvolto all'asta fino alla centralina.
- Su computer il puntatore rimane libero. Trascina con il destro per ruotare e inclinare la visuale, usa la rotella per la distanza e Z per lo zoom. Con il sinistro guidi la piastra fino a un metro dal corpo oppure scavi nel punto indicato. Sul telefono restano i controlli tattili.
- Fra una scavata e l'altra passa 1 secondo (`DIG_COOLDOWN`), controllati anche dal server. Ripremere il numero dello strumento in mano lo ripone: si resta a mani vuote.
- Inventario in due metà: a sinistra il personaggio, che si gira trascinando, con l'equipaggiamento agli angoli; a destra statistiche e zaino. Il personaggio del riquadro è una figura a parte (`portrait.ts`): quello nel mondo non si muove. Gli strumenti si equipaggiano trascinandoli nel loro spazio, oppure con un clic.
- Con il pinpointer in mano, fermi e fuori dal villaggio, il personaggio si mette in ginocchio verso terra.
- Pesca col magnete (tasto 4): gli oggetti di ferro sul fondo dell'acqua si prendono solo così, anche nelle arene. Clic per lanciare, poi in prima persona si tiene premuto e si tira il mouse verso di sé; uno strappo, o tirare più in fretta di quanto il peso permette, stacca l'oggetto. Il tasto destro ritira la corda.
- Tre magneti (Girino, Polpo, Kraken) con corda, presa e forza diverse, potenziabili a +9 come gli altri attrezzi. I bot non pescano.
- La pala sta sempre di lato, infilata in un passante sul fianco sinistro e girata di taglio: l'impugnatura non tocca lo zaino. Pala, pinpointer e magnete pendono dallo zaino e dondolano con i passi, la corsa, i salti e le curve (`src/client/dangle.ts`); il magnete sta in fondo a un filo legato a un anello.
- Il metal detector riposto esce dall'alto dello zaino con l'asta accorciata. In mano si porta come una stampella: gomito nel bracciolo, avambraccio lungo l'asta, mano sul manico. Dallo zaino spuntano solo la piastra e l'ultimo tratto d'asta: sotto non esce niente.
- Le mani hanno dita con giunti (`src/client/hand.ts`) che si chiudono sul manico e si rilassano da vuote. Da fermo il personaggio respira, sposta il peso, guarda intorno e ogni tanto fa un gesto (`live` in `src/client/figure.ts`).
- Zappa e pale si portano a braccio disteso lungo il fianco, con la testa in avanti; scavando la mano scivola in fondo al manico e arriva anche l'altra. Il salto ha spinta, volo e molleggio all'atterraggio (`spring` in `src/client/figure.ts`). `\coniglio`, `\volpe`, `\cinghiale` e `\cervo` fanno comparire l'animale davanti a chi scrive.
- Sullo zaino si attaccano fino a sei adesivi (tre dietro, uno sopra, due ai fianchi), comprati da Taffetà. Ogni adesivo si paga una volta, si può mettere in più punti e cambia colore; li vedono tutti (`STICKER_SPOTS` in `src/shared/catalog.ts`, disegni in `src/client/stickers.ts`).
- Tenute: nove completi (copricapo, gilet, pantaloni, scarponi) a fasce di livello, tutti da cercatore e mai da guerriero: Apprendista cercatore 1, Minatore di Fondovalle 3, Inventore d’ottone 5, Esploratore della giungla 8, Palombaro dei relitti 12, Cercatore notturno 16, Cercatore d’oro 21, Cacciatore di cristalli 27, Custode del Graal 34. Prezzi da 125 a 28.000 monete il completo; il livello serve solo per comprare. Il colore scelto va sulle stoffe.
- I pezzi delle tenute si potenziano dal fabbro da +1 a +9 con le regole degli strumenti, solo per bellezza: riflesso verde da +5, azzurro +7, viola +8, oro +9, con scintille sempre alla stessa velocità, visibili a tutti (`src/client/armour.ts`, `coat.ts`, `aura.ts`). `\tenuta minatore 7`, `\tenuta`, `\tenute` sono comandi di prova.
- Il pinpointer sta in una fondina di cuoio, che resta al suo posto anche vuota; la corda del magnete è arrotolata sul retro dello zaino, sopra l'anello.
- Chat con le tonalità di Metin2: dintorni bianco, con la scritta che esce dalla testa di chi parla, globale verde acqua, Club giallo, gruppo turchese, privato verde. Le guerre tra Club si annunciano in globale quando la sfida è accettata e quando finiscono, con il risultato.
- Il pinpointer ha peso (`src/client/probe.ts`): la punta poggia sulla terra, scivola lungo le pareti, il corpo si raddrizza invece di attraversarle e urtando fa rumore e stacca briciole. Lo fermano anche la zolla e i resti in fondo alla buca.
- Nelle buche ci sono cose di scena che non si raccolgono e restano finché la buca è aperta: vermi e scarafaggi 80%, ossa 15%, crani e scheletri 10%, fossili 10%. Ogni sorte si tira a parte per buca, uguale per tutti i giocatori (`ODDS` in `src/client/underfoot.ts`, modelli in `src/client/remains.ts`). `\resti` in chat le mostra tutte.
- La piastra si inclina e appoggia sul bordo dello scavo. Se la buca è abbastanza larga, scende e avvicina il sensore ai reperti. Sui mucchi di terra sale e li scavalca, allontanandosi dai reperti (`heapRide` in `src/shared/holes.ts`). Il server applica lo stesso calcolo al segnale. La presa guida spalla e gomito su entrambi i lati.
- [51 reperti e 3 rottami](reperti.png) modellati in 3D. Ogni matricola determina un colore qualunque fra i 16.777.216 codici RGB, scritto sulla scheda, e uno di quattro gradi di conservazione, indicato dalle tacche; restano gli stessi anche dopo una vendita. Il bordo indica sempre la rarità. `\colori` ne mostra trenta a caso. Il valore resta legato al tipo. Le miniature WebP in `public/relics` si rigenerano con `node scripts/portraits.cjs` usando Chrome e Playwright.
- [Equipaggiamento](equipaggiamento.png) con tre detector, scintille azzurre a +7, viola a +8 e dorate a +9. In sartoria ci sono 27 nuovi capi e accessori e una tavolozza di 16 colori.
- Al primo avvio con il generatore 3, il server crea una copia in `backup` e rigenera il terreno e i reperti ancora sepolti. Chiude le buche e riporta i giocatori e i caddy alle partenze. I reperti già raccolti conservano matricola e proprietà. I vecchi bottoni, ditali, campanelli e fischietti diventano sigilli, fedi e targhe.
- Il numero di pezzi ancora da trovare è sempre visibile a tutti, per rarità nella carta e per tipo nel Catalogo del mese. Dove siano non si vede.
- League: Ranked 1 contro 1 e 5 contro 5 con piazzamento e rango da Ferro a Challenger; guerre tra Club con sfida, formazioni, conferma dei due responsabili, rango del Club e storico.
- Gradi nei Club: responsabile, vice, membro.
- 24 traguardi con premio in monete.
- Lo zaino contiene 40 reperti o strumenti di riserva. Gli acquisti entrano nello zaino e il cambio di strumento occupa lo stesso posto. Le aste riservano un posto per il rientro di un invenduto o per la consegna al miglior offerente.
- Zaino e Magazzino sono divisi in equipaggiamento, ritrovamenti e oggetti missione (le mappe del tesoro, che non si depositano). Il bordo ha il colore della rarità; gli strumenti usano la stessa scala: di serie Comune, di mezzo Raro, il migliore Eccezionale.
- Personaggi scolpiti nel codice (`people.ts`, `keeperShapes.ts`) in due aiutanti separati, con stoffe, pelle e capelli disegnati dal materiale `Coat`. Ogni giocatore sceglie sesso, corporatura, carnagione, capelli, taglio, barba, naso e occhiali alla creazione e poi, gratis, dal sarto.
- Da lontano ogni personaggio è un solo modello leggero (`doll.ts`), ancora più semplice oltre i 20 metri; lo stesso modello fa sempre l'ombra. I pezzi fini si vedono solo sui sei giocatori più vicini, entro 8 metri, e mai prima che siano pronti tutti.
- Negozi: insegna con il ritratto del bottegaio, schede per tipo di merce, conto sempre in vista. L’Aggiustatutto lavora sull’incudine: circa 1,5 secondi di forgiatura, poi l’esito con luci, fumo e suoni. Il server decide l’esito prima dell’animazione.
- Sette gestori con nome, vestiti e attrezzi propri: emporio, sartoria, Aggiustatutto, Club, League, Magazzino, Hall of Fame.
- Il Magazzino privato permette il deposito e il ritiro solo dentro l’edificio. Gli oggetti conservano ID e potenziamenti.
- Edifici, piazza, npc e animali usano modelli gratuiti (CREDITS.md). Gli arredi a terra del villaggio stanno in `FURNITURE` (`src/shared/world.ts`): disegno e ostacoli leggono la stessa lista.
- Gli npc sono quelli stilizzati di prima, alti poco più dei giocatori. Stanno tutti sul pavimento, senza pedane; i banconi sono bassi per lasciarli vedere.
- In città il detector resta nello zaino: lì non si cerca.
- Catenaccio (Dungeon) e Baluardo (Club) sono fratelli. Marmitta affitta e vende i caddy dal chiosco sotto la tettoia del posteggio: il negozio si apre solo parlando al banco, i caddy in mostra non si prendono.
- La luce delle torce si ferma sui muri di villaggio e baite in ogni qualità grafica; passa da porte e finestre (`src/client/shade.ts`, misure da tenere uguali a `village.ts`).
- Il camino della stazione è acceso dalle 17 alle 10 (ora di gioco). Uno fra Ottone, Taffetà, Baluardo e Bullone, a caso ogni volta, va a piedi ad accenderlo e a spegnerlo; è uguale per tutti i giocatori (`src/client/hearth.ts`).
- Fiasco, l'ubriacone, gira a caso per il villaggio e fino a 46 m dalla piazza, barcollando con la bottiglia; ogni tanto inciampa e cade, si ferma, beve, brinda, balla, si siede e si appisola (`src/client/antics.ts`). È solido: camminando ci si ferma contro, di corsa o in caddy lo si manda a terra, e la caduta la vedono anche i vicini; da sdraiato si scavalca saltando. Con il buio accende una torcia, il cui fascio si vede come quello dei giocatori. Il percorso dipende solo dall'ora e dalla mappa, quindi è uguale per tutti (`src/client/stroll.ts`). `\ubriacone` in chat lo fa comparire davanti a chi lo scrive, solo per lui.
- Il personaggio esulta dal non comune in su, si dispiace per i rottami, non reagisce ai comuni.
- Catalogo del mese (il vecchio inventario): ogni pezzo sepolto ha la sua casella; i pezzi unici, anche di tipo diverso, stanno insieme in una voce sola. Di quelli trovati si vede chi, quando e il punto sulla mappa; degli altri il server non rivela mai la posizione.
- Con la neve restano le orme di giocatori, npc, animali e caddy; la neve nuova le ricopre in circa cinque minuti. Sono fosse con profondità, orlo franato e senza disegno della suola. Vicino ai muri, sotto i tetti, la neve si dirada con un bordo irregolare (`ROOFS` in `src/client/matter.ts`). Le orme sono solo grafica, calcolate da ciascun giocatore. Il Guardiano fa la ronda davanti alla League.
- La statua gotica tolta dalla fontana è conservata in `reserve/gothic_statue` per usi futuri.
- Al centro della piazza, al posto della fontana, c'è il monumento «Il Ritrovamento Del Santo Graal», 1498: un cercatore del passato che alza il calice (`heroShape.ts`, stessi pezzi dei personaggi). Di fianco un pozzo, solo decorativo. Nella piazza ci sono quattro tombini (`MANHOLES`).
- Guida del caddy (`src/client/driving.ts`): la massa continua per la sua strada finché le gomme non la tengono, quindi in curva veloce si allarga, frenando si lasciano strisce e con il freno a mano (Spazio) si derapa. Discese, pioggia e neve contano. Contro un ostacolo si rimbalza; la scocca si inclina in frenata e in curva. H suona il clacson, che sentono i giocatori entro 150 m.
- Il posteggio dei caddy è contro il fianco sinistro della stazione, per chi ne esce. All'avvio il server trasloca lì i caddy che avevano il vecchio posto in piazza.
- Il personaggio si gira sempre verso dove va e cammina dritto; di lato solo guidando la piastra in prima persona. Falcata, cadenza e bacino sono calcolati insieme (`stride` in `figure.ts`), così i piedi non scivolano.
- La statua è tutta di pietra: Graal, pala e metal detector sulla schiena.
- I giocatori hanno proporzioni da eroe, vicine a quelle degli abitanti (`BUILD` e `RIG` in `people.ts`); abiti e oggetti seguono da soli.
- Salto con la barra spaziatrice (pulsante su telefono); in aria lo strumento tace.
- Caddy, batterie e vestiario non mostrano l’ID. I ranghi 1v1 e 5v5 stanno accanto al nome nell’inventario.
- Suoni del bosco secondo ora, meteo e distanza dall’acqua (`src/client/nature.ts`, ricette di The Dark Seed). Nessun fiatone.
- Bosco: circa 1.500 tronchi caduti, tronchi spezzati e ceppaie rovesciate, nati dal seme del mese con una sorte a parte (`logs` in `src/shared/world.ts`): fermano chi cammina e i caddy, non la piastra né la pala, così nessun pezzo resta irraggiungibile. Funghi di otto specie, mensole, pigne, ciclamini, rametti e rami secchi sono solo decorazione (`src/client/forestFloor.ts`).
- Da lontano il terreno ha maglie di 4 m, che si infittiscono a 1 m dove passa l'acqua: i ruscelli si vedono interi fino al lago.
- Una volta per giorno di gioco (48 minuti veri), a un'ora a caso, un UFO si ferma sopra un oggetto sepolto vicino a chi sta cercando, lo illumina per circa 7 secondi e se ne va, muto e senza avvisi. Sceglie pezzi non comuni o rari, nel 2% dei casi eccezionali, mai unici. Lo vedono tutti; `\ufo` lo chiama subito, solo per chi scrive e senza contare.
- Marker: si comprano all’emporio e si consumano piantandoli con Q (Q vicino al proprio lo toglie, senza restituirlo). Sul terreno chiunque passi vicino legge «Marker di Nome», anche gli avversari; sulla mappa e nella legenda ci sono solo i propri: dove stanno quelli degli altri lo deve ricordare il giocatore. Spariscono da soli dopo 2 ore vere (`MARKER_LIFE`), anche a gioco chiuso; il proprio mostra quanto gli resta. Non si piantano nel villaggio. In gara resta il segno libero per la squadra.
- Prove visive, solo per chi le scrive: `\neve` accende e spegne la neve, `\ora 16:55` cambia l'ora del giorno, `\ora` torna a quella vera.
- Hall of Fame in due sale (`server/hall.ts`, `src/shared/hall.ts`, `src/client/hall.ts`). «Season attuale»: 20 tavole di rame, sei teche dei pezzi unici del mese, classifica e numeri. «Season passate»: podio e statistiche della sola season precedente, più una teca per season con i pezzi unici trovati; restano in teca anche se il proprietario li vende. Bot esclusi, nessun dato inventato: quel che manca appare in allestimento. In sala c’è posto per sei teche a parete: le concluse, quella in corso e la successiva in allestimento. I pezzi non ancora trovati non si mostrano: la teca resta vuota. Magazzino e Hall of Fame sono illuminati a ogni ora (`src/client/indoor.ts`). Le season più vecchie restano nell’elenco del curatore. La Season 1 è la prima mappa del server e le mappe rifatte con `\reset` non contano come season.
- Nella Hall of Fame si espongono volontariamente i pezzi dello zaino e si visitano le collezioni degli altri.
- Diario Missioni con J o con l’icona a destra. Ottone all’emporio offre «Il primo segnale». Dopo passata, segnale, scavo, raccolta, copertura e vendita, il simbolo **!** indica che puoi ritirare 50 monete e la Stella di Ottone. Le tre missioni giornaliere e le tre settimanali restano automatiche. Le mappe del tesoro hanno una propria scheda.
- Ogni strumento ha pregio e livello richiesto in `GRADES` (`src/shared/catalog.ts`): dal livello 1 dei modelli economici al 5 di Falco, Gufo, Vanga, Calabrone, Balena e Kraken. Il Gufo resta il più profondo. Si conserva l’attrezzatura già acquistata. Ogni 5 livelli si riscuotono in inventario 20 monete per livello raggiunto. Ai livelli 5 e 10 si aggiunge un capo esclusivo. La torcia dura il 5% in più ogni 5 livelli, fino al 25%. Il titolo avanza fino al livello 20.
- Ingombri (`src/client/clash.ts`): testa, braccia, gambe, zaino e attrezzi riposti sono solidi. Se la testa va indietro scosta lo zaino e la piastra che ne spunta; pala, pinpointer e magnete si fermano contro il corpo e fra loro.
- Inventario in due visuali: Oggetti (la scheda in fondo confronta lo strumento sotto il puntatore con quello in uso) e Statistiche (carriera, ritrovamenti per rarità, sfide, valori veri dell’equipaggiamento). Niente scritte di istruzioni. Anche al camerino il personaggio sta nel riquadro a sinistra.
- La classifica mensile dei giocatori premia i primi 100 con punti positivi, esclusi i bot. A parità prevale chi ha raggiunto il punteggio prima, poi l’ID più basso. I primi tre ottengono coppa, giacca e 1.500, 1.000 o 750 monete. Il primo conserva il titolo Campione del mese. Dal 4° al 10° posto si ricevono distintivo e 350 monete, dall’11° al 100° distintivo e 100. Albo d’oro nelle Classifiche e nella Hall of Fame, con statue del podio del mese precedente.
- La classifica mensile dei Club somma i punti dei ritrovamenti attribuendoli al Club di appartenenza al momento della raccolta. Per i ritrovamenti precedenti all’aggiornamento si usa l’iscrizione corrente.
- Comunità nel menu Tab con amicizie, ispezione dell’equipaggiamento, gesti e gruppi temporanei di massimo cinque giocatori. Gli inviti scadono dopo due minuti. Invio apre la chat globale, locale entro 35 metri, del Club o del gruppo. Per scrivere in privato si seleziona un giocatore online.
- Classifiche → Economia mostra entrate e spese del mese registrate dal server, prezzi di aste e scambi singoli, tempi dalla registrazione e costo teorico del +9. I tempi includono le ore offline. Dal 15 del mese, se resta meno del 20% dei comuni e non comuni iniziali, il server aggiunge al massimo 500 pezzi di queste due rarità al giorno.
- Mappe del tesoro: a volte saltano fuori con un pezzo e portano a un reperto Raro o Eccezionale, in tre cerchi sempre più stretti. Si seguono da soli o con il Club; il tesoro lo raccoglie solo chi ha la mappa. Freccia e distanza a schermo, cerchio sulla carta, picchetti a terra all'ultima tappa.
- Aste e scambi: aste con prezzo minimo e «compra subito»; proposte di scambio con pezzi e monete a chi è collegato.
- Fino a tre personaggi per profilo SeedXY (`SLOTS` in `src/shared/protocol.ts`), scelti dopo «Entra nel mondo»; un ospite ne ha uno, salvato nel browser, che passa al profilo al primo accesso. Il primo posto porta il nome utente SeedXY, gli altri un nome libero. Un profilo sta nel mondo con un personaggio alla volta.
- Un personaggio cancellato esce da Club, aste, amicizie e classifiche e libera posto e nome. La sua riga resta nell'archivio (`gone`), perché il catalogo del mese dice ancora chi ha trovato ogni pezzo; i suoi pezzi non tornano sottoterra. In gara non si può cancellare.
- Tasto sinistro tenuto premuto: con il detector, fuori dal villaggio, la vista passa in prima persona, china sui piedi; la piastra parte quando si muove il mouse e scorre ad arco fino al punto sotto il cursore (al massimo 1 m, sempre davanti al personaggio) e il busto gira solo nelle passate larghe; con la vanga ogni clic è una scavata. La vanga passa in prima persona al primo clic e ci resta, anche camminando, finché non si preme il tasto destro o si cambia strumento. Il pinpointer in uso (in ginocchio) si vede in prima persona, con il solo strumento, dalla stessa altezza della vanga; muovendosi o con il tasto destro si torna alle spalle. In entrambi i casi il puntatore sparisce, il mouse sposta lo strumento e oltre il limite laterale si gira lo sguardo. La vanga arriva a 1,1 m. Il pinpointer resta sempre della sua misura naturale e in prima persona arriva a 1,3 m.
- La mano libera sta ferma lungo il fianco; con la torcia accesa la impugna, la punta dove si guarda e la luce parte da lì; se la telecamera gira attorno al personaggio, il fascio resta davanti a lui. Vale anche per gli altri giocatori.
- Diario delle missioni: icona che rimbalza a destra, sopra Ottone e sulla mappa (sulla mappa apre le missioni; nella minimappa, durante il tutorial, resta sul bordo dalla parte giusta).
- Miniature di reperti e attrezzi: tavole da 4096 × 4096 punti, un'immagine da 1024 per variante in `public/relics`, rifatte con `node scripts/portraits.cjs`.
- Comandi per telefono e tablet; carta con dintorni e mappa intera.
- Guida al segnale, zaino, ritrovamenti, classifiche totale e mensile (con il Club tra parentesi quadre accanto al nome) e dei Club, chat, registro, celebrazione dei pezzi rari.

## Comandi di debug

Scrivi `\help` in chat per vedere l’elenco privato dei comandi. Con `\soldi` aggiungi 1.000.000.000 di monete al tuo saldo salvato. Con `\item gufo 9` ricevi ed equipaggi uno strumento già potenziato (`\item` elenca i nomi), con `\tutti` li hai tutti a +7, poi +8, poi +9 (`\tutti 9` va diretto). Con `\mappa` ricevi una mappa del tesoro. Valgono gli stessi permessi della modalità god.

## Modalità god (per le prove)

`\reset` rifà la mappa del mese come a un cambio di stagione, restando nella stagione in corso: nuovo terreno, scorta completa, buche chiuse, mappe del tesoro e marker azzerati, classifica del mese da zero. Personaggi, zaini, monete, esperienza e Club restano, e nessun premio di fine mese viene assegnato. Prima salva una copia in `data/backup`; la mappa vecchia resta in archivio come `2026-12 r1`. La piazza e il suolo fino a 22 m dal centro sono uguali in ogni mappa (`sameVillage` in `src/shared/world.ts`).

`\hreset` azzera tutto, per tutti: livelli, monete, oggetti, attrezzi, potenziamenti, missioni, traguardi, Club, guerre, ranghi, classifiche, amicizie, Hall of Fame, taccuino, mercato, giocatori di prova e mappa. Dei personaggi restano nome, aspetto e accesso, e si riparte dal tutorial. Prima salva una copia in `data/backup` (`…-hreset-….db`): per tornare indietro si chiude il server e la si rimette al posto di `data/world.db`, togliendo `world.db-wal` e `world.db-shm`.

In chat: `\god` per entrare, `\gode` per uscire. Mostra ogni pezzo sepolto con un puntatore del colore della sua rarità, sul terreno e sulla mappa; da vicino compaiono nome e profondità. Vale anche nei terreni di gara.
Il comando non appare in chat. Funziona solo per chi gioca sullo stesso computer del server o per i nomi utente SeedXY elencati in `GOD_PLAYERS`: il codice è pubblico, senza questo limite chiunque potrebbe barare.

## Prova con 100 giocatori

In chat: `\testaserver` per avviarla (o riprenderla dopo un riavvio del server), `\testaservere` per finirla. Stesse limitazioni della modalità god.
- I giocatori, tutti con il nome «Bot …», vivono dentro il server, senza grafica né browser, e mandano gli stessi comandi di chi gioca: le regole su velocità, portata, denaro e presenza valgono anche per loro. L'unico aiuto: quando il loro metal detector suona, sanno in che punto scavare.
- Sono cento, ma si alternano: ognuno gioca da 2 a 12 ore vere al giorno, in una, due o tre volte, sempre agli stessi orari (ora del mondo). Di sera ce ne sono circa 40 collegati, all'alba poco più di 10. Chi è in gara o ha una guerra in ballo finisce prima di uscire.
- Otto caratteri (`server/people.ts`): capoclub 10, competitivo 20 (quasi sempre in Ranked), cercatore 20 (lunghe battute lontano), occasionale 20 (2-3 ore e mezza, sta in piazza e compra vestiti), pescatore 10 (magnete), cacciatore di tesori 10, mercante 5, collezionista 5. `\bot` li elenca.
- L'abilità, da 1 a 10, decide quanto battono bene il terreno, quanti rottami scartano, la precisione dello scavo, i tempi di reazione, l'ordine degli acquisti e quanto sbagliano i prezzi.
- Cercano, vendono, comprano strumenti e abiti, salgono di livello, fondano dieci Club appena arrivano, vi si iscrivono, si sfidano in Ranked e in guerre tra Club. Se una persona si mette in coda, trovano da soli gli avversari; se sfida un loro Club, accettano e si adeguano alla sua formazione.
- Espongono un pezzo per tipo, seguono le missioni vicino all'acqua, cercano i tesori delle mappe (spesso condivise con il Club), mettono all'asta e rilanciano, propongono scambi fra loro e alle persone, e rispondono a quelli ricevuti.
- Un riquadro in alto a sinistra mostra l'andamento e quanto lavora il server.
- Alla fine spariscono con tutto ciò che hanno fatto e i loro pezzi tornano sottoterra. Restano il rango e lo storico delle gare che una persona ha giocato contro di loro.

## Scelte da confermare

Punti lasciati aperti dal documento, decisi per poter provare il gioco. I numeri sono quasi tutti in `src/shared/catalog.ts`, `rank.ts` e `achievements.ts`.

| Tema | Scelta attuale |
| --- | --- |
| Da dove viene il denaro | l'emporio compra i reperti; i traguardi danno monete |
| Punti | comune 5, non comune 12, raro 40, eccezionale 100, unico 250 |
| Metal detector | Grillo (iniziale), Riccio 70, Tasso 180, Volpe 280, Lontra 340, Talpa 460, Falco 560, Gufo 650 |
| Torcia | 25 minuti per batteria, 5 monete; finita la carica si passa da soli alla batteria di scorta |
| Marker | 5 monete l’uno, tre in regalo a ogni giocatore, al massimo dieci piantati insieme |
| Visuale | terza persona sopra la spalla; tasto sinistro premuto per guidare la piastra in prima persona |
| Un giorno di gioco | 48 minuti reali |
| Cambio di mese | zaino, denaro, attrezzi e abiti restano |
| Missioni | elenchi, obiettivi e premi in `src/shared/quests.ts`; cambiano a mezzanotte e il lunedì, ora del server |
| Collezione | un pezzo esposto si può riprendere; in mostra rende monete ogni ora vera, anche da scollegati: raro 4, eccezionale 15, unico 50 (`MUSEUM_PAY`), cioè il prezzo di vendita in poco più di un giorno; comuni e non comuni si espongono ma non rendono |
| Oggetti a terra | reperti, caddy e strumenti di riserva si gettano trascinandoli fuori dallo zaino; per 5 minuti chiunque può raccoglierli, senza esperienza né punti, poi sono persi. I pezzi unici passano al museo. Non si gettano strumenti di partenza, torcia, batterie, marker e abiti; non in gara né alla guida |
| Mappe del tesoro | probabilità 5% con un comune, 12% con un non comune, 50% dal raro in su; al massimo 3 a testa; cerchi di 90, 35 e 12 m; tesoro raro 90%, eccezionale 10%. Condivisa: 60 monete e 50 XP a chi del Club è entro 60 m. Si perdono a fine mese |
| Aste | 10 minuti, 1 ora o 12 ore, al massimo 5 a testa, nessuna commissione; rilancio minimo 5%; un'offerta all'ultimo allunga l'asta a 30 secondi. Le monete offerte restano bloccate finché qualcuno non rilancia |
| Scambi | fino a 6 tipi di pezzi per parte e monete in una direzione; si propone a chi è collegato, scade dopo 24 ore |
| Durata di una gara | Ranked 8 minuti (`RANKED_MINUTES`), guerra tra Club 15 (`WAR_MINUTES`) |
| Notifiche dei ritrovamenti | dal non comune in su, con una musica che cresce con la rarità (1, 3, 6 e 12 secondi); comuni e rottami solo nel registro; in gara solo quelli di quella gara, sulla mappa solo quelli della mappa |
| Campo di gara | 80 × 80 m nell'1 contro 1, 118 × 118 m nel 5 contro 5 (`ARENA_SIZES`); nelle guerre tra Club il primo se si gioca in uno per parte, altrimenti il secondo. Pezzi buoni e rottami: 240 + 100 e 500 + 200 (`ARENA_STOCK`) |
| Condizioni di gara | sempre giorno e sereno, stessi strumenti per tutti: Tasso, Vanghetta, Pungiglione; i pezzi trovati restano nella League |
| Piazzamento | 5 partite in ciascun formato; la stima numerica resta sul server |
| Guerre tra Club | formazioni pari, da 1 a 5 per parte; si parte ovunque ci si trovi, basta essere collegati e non in un'altra gara, con la conferma dei due responsabili; vincere più volte in 7 giorni contro lo stesso Club vale sempre meno |
| Abbandono | vale come sconfitta; se una parte intera resta scollegata per 2 minuti perde |
| Riavvio del server | le gare in corso si annullano, senza vincitori |
| Coda | si esce allontanandosi più di 9 metri dal portone |
| Vice del Club | accetta le richieste e allontana i membri semplici; nomine e guerre restano al responsabile |

## Cosa manca

- Un indirizzo pubblico: il gioco va messo su un server (vedi README).
- L'accesso SeedXY va provato con un account vero e, una volta online, il dominio del gioco va autorizzato in Firebase.
- Prove su schede grafiche e telefoni veri, e con molti giocatori insieme.
