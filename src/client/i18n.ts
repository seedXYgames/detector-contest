// Testi dell'interfaccia: [italiano, inglese].
import type { Lang, Text } from '../shared/catalog';

const S = {
  loading: ['Il villaggio si sveglia…', 'The village is waking up…'],
  tagline: ['Una mappa per tutti. Ogni mese, tesori nuovi.', 'One map for everyone. New treasures every month.'],
  yourName: ['Come ti chiami?', 'What is your name?'],
  play: ['Entra nel mondo', 'Enter the world'],
  resume: ['Riprendi la ricerca', 'Back to the search'],
  look: ['Il tuo cercatore', 'Your digger'],
  skin: ['Carnagione', 'Skin'], hair: ['Capelli', 'Hair'], build: ['Corporatura', 'Build'],
  nameLength: ['Il nome deve avere da 2 a 16 caratteri.', 'The name must be 2 to 16 characters long.'],
  nameTaken: ['Questo nome è già preso.', 'This name is already taken.'],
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
  sweepHint: ['Tieni premuto e muovi il mouse per guidare la piastra', 'Hold and move the mouse to guide the coil'],
  probeHint: ['Punta la sonda su fondo, pareti o zolla', 'Point the probe at the bottom, the walls or the soil heap'],
  emptyClod: ['Nella zolla non c’è niente.', 'Nothing in the soil heap.'],
  clodFound: ['C’è qualcosa nella zolla!', 'There is something in the soil heap!'],
  torchLow: ['La batteria della torcia sta per finire.', 'The torch battery is almost flat.'],
  marked: ['Segno piantato. Lo vedi solo tu.', 'Marker placed. Only you can see it.'],
  clickToPlay: ['Clicca per riprendere il controllo', 'Click to take control again'],

  menu: ['Menu', 'Menu'], close: ['Chiudi', 'Close'], back: ['Indietro', 'Back'],
  inventory: ['Inventario', 'Inventory'], wardrobe: ['Guardaroba', 'Wardrobe'], map: ['Mappa', 'Map'], finds: ['Ritrovamenti', 'Finds'],
  club: ['Club', 'Club'], boards: ['Classifiche', 'Leaderboards'], dungeon: ['Dungeon', 'Dungeon'], chat: ['Chat', 'Chat'], settings: ['Impostazioni', 'Settings'],
  guide: ['Guida al segnale', 'Signal guide'],

  character: ['Personaggio', 'Character'], equipment: ['Equipaggiamento', 'Equipment'], bag: ['Zaino', 'Backpack'],
  myFinds: ['I miei ritrovamenti', 'My finds'], othersFinds: ['Ritrovamenti di tutti', 'Everyone’s finds'],
  level: ['Livello', 'Level'], money: ['Denaro', 'Money'], points: ['Punti', 'Points'], noClub: ['Senza Club', 'No Club'],
  rank: ['Rango competitivo', 'Competitive rank'], rankSoon: ['Arriva con il Dungeon', 'Coming with the Dungeon'],
  equip: ['Usa', 'Use'], equipped: ['In uso', 'In use'], owned: ['Tuo', 'Yours'], change: ['Cambia batteria', 'Change battery'],
  emptyBag: ['Lo zaino è vuoto. Fuori dal villaggio, invece, il terreno è pieno.', 'Your backpack is empty. The ground outside the village is not.'],
  noFinds: ['Ancora nessun ritrovamento.', 'No finds yet.'],
  inBag: ['Nello zaino', 'In the backpack'], sold: ['Venduto', 'Sold'],
  value: ['Valore', 'Value'], allPlayers: ['Tutti i giocatori', 'All players'], allRarities: ['Tutte le rarità', 'All rarities'],

  tools: ['Strumenti da ricerca', 'Search tools'], bench: ['Banco di prova', 'Test bench'], wear: ['Abiti e accessori', 'Clothes and accessories'],
  ledger: ['Inventario del mese', 'This month’s inventory'],
  buy: ['Compra', 'Buy'], sell: ['Vendi', 'Sell'], sellAll: ['Vendi tutto', 'Sell everything'], price: ['Prezzo', 'Price'],
  depth: ['Profondità', 'Depth'], stability: ['Stabilità', 'Stability'], response: ['Risposta', 'Response'], width: ['Larghezza', 'Width'], bite: ['Terra per colpo', 'Soil per dig'],
  range: ['Portata', 'Range'], focus: ['Precisione', 'Precision'],
  minutes: ['{n} minuti di luce', '{n} minutes of light'],
  soldFor: ['Venduto per {n} monete.', 'Sold for {n} coins.'],
  total: ['Totale', 'Total'], left: ['Ti restano', 'You keep'], confirm: ['Compra e indossa', 'Buy and wear'], cancel: ['Annulla la prova', 'Cancel'], wearIt: ['Indossa', 'Wear'],
  hat: ['Testa', 'Head'], top: ['Busto', 'Top'], legs: ['Gambe', 'Legs'], boots: ['Piedi', 'Feet'], patch: ['Toppa', 'Patch'], none: ['Niente', 'Nothing'], color: ['Colore', 'Colour'],
  onlyShop: ['Si compra all’emporio, nel villaggio.', 'Sold at the station shop, in the village.'],

  ledgerIntro: ['{n} pezzi sepolti per {m}. Ognuno si trova una volta sola.', '{n} pieces buried for {m}. Each can be found only once.'],
  copies: ['{n} esemplari', '{n} pieces'], onlyOne: ['Un solo esemplare', 'Only one'],

  clubIntro: ['Cerca in compagnia. Da qui, più avanti, partiranno anche le sfide tra Club.', 'Search in good company. Later on, Club challenges will start here too.'],
  createClub: ['Crea un Club', 'Create a Club'], clubNameLabel: ['Nome del Club', 'Club name'], openClub: ['Aperto a tutti', 'Open to everyone'], closedClub: ['Con approvazione', 'By approval'],
  join: ['Iscriviti', 'Join'], apply: ['Invia richiesta', 'Send request'], withdraw: ['Ritira richiesta', 'Withdraw request'], pending: ['In attesa di risposta', 'Waiting for an answer'],
  leaveClub: ['Lascia il Club', 'Leave the Club'], members: ['Membri', 'Members'], leader: ['Responsabile', 'Leader'], requests: ['Richieste', 'Requests'], accept: ['Accetta', 'Accept'], decline: ['Rifiuta', 'Decline'],
  noClubs: ['Non esiste ancora nessun Club. Il primo potrebbe essere il tuo.', 'There are no Clubs yet. Yours could be the first.'],
  atClub: ['Raggiungi l’angolo Club nella stazione per crearne uno o iscriverti.', 'Go to the Club corner in the station to create or join one.'],

  overall: ['Assoluta', 'All time'], thisMonth: ['Mese corrente', 'This month'],
  dungeonSoon: ['Il portone è chiuso. Qui si svolgeranno le guerre tra Club e le gare Ranked, nella prossima versione.', 'The door is shut. Club wars and Ranked matches will take place here in the next version.'],
  war: ['Guerra tra Club', 'Club war'], r1: ['Ranked 1 contro 1', 'Ranked 1v1'], r5: ['Ranked 5 contro 5', 'Ranked 5v5'], soon: ['Prossima versione', 'Next version'],
  write: ['Scrivi a tutti…', 'Write to everyone…'], send: ['Invia', 'Send'],

  volume: ['Volume', 'Volume'], language: ['Lingua', 'Language'], quality: ['Qualità grafica', 'Graphics quality'], low: ['Bassa', 'Low'], high: ['Alta', 'High'],
  softFlash: ['Lampi attenuati', 'Softer flashes'], sensitivity: ['Sensibilità del mouse', 'Mouse sensitivity'], controls: ['Comandi', 'Controls'], on: ['Sì', 'On'], off: ['No', 'Off'],
  keys: [
    'WASD|muoviti;Maiusc|corri;Mouse|guarda;1 2 3|detector, scavo, pinpointer;Tasto sinistro|guida la piastra o scava;Q|pianta un segno;E|raccogli, esamina, apri;R|ricopri la buca;F|torcia;B|cambia batteria;Invio|chat;Tab|menu;G|guida;M|mappa',
    'WASD|move;Shift|run;Mouse|look;1 2 3|detector, dig, pinpointer;Left button|guide the coil or dig;Q|place a marker;E|pick up, check, open;R|fill in the hole;F|torch;B|change battery;Enter|chat;Tab|menu;G|guide;M|map',
  ],
  mapNote: ['Il villaggio è al centro. Le zone rossastre sono terra mineralizzata: i segnali sono più incerti.', 'The village is in the middle. Reddish areas are mineralised soil: signals are less certain.'],

  brown: ['Terra bruna', 'Brown soil'], red: ['Terra rossa', 'Red soil'], soil: ['Terreno', 'Soil'], direction: ['Direzione della passata', 'Sweep direction'], length: ['Lunghezza della passata', 'Sweep length'],
  offset: ['Spostamento laterale', 'Sideways offset'], nailBeside: ['Chiodo accanto', 'Nail beside it'], replay: ['Riascolta', 'Play again'], mine: ['Il tuo', 'Yours'], reveal: ['Mostra gli scavi', 'Show the digs'],
  benchIntro: ['Una moneta di prova, il tuo strumento e un modello in vendita, nelle stesse condizioni. I pezzi restano sul banco.', 'A sample coin, your detector and a model on sale, in the same conditions. The samples stay on the bench.'],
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
  e_noDig: ['Qui non si può scavare.', 'You cannot dig here.'], e_noDigVillage: ['Nel villaggio non si scava.', 'No digging in the village.'], e_tooDeep: ['Più a fondo di così non si va. Prova ad allargare.', 'You cannot go any deeper. Try widening the hole.'],
  e_noHole: ['La buca non è più aperta.', 'The hole is no longer open.'], e_taken: ['L’ha già raccolto qualcun altro.', 'Someone else already picked it up.'], e_notSeen: ['Il pezzo non è ancora allo scoperto.', 'The piece is still hidden.'], e_oldMonth: ['Quella mappa è chiusa.', 'That map is closed.'],
  e_notHere: ['Avvicinati al bancone.', 'Step up to the counter.'], e_money: ['Non hai abbastanza monete.', 'You do not have enough coins.'], e_owned: ['Ce l’hai già.', 'You already have it.'], e_notYours: ['Non è tuo.', 'It is not yours.'],
  e_flat: ['La batteria è scarica. Premi B per cambiarla.', 'The battery is flat. Press B to change it.'], e_noBattery: ['Non hai batterie di scorta.', 'You have no spare batteries.'],
  e_clubName: ['Il nome del Club deve avere da 3 a 24 caratteri.', 'The Club name must be 3 to 24 characters long.'], e_hasClub: ['Fai già parte di un Club.', 'You are already in a Club.'], e_nameTaken: ['Questo nome è già preso.', 'This name is already taken.'],
  e_notLeader: ['Può farlo solo il responsabile.', 'Only the leader can do that.'], e_noRequest: ['La richiesta non c’è più.', 'The request is gone.'],
} satisfies Record<string, [string, string]>;

export type Key = keyof typeof S;
let lang: Lang = 'en';
export const getLang = (): Lang => lang;
export function setLang(l: Lang): void { lang = l; document.documentElement.lang = l; }
/** Italiano se il browser è in italiano, altrimenti inglese. */
export const detectLang = (browser: string): Lang => (/^it\b/i.test(browser) ? 'it' : 'en');

export function t(key: Key, v: Record<string, string | number> = {}): string {
  return S[key][lang === 'it' ? 0 : 1].replace(/\{(\w)\}/g, (_, k) => String(v[k] ?? ''));
}
export const name = (x: Text): string => x[lang];
export const errorText = (code: string | undefined): string => (`e_${code}` in S ? t(`e_${code}` as Key) : t('e_bad'));
export const monthName = (key: string): string => new Date(`${key}-15T12:00:00Z`).toLocaleDateString(lang, { month: 'long', year: 'numeric' });
