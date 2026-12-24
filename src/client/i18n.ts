// Testi dell'interfaccia: [italiano, inglese].
import type { Lang, Text } from '../shared/catalog';

const S = {
  loading: ['Il villaggio si sveglia…', 'The village is waking up…'],
  playersOnline: ['{n|giocatore|giocatori} online', '{n|player|players} online'], piecesLeft: ['Pezzi ancora da trovare', 'Pieces still to be found'],
  top10: ['Top 10', 'Top 10'], topLevel: ['Livello', 'Level'], topRank: ['Rank', 'Rank'], topClub: ['Club', 'Clubs'], noTop: ['Ancora nessuno in classifica.', 'Nobody is ranked yet.'], lv: ['Lv {n}', 'Lv {n}'],
  station: ['Stazione', 'Station'],
  yourName: ['Come ti chiami?', 'What is your name?'],
  play: ['Entra nel mondo', 'Enter the world'],
  resume: ['Riprendi', 'Resume'],
  look: ['Il tuo cercatore', 'Your digger'],
  skin: ['Carnagione', 'Skin'], hair: ['Capelli', 'Hair'], build: ['Corporatura', 'Build'],
  hello: ['Ciao, {n}! Buona ricerca.', 'Hello, {n}! Happy hunting.'],
  offline: ['Connessione persa. Riprovo…', 'Connection lost. Retrying…'],
  noServer: ['Il server del mondo non risponde. Riprovo tra poco…', 'The world server is not answering. Retrying shortly…'],
  elsewhere: ['Hai aperto il gioco in un’altra finestra.', 'You opened the game in another window.'],
  newMonth: ['È cominciato un nuovo mese: la mappa è cambiata.', 'A new month has begun: the map has changed.'],
  joined: ['{n} è ora sul server', '{n} is now on the server'],
  found: ['ha trovato', 'found'],
  nowIn: ['Ci sono {n} cercatori in zona', '{n} diggers around'],

  detector: ['Metal detector', 'Metal detector'], digger: ['Attrezzo da scavo', 'Digging tool'], pinpointer: ['Pinpointer', 'Pinpointer'],
  torch: ['Torcia', 'Torch'], battery: ['Batteria', 'Battery'], batteries: ['Batterie di scorta', 'Spare batteries'],
  id: ['ID', 'ID'], iron: ['ferro', 'iron'], silent: ['silenzio', 'silence'],
  dig: ['Scava', 'Dig'], cover: ['Ricopri', 'Fill in'], sift: ['Esamina la zolla', 'Check the soil'], take: ['Raccogli', 'Pick up'], enter: ['Apri', 'Open'],
  emptyClod: ['Nella zolla non c’è niente.', 'Nothing in the soil heap.'],
  clodFound: ['C’è qualcosa nella zolla!', 'There is something in the soil heap!'],
  batterySwapped: ['Batteria della torcia cambiata. Di scorta: {n}', 'Torch battery changed. Spares left: {n}'], zoom: ['Zoom', 'Zoom'],
  leftToFind: ['rimasti', 'left'], leftTitle: ['Pezzi ancora da trovare, rottami esclusi', 'Pieces still to be found, scrap excluded'], leftHere: ['Ancora da trovare: {n} {n|pezzo|pezzi}', 'Still to be found: {n} {n|piece|pieces}'], leftOf: ['{n} da trovare su {m}', '{n} left of {m}'],
  torchLow: ['La batteria della torcia sta per finire.', 'The torch battery is almost flat.'],
  marked: ['Marker piantato. Lo vedi solo tu.', 'Marker placed. Only you can see it.'],
  clickToPlay: ['Clicca per riprendere il controllo', 'Click to take control again'],

  menu: ['Menu', 'Menu'], close: ['Chiudi', 'Close'], back: ['Indietro', 'Back'],
  inventory: ['Inventario', 'Inventory'], map: ['Mappa', 'Map'], finds: ['Ritrovamenti', 'Finds'],
  club: ['Club', 'Club'], boards: ['Classifiche', 'Leaderboards'], dungeon: ['Dungeon', 'Dungeon'], chat: ['Chat', 'Chat'], settings: ['Impostazioni', 'Settings'],
  guide: ['Guida', 'Guide'],

  character: ['Personaggio', 'Character'], equipment: ['Equipaggiamento', 'Equipment'], bag: ['Zaino', 'Backpack'],
  myFinds: ['I miei ritrovamenti', 'My finds'], othersFinds: ['Ritrovamenti di tutti', 'Everyone’s finds'],
  level: ['Livello', 'Level'], money: ['Denaro', 'Money'], points: ['Punti', 'Points'], noClub: ['Senza Club', 'No Club'],
  equip: ['Equipaggia', 'Equip'], equipped: ['In uso', 'In use'], owned: ['Tuo', 'Yours'], change: ['Cambia batteria', 'Change battery'],
  emptyBag: ['Lo zaino è vuoto.', 'Your backpack is empty.'],
  noFinds: ['Ancora nessun ritrovamento.', 'No finds yet.'],
  inBag: ['Nello zaino', 'In the backpack'], sold: ['Venduto', 'Sold'],
  value: ['Valore', 'Value'], allPlayers: ['Tutti i giocatori', 'All players'], allRarities: ['Tutte le rarità', 'All rarities'],

  tools: ['Strumenti da ricerca', 'Search tools'], smith: ['Aggiustatutto', 'Tinkerer'], wear: ['Abiti e accessori', 'Clothes and accessories'],
  ledger: ['Catalogo del mese', 'Catalogue of the month'],
  ledgerAll: ['Tutti', 'All'], ledgerFound: ['Trovati', 'Found'], ledgerLeft: ['Da trovare', 'Still buried'], stillBuried: ['da trovare', 'still buried'], foundLine: ['Trovato da {n} · {d}', 'Found by {n} · {d}'],
  noneFound: ['Nessuno ne ha ancora trovato uno.', 'Nobody has found one yet.'], noneLeft: ['Li hanno già trovati tutti.', 'All of them have been found.'], prevPage: ['Pagina precedente', 'Previous page'], nextPage: ['Pagina successiva', 'Next page'],
  buy: ['Compra', 'Buy'], sell: ['Vendi', 'Sell'], sellAll: ['Vendi tutto', 'Sell everything'], price: ['Prezzo', 'Price'],
  depth: ['Profondità', 'Depth'], stability: ['Stabilità', 'Stability'], response: ['Risposta', 'Response'], width: ['Larghezza', 'Width'], bite: ['Terra per colpo', 'Soil per dig'],
  range: ['Portata', 'Range'], focus: ['Precisione', 'Precision'],
  minutes: ['{n} minuti di luce', '{n} minutes of light'],
  soldFor: ['Venduto per {n} monete.', 'Sold for {n} coins.'],
  total: ['Totale', 'Total'], left: ['Ti restano', 'You keep'], confirm: ['Compra e indossa', 'Buy and wear'], cancel: ['Annulla la prova', 'Cancel'], wearIt: ['Indossa', 'Wear'],
  hat: ['Testa', 'Head'], top: ['Busto', 'Top'], legs: ['Gambe', 'Legs'], boots: ['Piedi', 'Feet'], patch: ['Toppa', 'Patch'], none: ['Niente', 'Nothing'], color: ['Colore', 'Colour'],

  ledgerIntro: ['{n} pezzi sepolti per {m}, {k} ancora da trovare. Ognuno si trova una volta sola.', '{n} pieces buried for {m}, {k} still to be found. Each can be found only once.'],
  copies: ['{n} esemplari', '{n} pieces'], onlyOne: ['Un solo esemplare', 'Only one'],

  createClub: ['Crea un Club', 'Create a Club'], clubNameLabel: ['Nome del Club', 'Club name'], openClub: ['Aperto a tutti', 'Open to everyone'], closedClub: ['Con approvazione', 'By approval'],
  join: ['Iscriviti', 'Join'], apply: ['Invia richiesta', 'Send request'], withdraw: ['Ritira richiesta', 'Withdraw request'], pending: ['In attesa di risposta', 'Waiting for an answer'],
  leaveClub: ['Lascia il Club', 'Leave the Club'], members: ['Membri', 'Members'], leader: ['Responsabile', 'Leader'], requests: ['Richieste', 'Requests'], accept: ['Accetta', 'Accept'], decline: ['Rifiuta', 'Decline'],
  noClubs: ['Nessun Club.', 'No clubs yet.'],
  atClub: ['Iscrizioni e creazione al banco Club.', 'Join or create a club at the Club desk.'],

  overall: ['Assoluta', 'All time'], thisMonth: ['Mese corrente', 'This month'],
  war: ['Guerra tra Club', 'Club war'], r1: ['Ranked 1 contro 1', 'Ranked 1v1'], r5: ['Ranked 5 contro 5', 'Ranked 5v5'],
  write: ['Scrivi a tutti…', 'Write to everyone…'], send: ['Invia', 'Send'],

  volume: ['Volume', 'Volume'], language: ['Lingua', 'Language'], quality: ['Qualità grafica', 'Graphics quality'], low: ['Bassa', 'Low'], medium: ['Media', 'Medium'], high: ['Alta', 'High'],
  softFlash: ['Lampi attenuati', 'Softer flashes'], sensitivity: ['Sensibilità dello sguardo', 'Look sensitivity'], controls: ['Comandi', 'Controls'], on: ['Sì', 'On'], off: ['No', 'Off'],
  keys: [
    'WASD|muoviti;Maiusc|corri;Barra spaziatrice|salta;W S A D|sul caddy: accelera, frena, sterza;Mouse|guarda;1 2 3|detector, scavo, pinpointer;Tasto sinistro|guida la piastra o scava;Tasto destro o Z|zoom;Q|pianta o togli un marker (lo vedono tutti);E|raccogli, esamina, apri, sali o scendi dal caddy;R|ricopri la buca;F|torcia;B|cambia batteria;Invio|chat;Tab|menu;G|guida;M|mappa;J|missioni e mappe del tesoro',
    'WASD|move;Shift|run;Space bar|jump;W S A D|on a caddy: accelerate, brake, steer;Mouse|look;1 2 3|detector, dig, pinpointer;Left button|guide the coil or dig;Right button or Z|zoom;Q|place or remove a marker (everyone sees it);E|pick up, check, open, get on or off a caddy;R|fill in the hole;F|torch;B|change battery;Enter|chat;Tab|menu;G|guide;M|map;J|missions and treasure maps',
  ],

  touchKeys: [
    'Leva a sinistra|cammina, spingila a fondo per correre, sul caddy accelera e sterza;Trascina sullo schermo|guarda;Cerchio a destra|guida la piastra, oppure scava;1 2 3|tocca lo strumento da usare;Pulsanti in basso|raccogli, esamina, ricopri, apri;In alto|menu, chat, marker, torcia, batteria, zoom',
    'Left stick|walk, push it all the way to run, on a caddy accelerate and steer;Drag on the screen|look;Right circle|guide the coil, or dig;1 2 3|tap the tool to use;Buttons at the bottom|pick up, check, fill in, open;At the top|menu, chat, marker, torch, battery, zoom',
  ],
  jump: ['Salta', 'Jump'], marker: ['Pianta un marker', 'Place a marker'], padCoil: ['Guida la piastra', 'Guide the coil'], padProbe: ['Punta la sonda', 'Aim the probe'],
  markers: ['Marker', 'Markers'], markerName: ['Marker', 'Marker'], markerNote: ['Si pianta con Q per ricordarsi un posto e si consuma. Attenzione: sulla mappa lo vedono tutti, con il tuo nome.', 'Plant it with Q to remember a spot; each one is used up. Careful: everyone sees it on the map, with your name.'],
  spareN: ['Di scorta: {n}', 'Spare: {n}'], markerOf: ['Marker di {n}', '{n}’s marker'], myMarker: ['Tuoi marker', 'Your markers'], otherMarkers: ['Marker altrui', 'Others’ markers'],
  planted: ['Marker piantato: ora lo vedono tutti sulla mappa. Di scorta: {n}', 'Marker placed: everyone can now see it on the map. Spares left: {n}'], unplant: ['Togli il marker', 'Remove the marker'], unplanted: ['Marker tolto.', 'Marker removed.'],
  e_noMarker: ['Non hai marker. Si comprano all’emporio.', 'You have no markers. The general store sells them.'], e_manyMarkers: ['Hai già 10 marker piantati: togline uno.', 'You already have 10 markers out: remove one.'],
  e_markerTown: ['Nel villaggio non si piantano marker.', 'No markers in the village.'], e_markerHere: ['Qui il marker non si pianta.', 'The marker will not go in here.'],
  markedTeam: ['Marker piantato. Lo vede tutta la squadra.', 'Marker placed. Your whole team can see it.'], mateMarked: ['{n} ha piantato un marker', '{n} placed a marker'],
  rideOn: ['Sali sul caddy', 'Get on the caddy'], rideOff: ['Scendi dal caddy', 'Get off the caddy'], caddy: ['Caddy', 'Caddy'], cabin: ['Baita', 'Cabin'], camp: ['Campeggio', 'Camp'], picnic: ['Area picnic', 'Picnic area'],
  mapNear: ['Dintorni', 'Nearby'], mapAll: ['Tutta la mappa', 'Whole map'],

  account: ['Account SeedXY', 'SeedXY account'], signIn: ['Accedi con SeedXY', 'Sign in with SeedXY'], signedAs: ['Sei collegato come {n}', 'Signed in as {n}'], manageAccount: ['Gestisci account', 'Manage account'],
  guestNote: ['Il personaggio vive solo in questo browser. Accedi per ritrovarlo su ogni dispositivo.', 'Your character lives in this browser only. Sign in to find it on every device.'],
  accountOff: ['L’accesso SeedXY ora non è raggiungibile: il personaggio resta salvato per questo browser.', 'SeedXY sign-in cannot be reached right now: your character is saved for this browser.'],
  fixedName: ['Il tuo nome utente SeedXY', 'Your SeedXY username'], signInFirst: ['Il personaggio di questo browser è legato a un account SeedXY. Accedi per usarlo.', 'This browser’s character belongs to a SeedXY account. Sign in to use it.'], newGuest: ['Gioca con un personaggio nuovo', 'Play with a new character'],

  museum: ['Hall of Fame', 'Hall of Fame'], quests: ['Missioni', 'Missions'], market: ['Scambi e aste', 'Trades and auctions'],
  daysHours: ['{d} g {h} h', '{d} d {h} h'], completed: ['Completata', 'Completed'], reward: ['Premio', 'Reward'],
  inMuseum: ['Hall of Fame', 'Hall of Fame'], onSale: ['All’asta', 'At auction'], traded: ['Ceduto', 'Traded away'],

  myMuseum: ['La mia collezione', 'My collection'], otherMuseums: ['Visita le altre', 'Visit others'], museumOf: ['Collezione di {n}', '{n}’s collection'], visit: ['Visita', 'Visit'], museumRow: ['{s} serie su {m} · {p} {p|pezzo|pezzi}', '{s} of {m} series · {p} {p|piece|pieces}'],
  noMuseums: ['Nessun altro ha ancora esposto qualcosa.', 'Nobody else has put anything on show yet.'],
  series: ['Serie', 'Series'], onShow: ['In mostra', 'On show'], foundBy: ['Trovato da', 'Found by'], emptyMuseum: ['Le teche sono ancora vuote.', 'The cabinets are still empty.'], exhibit: ['Esponi', 'Put on show'], takeBack: ['Riprendi', 'Take back'], showUseful: ['Esponi ciò che serve alle serie ({n})', 'Put on show what the series need ({n})'], seriesDone: ['Serie completata', 'Series completed'],

  today: ['Oggi', 'Today'], thisWeek: ['Questa settimana', 'This week'], newIn: ['nuove fra {t}', 'new ones in {t}'], questDone: ['Missione compiuta', 'Mission complete'], coinsXp: ['+{n} monete, +{x} XP', '+{n} coins, +{x} XP'],

  g_map: ['Mappa {s}/3 · {d} m', 'Map {s}/3 · {d} m'], g_mapHere: ['Mappa 3/3 · cerca fra i picchetti', 'Map 3/3 · search between the stakes'],

  treasureMaps: ['Mappe del tesoro', 'Treasure maps'], mapZone: ['Mappa', 'Map'],
  noMaps: ['Non hai mappe. Ogni pezzo da collezione può nasconderne una: più è raro, più è facile.', 'You have no maps. Any collectible may hide one: the rarer it is, the more likely.'], yourMap: ['Tappa {n} di 3', 'Step {n} of 3'], clubMap: ['Mappa di {p} · tappa {n} di 3', '{p}’s map · step {n} of 3'], mapCircle: ['Il cerchio di ricerca, largo {r} m di raggio, comincia a {d} m da te.', 'The search circle, {r} m in radius, starts {d} m from you.'], mapInside: ['Sei nel cerchio.', 'You are inside the circle.'], mapLast: ['Il tesoro è sepolto fra i picchetti, entro {r} m dal centro.', 'The treasure is buried between the stakes, within {r} m of the centre.'],
  seeMap: ['Guarda la mappa', 'Look at the map'], shareClub: ['Condividi con il Club', 'Share with the Club'], sharedClub: ['Condivisa con il Club', 'Shared with the Club'], shareNeedsClub: ['Con un Club potresti condividerla', 'With a Club you could share it'], dropMap: ['Butta la mappa', 'Throw the map away'],
  dirs: ['nord;nord-est;est;sud-est;sud;sud-ovest;ovest;nord-ovest', 'north;north-east;east;south-east;south;south-west;west;north-west'], clueWay: ['Dal villaggio verso {d}, circa {n} m.', 'From the village towards the {d}, about {n} m.'], clueSite: ['Nei dintorni: {n}.', 'Nearby: {n}.'], clueWater: ['Si sente l’acqua.', 'You can hear water.'], clueWood: ['Tra gli alberi fitti.', 'Among thick trees.'], clueRed: ['La terra è rossa.', 'The soil is red.'],
  m_new: ['Con quel pezzo c’era una mappa del tesoro', 'A treasure map came up with that piece'], m_step: ['Ci sei: il cerchio si stringe', 'You are close: the circle shrinks'], m_last: ['È qui: cerca fra i picchetti', 'It is here: search between the stakes'], m_done: ['Tesoro trovato!', 'Treasure found!'], m_helped: ['{n} ha trovato il tesoro della mappa', '{n} found the map’s treasure'], m_shared: ['{n} condivide una mappa con il Club', '{n} shares a map with the Club'], m_lost: ['La mappa è andata persa', 'The map is lost'],

  auctions: ['Aste', 'Auctions'], auctionSell: ['Metti all’asta', 'Sell at auction'], trade: ['Scambia', 'Trade'], offers: ['Proposte', 'Offers'],
  auctionIntro: ['L’offerta migliore si blocca subito; se qualcuno la supera, le monete tornano indietro.', 'The best bid is held right away; if someone beats it, the coins come back.'], noAuctions: ['Nessuna asta aperta.', 'No open auctions.'], yourLot: ['Tuo', 'Yours'], startsAt: ['Si parte da ', 'Starting at '], youLead: ['La tua offerta: ', 'Your bid: '], bid: ['Offri', 'Bid'], bidFrom: ['Offerta, da {n}', 'Bid, from {n}'], buyNow: ['Compra subito a {n}', 'Buy now for {n}'], withdrawLot: ['Ritira', 'Withdraw'],
  auctionHistory: ['Le tue ultime aste', 'Your latest auctions'], h_sold: ['Venduto', 'Sold'], h_won: ['Vinto', 'Won'], h_unsold: ['Invenduto', 'Unsold'],
  sellIntro: ['Scegli un pezzo dello zaino. Puoi tenere aperte 5 aste insieme: adesso sono {n}.', 'Choose a piece from your backpack. You can have 5 auctions open at once: now {n}.'], minPrice: ['Prezzo minimo', 'Minimum price'], buyoutPrice: ['Compra subito', 'Buy now'], optional: ['Facoltativo', 'Optional'], duration: ['Durata', 'Duration'], min10: ['10 minuti', '10 minutes'], hour1: ['1 ora', '1 hour'], hour12: ['12 ore', '12 hours'], shopValue: ['L’emporio lo paga', 'The shop pays'], startAuction: ['Apri l’asta', 'Start the auction'], auctionOpen: ['Asta aperta.', 'Auction started.'],
  tradeWith: ['Con chi?', 'With whom?'], nobodyHere: ['Non c’è nessun altro collegato.', 'Nobody else is online.'], youGive: ['Dai', 'You give'], youGet: ['Ricevi', 'You get'], ofN: ['di {n}', 'of {n}'], less: ['Uno in meno', 'One less'], more: ['Uno in più', 'One more'], emptyBagShort: ['Zaino vuoto', 'Empty backpack'], coinsAdd: ['Monete che aggiungi', 'Coins you add'], coinsAsk: ['Monete che chiedi', 'Coins you ask for'], sendOffer: ['Invia la proposta', 'Send the offer'], offerSent: ['Proposta inviata.', 'Offer sent.'],
  noOffers: ['Nessuna proposta in attesa.', 'No offers waiting.'], offerFrom: ['{n} ti propone', '{n} offers you'], offerTo: ['Hai proposto a {n}', 'You offered {n}'], withdrawOffer: ['Ritira', 'Withdraw'], tradeDone: ['Scambio fatto.', 'Trade done.'],
  k_outbid: ['{n} ha superato la tua offerta: {p}, {c} monete', '{n} beat your bid: {p}, {c} coins'], k_won: ['Asta vinta: {p} per {c} monete', 'Auction won: {p} for {c} coins'], k_sold: ['{n} si aggiudica {p}: +{c} monete', '{n} wins {p}: +{c} coins'], k_unsold: ['Nessuna offerta per {p}: è di nuovo nello zaino', 'No bids for {p}: it is back in your backpack'], k_offer: ['{n} ti propone uno scambio', '{n} offers you a trade'], k_accepted: ['{n} ha accettato lo scambio', '{n} accepted the trade'], k_refused: ['{n} ha rifiutato lo scambio', '{n} declined the trade'],

  achievement: ['Traguardo', 'Achievement'], achievements: ['Traguardi', 'Achievements'], plusCoins: ['+{n} monete', '+{n} coins'], goalsDone: ['{n} traguardi su {m}', '{n} of {m} achievements'],
  testBar: ['Prova: {p}/{o} giocatori, {m} min\nLivello medio {l}, massimo {x}\nRitrovamenti {f}, Club {c}\nMissioni {q}, serie {e}, tesori {t}\nAste concluse {a}, scambi {h}\nGare in corso: Ranked {r}, Club {w}\nServer: {s} ms a giro, ritardo {k} ms', 'Test: {p}/{o} players, {m} min\nAverage level {l}, top {x}\nFinds {f}, Clubs {c}\nMissions {q}, series {e}, treasures {t}\nAuctions closed {a}, trades {h}\nMatches running: Ranked {r}, Clubs {w}\nServer: {s} ms per step, {k} ms late'],
  testOn: ['Prova avviata: i giocatori stanno entrando. \\testaservere per finire e ripulire.', 'Test started: players are joining. \\testaservere to end it and clean up.'], testOff: ['Prova finita: {n} giocatori tolti, i loro pezzi sono di nuovo sottoterra.', 'Test over: {n} players removed, their finds are buried again.'], testNone: ['Nessuna prova in corso.', 'No test is running.'],
  godOn: ['Modalità god: {n} pezzi in vista. \\gode per uscire.', 'God mode: {n} pieces in view. \\gode to leave.'], godOff: ['Modalità god spenta.', 'God mode off.'],

  t_iron: ['Ferro', 'Iron'], t_bronze: ['Bronzo', 'Bronze'], t_silver: ['Argento', 'Silver'], t_gold: ['Oro', 'Gold'], t_platinum: ['Platino', 'Platinum'], t_emerald: ['Smeraldo', 'Emerald'], t_diamond: ['Diamante', 'Diamond'],
  t_master: ['Master', 'Master'], t_grandmaster: ['Grandmaster', 'Grandmaster'], t_challenger: ['Challenger', 'Challenger'], placement: ['In piazzamento', 'In placement'],
  m1: ['1v1', '1v1'], m5: ['5v5', '5v5'], tally: ['{w} {w|vinta|vinte} · {l} {l|persa|perse} · {d} pari', '{w} won · {l} lost · {d} drawn'], showRank: ['Mostra sopra il nome', 'Show above my name'], shownRank: ['Sopra il nome', 'Above my name'],
  vice: ['Vice', 'Deputy'], member: ['Membro', 'Member'], makeVice: ['Nomina vice', 'Make deputy'], unvice: ['Togli vice', 'Remove as deputy'], makeLeader: ['Passa la guida', 'Hand over'], remove: ['Allontana', 'Remove'],
  online: ['Collegato', 'Online'], offlineNow: ['Non collegato', 'Offline'], warsN: ['{n} {n|guerra|guerre}', '{n} {n|war|wars}'],
  declareWar: ['Dichiara guerra', 'Declare war'], warDeclared: ['Sfida inviata a {n}.', 'Challenge sent to {n}.'], warPending: ['Sfida aperta', 'Open challenge'], warsTab: ['Guerre tra Club', 'Club wars'], lastWars: ['Ultime guerre', 'Latest wars'], noWars: ['Nessuna guerra conclusa.', 'No finished wars.'],

  dungeonIntro: ['Ranked · {n} min    /    Guerre tra Club · {w} min', 'Ranked · {n} min    /    Club wars · {w} min'],
  goDungeon: ['Ranked disponibili al Dungeon.', 'Ranked matches available at the Dungeon.'],
  r1Note: ['Un avversario del tuo livello.', 'One opponent of your level.'], r5Note: ['Due squadre equilibrate, formate dal gioco.', 'Two balanced teams, put together by the game.'], warNote: ['Formazioni pari, da 1 a {n} membri per Club.', 'Even line-ups, 1 to {n} members per Club.'],
  warNoClub: ['Serve un Club.', 'You need a Club.'], chooseRival: ['Scegli l’avversario', 'Choose a rival'], waitingN: ['In attesa: {n} su {m}', 'Waiting: {n} of {m}'], findMatch: ['Cerca partita', 'Find a match'], leaveQueue: ['Esci dalla coda', 'Leave the queue'], inQueue: ['In coda da {t}', 'Queuing for {t}'],
  yourWars: ['Le guerre del tuo Club', 'Your Club’s wars'], warAsked: ['{n} vi sfida.', '{n} challenges you.'], warWaiting: ['{n} deve ancora rispondere.', '{n} has not answered yet.'], confirmed: ['Confermato', 'Confirmed'], canPlay: ['disponibile', 'available'], cannotPlay: ['non collegato o in un’altra gara', 'offline or in another match'],
  noLine: ['Formazione da scegliere', 'No line-up yet'], pickLine: ['Chi gioca (al massimo {n})', 'Who plays ({n} at most)'], needEven: ['Le due formazioni devono avere lo stesso numero di giocatori.', 'Both line-ups need the same number of players.'], needHere: ['Chi è in formazione deve essere collegato e libero da altre gare.', 'Everyone in the line-ups must be online and not in another match.'],
  needThem: ['Manca la conferma dell’altro Club.', 'Waiting for the other Club to confirm.'], needLeader: ['Manca la conferma dei responsabili.', 'Waiting for the leaders to confirm.'], allSet: ['Tutto pronto: conferma per iniziare. Chi gioca viene portato in gara da dove si trova.', 'All set: confirm to start. Players are brought to the match from wherever they are.'], startWar: ['Conferma e inizia', 'Confirm and start'], withdrawWar: ['Ritira la sfida', 'Call off the challenge'],
  history: ['Le tue ultime gare', 'Your latest matches'], noMatches: ['Ancora nessuna gara.', 'No matches yet.'], res_won: ['Vinta', 'Won'], res_lost: ['Persa', 'Lost'], res_draw: ['Pari', 'Draw'],
  n_warSent: ['{n} dichiara guerra al tuo Club! Rispondi dal Dungeon.', '{n} declares war on your Club! Answer from the Dungeon.'], n_warRefused: ['{n} ha rifiutato la sfida.', '{n} declined the challenge.'], n_warAccepted: ['{n} ha accettato la sfida: scegli la formazione.', '{n} accepted the challenge: choose your line-up.'], n_warOff: ['{n} ha ritirato la sfida.', '{n} called off the challenge.'], n_queueLeft: ['Ti sei allontanato dal Dungeon: sei fuori dalla coda.', 'You walked away from the Dungeon: you left the queue.'],

  yourTeam: ['La tua squadra', 'Your team'], otherTeam: ['Avversari', 'Opponents'], findsN: ['{n} {n|pezzo|pezzi}', '{n} {n|piece|pieces}'], matchRules: ['{n} {n|minuto|minuti}, stessi strumenti per tutti. Vince chi fa più punti; a pari punti, chi ha più pezzi. I ritrovamenti restano nel Dungeon.', '{n} {n|minute|minutes}, same tools for everyone. Most points wins; if tied, most pieces. Finds stay in the Dungeon.'],
  waitingAll: ['Si aspetta che tutti siano pronti…', 'Waiting for everyone to be ready…'], go: ['Via!', 'Go!'], youWon: ['Vittoria!', 'Victory!'], youLost: ['Sconfitta', 'Defeat'], draw: ['Pareggio', 'Draw'],
  promoted: ['Sei salito!', 'You moved up!'], demoted: ['Sei sceso', 'You moved down'], clubPoints: ['Punti del Club: {n}', 'Club rating: {n}'], bestPiece: ['Pezzo migliore', 'Best piece'], matchKeep: ['I pezzi della gara restano qui: contano solo per il risultato.', 'Match pieces stay here: they only count towards the result.'],
  theyLeft: ['Gli avversari hanno abbandonato la gara.', 'Your opponents left the match.'], weLeft: ['La gara è stata abbandonata.', 'The match was abandoned.'], sure: ['Tocca di nuovo per confermare', 'Tap again to confirm'],
  matchVoid: ['Gara annullata', 'Match cancelled'], matchVoidWhy: ['Non tutti sono riusciti a entrare: nessuna vittoria, nessuna sconfitta.', 'Not everyone made it in: no win, no loss.'], backToTown: ['Torna al villaggio', 'Back to the village'], quitMatch: ['Abbandona la gara', 'Leave the match'], quitSure: ['Vale come sconfitta: conferma', 'Counts as a loss: confirm'],

  brown: ['Terra bruna', 'Brown soil'], red: ['Terra rossa', 'Red soil'], soil: ['Terreno', 'Soil'], direction: ['Direzione della passata', 'Sweep direction'], fromAbove: ['Dall’alto', 'Top view'], length: ['Lunghezza della passata', 'Sweep length'],
  offset: ['Spostamento laterale', 'Sideways offset'], nailBeside: ['Chiodo accanto', 'Nail beside it'], replay: ['Riascolta', 'Play again'], mine: ['Il tuo', 'Yours'], reveal: ['Mostra gli scavi', 'Show the digs'],
  sex: ['Sesso', 'Sex'], male: ['Maschio', 'Male'], female: ['Femmina', 'Female'],
  restartServer: ['Riavvia il server aggiornato e ricarica la pagina.', 'Restart the updated server and reload the page.'],
  upgradeChance: ['{n}% di successo', '{n}% success'],
  upgradeRisk: ['Se fallisce scende a +{n} e perdi le monete spese.', 'Failure drops it to +{n} and still costs the full price.'],
  upgradeOk: ['Potenziamento riuscito · {p} +{n}', 'Upgrade successful · {p} +{n}'],
  upgradeFail: ['Potenziamento fallito · {p} scende a +{n}', 'Upgrade failed · {p} drops to +{n}'],
  forgeHint: ['Ogni livello migliora lo strumento. Dal +7 brilla. I potenziamenti non valgono nel Dungeon.', 'Each level improves the tool. It glows from +7. Upgrades are disabled in the Dungeon.'],
  guideIntro: ['Il numero da solo non basta: ascolta come cambia il tono durante tutta la passata.', 'The number alone is not enough: listen to how the tone changes along the whole sweep.'],
  g1: ['Sotto il ferro', 'Under the iron'], g1a: ['Moneta vicina', 'Shallow coin'], g1b: ['Stessa moneta, più a fondo', 'Same coin, deeper'],
  g1q: ['Riascolta la passata. In quale punto senti cambiare il tono? Torna lì con la piastra.', 'Play the sweep again. Where does the tone change? Bring the coil back there.'],
  g2: ['Un filo di segnale', 'A thread of signal'], g2a: ['Passata laterale', 'Sweep to the side'], g2b: ['Passata centrata', 'Centred sweep'],
  g2q: ['Accorcia le passate e cerca il punto in cui quel suono si ripete. Ora scegli dove scavare.', 'Shorten your sweeps and find where that sound repeats. Now choose where to dig.'],
  g3: ['La forma cambia l’ID', 'Shape changes the ID'], g3a: ['Moneta di rame', 'Copper coin'], g3b: ['Anello di rame', 'Copper ring'],
  g3q: ['Confronta i due ID. Che cosa cambia se mantieni uguali profondità e movimento della piastra?', 'Compare the two IDs. What changes if depth and coil movement stay the same?'],
  g4: ['Lo stesso ID, due scavi diversi', 'Same ID, two different digs'], g4a: ['Primo segnale', 'First signal'], g4b: ['Secondo segnale', 'Second signal'],
  g4q: ['Tutti e due arrivano a un ID promettente. Cambia direzione, accorcia la passata, poi scegli dove scaveresti.', 'Both reach a promising ID. Change direction, shorten the sweep, then choose where you would dig.'],
  g4r: ['A sinistra c’era solo un frammento di ferro sfiorato di bordo. A destra una moneta accanto a un chiodo: togliendolo, il suo tono resta pulito, ma cambia con il terreno.', 'On the left there was only an iron scrap, brushed at its edge. On the right, a coin beside a nail: once the nail is gone its tone is clean, but it changes with the soil.'],
  noNail: ['Togli il chiodo', 'Remove the nail'],

  w_sun: ['Sereno', 'Clear'], w_cloudy: ['Coperto', 'Cloudy'], w_wind: ['Vento', 'Windy'], w_fog: ['Foschia', 'Misty'], w_rain: ['Pioggia', 'Rain'], w_snow: ['Neve', 'Snow'],
  r_junk: ['Rottame', 'Junk'], r_common: ['Comune', 'Common'], r_uncommon: ['Non comune', 'Uncommon'], r_rare: ['Raro', 'Rare'], r_exceptional: ['Eccezionale', 'Exceptional'], r_unique: ['Unico', 'Unique'],
  c_common: ['Nuovo ritrovamento', 'New find'], c_rare: ['Reperto raro ritrovato', 'Rare piece found'], c_exceptional: ['Reperto eccezionale ritrovato', 'Exceptional piece found'], c_unique: ['Pezzo unico ritrovato', 'Unique piece found'],

  e_bad: ['Richiesta non valida.', 'Invalid request.'], e_far: ['È troppo lontano.', 'Too far away.'], e_slow: ['Un attimo…', 'One moment…'],
  e_caddyTaken: ['Qualcuno è già alla guida.', 'Someone is already driving it.'], e_riding: ['Prima scendi dal caddy.', 'Get off the caddy first.'], e_parkBridge: ['Non puoi lasciare il caddy sul ponte.', 'You cannot leave the caddy on the bridge.'],
  e_noDig: ['Qui non si può scavare.', 'You cannot dig here.'], e_noDigVillage: ['Nel villaggio non si scava.', 'No digging in the village.'], e_tooDeep: ['Più a fondo di così non si va. Prova ad allargare.', 'You cannot go any deeper. Try widening the hole.'],
  e_noHole: ['La buca non è più aperta.', 'The hole is no longer open.'], e_taken: ['L’ha già raccolto qualcun altro.', 'Someone else already picked it up.'], e_notSeen: ['Il pezzo non è ancora allo scoperto.', 'The piece is still hidden.'], e_oldMonth: ['Quella mappa è chiusa.', 'That map is closed.'],
  worn: ['Indossato', 'Equipped'], questItems: ['Oggetti missione', 'Mission items'], questStay: ['Le mappe del tesoro restano sempre con te.', 'Treasure maps always stay with you.'],
  warehouse: ['Magazzino', 'Warehouse'], deposit: ['Deposita', 'Store'], retrieve: ['Preleva', 'Retrieve'],
  reservedSlots: ['Posti riservati alle aste · {n}', 'Reserved for auctions · {n}'],
  bagFull: ['Zaino pieno', 'Backpack full'], emptyWarehouse: ['Il magazzino è vuoto.', 'The warehouse is empty.'],
  publicDisplay: ['I reperti esposti sono visibili a tutti.', 'Everyone can see the finds on display.'],
  e_stored: ['Prima ritira lo strumento dal magazzino.', 'Retrieve this tool from storage first.'],
  e_bagFull: ['Zaino pieno. Libera un posto per proseguire.', 'Backpack full. Free a slot to continue.'],
  e_notHere: ['Avvicinati al bancone.', 'Step up to the counter.'], e_money: ['Non hai abbastanza monete.', 'You do not have enough coins.'], e_owned: ['Ce l’hai già.', 'You already have it.'], e_notYours: ['Non è tuo.', 'It is not yours.'],
  e_charged: ['La batteria ha ancora carica.', 'The battery still has charge.'],
  e_flat: ['La batteria è scarica. Premi B per cambiarla.', 'The battery is flat. Press B to change it.'], e_noBattery: ['Non hai batterie di scorta.', 'You have no spare batteries.'],
  e_clubName: ['Il nome del Club deve avere da 3 a 24 caratteri.', 'The Club name must be 3 to 24 characters long.'], e_hasClub: ['Fai già parte di un Club.', 'You are already in a Club.'], e_nameTaken: ['Questo nome è già preso.', 'This name is already taken.'],
  e_nameLength: ['Il nome deve avere da 2 a 16 caratteri.', 'The name must be 2 to 16 characters long.'], e_command: ['Comando sconosciuto.', 'Unknown command.'], e_daylight: ['In gara è giorno: la torcia non serve.', 'Matches are played by day: no torch needed.'],
  e_notDungeon: ['Avvicinati al portone del Dungeon.', 'Step up to the Dungeon door.'], e_notStarted: ['La gara non è ancora cominciata.', 'The match has not started yet.'], e_timeUp: ['Tempo scaduto.', 'Time is up.'],
  e_noWar: ['Questa sfida non è più aperta.', 'This challenge is no longer open.'], e_warOpen: ['C’è già una sfida aperta con questo Club.', 'There is already an open challenge with this Club.'], e_warUneven: ['Le formazioni devono essere pari.', 'Line-ups must be even.'], e_warMissing: ['Qualcuno in formazione non è collegato o è in un’altra gara.', 'Someone in the line-ups is offline or in another match.'],
  e_inMatch: ['In gara non si può: riprova al ritorno.', 'Not during a match: try again when you are back.'], e_noClub: ['Non fai parte di un Club.', 'You are not in a Club.'],
  e_otherMap: ['È il tesoro di una mappa che non hai.', 'This treasure belongs to a map you do not have.'], e_noMap: ['Questa mappa non c’è più.', 'This map is gone.'],
  e_price: ['Il prezzo non va bene. Serve un numero intero, e «compra subito» non può stare sotto il minimo.', 'That price will not do. Use a whole number, and “buy now” cannot be below the minimum.'], e_tooMany: ['Ne hai già 5 aperte.', 'You already have 5 open.'],
  e_noAuction: ['Quest’asta è finita.', 'This auction is over.'], e_ownAuction: ['L’asta è tua.', 'This is your own auction.'], e_lowBid: ['Qualcuno ha già offerto di più.', 'Someone has already bid more.'], e_hasBid: ['C’è già un’offerta: l’asta va avanti.', 'There is already a bid: the auction goes on.'],
  e_away: ['Non è più collegato.', 'They are no longer online.'], e_emptyTrade: ['Serve qualcosa da entrambe le parti, almeno un pezzo, e monete in una sola direzione.', 'Both sides need something, at least one piece, and coins in one direction only.'], e_tradeGone: ['Uno dei due non ha più ciò che serve allo scambio.', 'One of the two no longer has what the trade needs.'], e_noOffer: ['Questa proposta non è più aperta.', 'This offer is no longer open.'],
  e_notLeader: ['Può farlo solo il responsabile.', 'Only the leader can do that.'], e_noRequest: ['La richiesta non c’è più.', 'The request is gone.'],
} satisfies Record<string, [string, string]>;

export type Key = keyof typeof S;
let lang: Lang = 'it';
export const getLang = (): Lang => lang;
export function setLang(l: Lang): void { lang = l; document.documentElement.lang = l; }
/** Italiano se il browser è in italiano, altrimenti inglese. */

export function t(key: Key, v: Record<string, string | number> = {}): string {
  // {n|pezzo|pezzi} sceglie fra singolare e plurale
  return S[key][lang === 'it' ? 0 : 1].replace(/\{(\w)\|([^|]*)\|([^}]*)\}/g, (_, k, one, many) => (Number(v[k]) === 1 ? one : many)).replace(/\{(\w)\}/g, (_, k) => String(v[k] ?? ''));
}
export const name = (x: Text): string => x[lang];
export const errorText = (code: string | undefined): string => (`e_${code}` in S ? t(`e_${code}` as Key) : t('e_bad'));
export const num = (n: number): string => n.toLocaleString(lang, { useGrouping: true });
export const monthName = (key: string): string => new Date(`${key}-15T12:00:00Z`).toLocaleDateString(lang, { month: 'long', year: 'numeric' });
