// Messaggi tra browser e server (JSON su WebSocket).
import type { Measure } from './achievements';
import type { Body, Outfit, Rarity, ToolSlot } from './catalog';
import type { Scoop } from './holes';
import type { Mode, Rank, Ranked } from './rank';
import type { Weather } from './signal';
import type { ArenaSize } from './world';

/** 'none' = mani vuote */
export type Tool = 'detector' | 'digger' | 'pinpointer' | 'magnet' | 'none';

// ---------------------------------------------------------------- dal browser

export type ClientMessage =
  | { t: 'hello'; token: string; /** posto del personaggio nel profilo, 0 se manca */ slot?: number; name?: string; body?: Body; /** accesso con l'account SeedXY: gettone firmato e nome utente scelto */ account?: { token: string; username: string | null } }
  /** quali personaggi ha questo profilo */
  | { t: 'slots'; token: string; account?: { token: string; username: string | null } }
  /** cancella un personaggio; `name` conferma quale */
  | { t: 'erase'; token: string; slot: number; name: string; account?: { token: string; username: string | null } }
  /** prima di entrare: com'è il mondo adesso */
  | { t: 'lobby' }
  /** la mappa ricevuta è stata caricata */
  | { t: 'ready'; area: string }
  /** clacson del caddy */
  | { t: 'honk' }
  /** ha travolto l'ubriacone, in questa direzione */
  | { t: 'shove'; x: number; z: number }
  | { t: 'move'; x: number; z: number; yaw: number; tool: Tool; /** a mezz'aria */ up?: boolean }
  /** tratto percorso dalla piastra dall'ultimo invio: punti [x, z, direzione] equispaziati nel tempo */
  | { t: 'coil'; manual?:boolean; p: [number, number, number][] }
  /** punta del pinpointer: quota rispetto alla superficie originaria (negativa = dentro la buca) */
  | { t: 'probe'; x: number; y: number; z: number }
  /** dove si trova il magnete lanciato; `off` = il pezzo si è staccato o la corda è stata ritirata */
  | { t: 'line'; x: number; z: number; off?: 'slip' | 'in' }
  /** richiesta con risposta; `id` univoco: ripeterla restituisce lo stesso esito */
  | { t: 'req'; id: string; op: string; args: Record<string, unknown> };

// ---------------------------------------------------------------- dal server

export type Passenger = 1 | 2;
export interface PlayerView {
  title?: number;
  id: number; name: string; level: number; club: string | null; x: number; z: number; yaw: number; tool: Tool;
  coil: [number, number] | null; torch: boolean; outfit: Outfit; body: Body; detector: string; digger: string; pinpointer: string; magnet: string; /** magnete in acqua */ line?: [number, number]; boosts?: Partial<Record<Tool, number>>;
  badge: Badge | null; /** caddy su cui è salito */ ride?: number; /** assente = guida; 1 = accanto a chi guida; 2 = sul tetto */ seat?: Passenger; /** a mezz'aria per un salto */ up?: boolean; /** rango del Club, solo durante una guerra */ clubRank?: Rank; side?: 0 | 1;
}
/** Rango sopra il nome; `rank` nullo = in piazzamento. */
export interface Badge { mode: Ranked; rank: Rank | null }
export interface SeenItem { mark?:import('./lore').Mark; id: string; type?:string; serial?:string; x: number; z: number; /** m sotto la superficie; null = nella zolla */ depth: number | null }
export interface HoleView {
  id: number; x: number; z: number; scoops: Scoop[]; clod: { x: number; z: number }; open: boolean;
  /** solo per le buche ricoperte: ms residui della chiazza e durata totale */
  fade?: { left: number; total: number };
  seen: SeenItem[];
}
/** `by` = giocatore alla guida; null = parcheggiato */
export interface CaddyView {
  serial: string; id: number; x: number; z: number; yaw: number; by: number | null;
  /** passeggeri: accanto a chi guida e sul tetto */ seats?: [number | null, number | null];
  /** in mostra al posteggio: non si guida */ shop?: boolean;
  /** affittato o comprato: lo guida solo `owner` */ owner?: number; name?: string; color?: number; /** oggetto dello zaino da cui viene */ item?: string; /** ora del server in cui finisce il noleggio */ until?: number;
}
export interface Standing { rank: Rank | null; /** partite di piazzamento già giocate */ games: number; wins: number; losses: number; draws: number }
export interface Profile {
  career: import('./career').Career;
  id: number; name: string; /** personaggio legato all'account SeedXY */ account: boolean; ranks: Record<Ranked, Standing>; shown: Ranked; money: number; xp: number; points: number; club: { id: number; name: string; leader: boolean; vice: boolean } | null;
  storedTools: string[]; bagUsed: number; reserved: number;
  serials: Record<string, string>; batteryIds: string[];
  equipped: Record<ToolSlot, string>; upgrades: Record<string, number>; tools: string[]; batteries: number; /** marker di scorta */ markers: number; /** caddy nello zaino */ caddies: number; charge: number; torch: boolean;
  wear: string[]; outfit: Outfit; body: Body;
}
/** Marker piantato nella mappa del mese: lo vedono tutti, con il nome di chi l'ha messo. */
export interface MarkerView { id: number; player: number; name: string; x: number; z: number; /** ora del server in cui sparisce */ until: number }
export interface BagItem { serial: string; id: string; type: string; month: string; at: number }
/** Oggetto gettato a terra: reperto, caddy o, con `level`, uno strumento e il suo potenziamento. */
export interface LitterView { id: number; type: string; serial: string; level?: number; x: number; z: number; /** ora del server in cui sparisce */ until: number; mark?: import('./lore').Mark }
export type ItemPlace = 'warehouse' | 'bag' | 'museum' | 'sale' | 'sold' | 'traded' | 'ground' | 'lost' | 'hall';
export interface FindEntry { serial: string; id: string; type: string; month: string; at: number; player: string; sold?: boolean; /** dove si trova adesso il pezzo */ place: ItemPlace }

// ---------------------------------------------------------------- collezione, missioni, mappe, scambi

export interface MuseumView { id: number; name: string; club: string | null; mine: boolean; items: { id: string; type: string; month: string; serial: string; /** chi l'ha dissotterrato */ by: string | null }[]; }
export interface MuseumRow { id: number; name: string; club: string | null; pieces: number; kinds: number; me: boolean }
export interface QuestView { key: string; have: number; done: boolean }
export interface QuestsView { day: QuestView[]; week: QuestView[]; dayEnds: number; weekEnds: number; }
export interface Clue { /** direzione dal villaggio: 0 = nord, in senso orario, otto punti */ dir: number; dist: number; water: boolean; wood: boolean; red: boolean; site: 'cabin' | 'camp' | 'picnic' | null }
/** Mappa del tesoro: il cerchio si stringe a ogni tappa. */
export interface TreasureView { serial: string; id: number; owner: string; mine: boolean; shared: boolean; step: number; x: number; z: number; r: number; clue: Clue }
export interface AuctionView { serial: string; id: number; type: string; seller: string; mine: boolean; /** offerta attuale */ bid: number | null; bidder: string | null; leading: boolean; /** offerta minima accettata adesso */ next: number; buyout: number | null; endsAt: number }
export type Counts = Record<string, number>;
export interface OfferView { id: number; mine: boolean; name: string; /** visti da chi legge */ give: Counts; get: Counts; pay: number; earn: number; at: number }
export interface MarketView { auctions: AuctionView[]; offers: OfferView[]; history: { id: number; type: string; serial: string; at: number; price: number; kind: 'sold' | 'won' | 'unsold' }[] }
export type MarketNote = 'outbid' | 'won' | 'sold' | 'unsold' | 'offer' | 'accepted' | 'refused';
export type MapNote = 'new' | 'step' | 'last' | 'done' | 'helped' | 'shared' | 'lost';
export type LogEntry =
  | { kind: 'join'; at: number; name: string }
  | { kind: 'chat'; channel?: import('./career').Channel; /** chi parla, per la scritta sopra la testa (solo nei dintorni) */ from?: number; peer?: string; at: number; name: string; text: string }
  /** guerra fra due Club: concordata, oppure finita se c'è `end` (vincitore -1 = pareggio) */
  | { kind: 'war'; at: number; clubs: [string, string]; end?: { winner: number; points: [number, number]; forfeit?: boolean } }
  | { kind: 'find'; serial?:string; at: number; name: string; type: string; rarity: Rarity };
export interface SkyView { weather: Weather; /** differenza fra l'orologio del server e quello del browser si ricava da `now` */ now: number }
/** Andamento della prova con giocatori simulati. */
/** Giocatori di prova divisi per carattere, per \bot; `wit` = abilità da 1 a 10 */
export type Roster = { it: string; en: string; who: { name: string; hours: number; wit: number; on: boolean }[] }[];
export interface TestView { players: number; of: number; minutes: number; /** livello medio e massimo */ level: number; top: number; finds: number; clubs: number; ranked: number; wars: number; quests: number; maps: number; auctions: number; trades: number; /** lavoro medio per giro, ms */ ms: number; /** ritardo peggiore del server, ms */ late: number }
export type Role = 'leader' | 'vice' | 'member';
export interface ClubView {
  id: number; name: string; open: boolean; leader: string; members: { id: number; name: string; role: Role; online: boolean }[]; mine: boolean; pending: boolean;
  /** rango di guerra: punti e guerre disputate */
  rank: Rank; rating: number; wars: number; requests?: { id: number; name: string }[];
}
export interface WarSide { club: number; name: string; rank: Rank; line: { id: number; name: string; /** collegato e non in un'altra gara */ ready: boolean }[]; ok: boolean; leader: string }
export interface WarView { id: number; state: 'sent' | 'accepted'; /** 0 = chi ha dichiarato la guerra */ mine: 0 | 1; sides: [WarSide, WarSide]; minutes: number }
export interface WarRow { id: number; at: number; clubs: [string, string]; points: [number, number]; finds: [number, number]; winner: 0 | 1 | -1; delta: [number, number] }
export interface MatchRow { id: number; mode: Mode; at: number; result: 'won' | 'lost' | 'draw'; points: [number, number]; finds: [number, number] }
export interface QueueView { mode: Ranked; waiting: number; since: number }
export interface DungeonView { /** durata di una Ranked e di una guerra tra Club */ minutes: number; warMinutes: number; queue: QueueView | null; online: Record<Ranked, number>; wars: WarView[]; history: MatchRow[] }
export interface MateView { id: number; name: string; side: 0 | 1; ready: boolean; here: boolean; points: number; count: number }
export interface MatchView {
  id: number; mode: Mode; state: 'loading' | 'countdown' | 'playing' | 'over'; mine: 0 | 1; names: [string, string]; minutes: number;
  /** ora del server: partenza e scadenza della fase in corso */
  startsAt: number; endsAt: number; score: [{ points: number; count: number }, { points: number; count: number }]; mates: MateView[];
  result?: { winner: 0 | 1 | -1; best: { player: string; type: string; points: number } | null; before?: Rank | null; after?: Rank | null; games?: number; delta?: [number, number]; void?: boolean };
}
export type GodItem = [id: string, type: number, x: number, z: number, depth: number];
export interface AchievementView { key: string; have: number; at: number | null }
export interface BoardRow { rank: number; name: string; /** Club attuale */ club: string | null; points: number; me: boolean }

/** Schermata d'ingresso, uguale per tutti. `left` segue l'ordine di RARITIES. */
export interface LobbyView {
  online: number; left: number[]; wars: WarRow[];
  levels: { rank: number; name: string; club: string | null; level: number }[];
  /** il migliore fra i due formati Ranked di ogni giocatore, a piazzamento finito */
  ranks: { rank: number; name: string; club: string | null; mode: Ranked; tier: Rank }[];
  clubs: { rank: number; name: string; tier: Rank; rating: number }[];
}

/** Personaggi per ogni profilo SeedXY; chi gioca come ospite ne ha uno. */
export const SLOTS = 3;
export interface SlotView { name: string; level: number; club: string | null; body: Body; outfit: Outfit }

export type ServerMessage =
  | { t: 'ufo'; /** ora del server in cui arriva e oggetto sepolto che illumina */ at: number; x: number; z: number }
  | {t:'copper';n:number;by:string;x:number;z:number}
  | { t: 'social'; note?: 'friend' | 'invite' | 'joined' | 'left'; name?: string; party: number[] }
  /** clacson di chi guida nei dintorni */
  | { t: 'honk'; player: number; x: number; z: number }
  | { t: 'shove'; x: number; z: number }
  | { t: 'emote'; player: number; action: import('./career').Emote }
  | { t: 'lobby'; lobby: LobbyView }
  /** esito di \reset: `square` = la piazza è rimasta identica */
  | { t: 'reset'; pieces: number; holes: number; square: boolean; seconds: number }
  /** \hreset: tutto da capo, per tutti */
  | { t: 'wiped'; by: string }
  /** `list` ha un posto per ogni personaggio possibile, null se libero; `seed` serve a disegnare il villaggio dietro la schermata */
  | { t: 'slots'; list: (SlotView | null)[]; account: boolean; /** nome del personaggio nel primo posto, se è ancora da creare */ fixed?: string; reason?: string; month: string; area: string; seed: number; sky: SkyView }
  | { t: 'needName'; reason?: string; /** nome utente SeedXY: non si può cambiare */ fixed?: string }
  | { t: 'welcome'; first: boolean; month: string; /** «month:…» oppure «match:…» */ area: string; arena: ArenaSize | null; seed: number; profile: Profile; holes: HoleView[]; log: LogEntry[]; sky: SkyView; x: number; z: number }
  /** `all` = elenco completo: chi non compare è uscito; altrimenti solo chi è nei dintorni */
  | { t: 'players'; list: PlayerView[]; all: boolean }
  | { t: 'place'; x: number; z: number }
  | { t: 'caddies'; list: CaddyView[]; /** elenco completo della mappa */ all?: boolean }
  /** un caddy svanisce in una nuvoletta */
  | { t: 'caddyGone'; id: number; x: number; z: number; /** svanito perché entrava in città: comprato, affittato o libero */ town?: 'own' | 'rent' | 'free' }
  /** noleggio agli sgoccioli (`left` ms) o finito */
  | { t: 'rental'; left: number }
  /** letture arrivate dallo strumento, in ordine: [ID, intensità, quota buona] */
  | { t: 'signal'; r: [number, number, number][] }
  | { t: 'pin'; v: number }
  /** magnete in acqua: ferro vicino (0..1); `load` = peso agganciato rispetto alla forza, oltre 1 non si solleva */
  | { t: 'mag'; v: number; load?: number }
  | { t: 'hole'; hole: HoleView }
  | { t: 'holeGone'; id: number }
  | { t: 'log'; entry: LogEntry }
  /** evento globale per i ritrovamenti da Raro in su */
  | { t: 'beam'; serial?:string; x: number; z: number; name: string; type: string; rarity: Rarity }
  | { t: 'profile'; profile: Profile }
  | { t: 'sky'; sky: SkyView }
  | { t: 'club' }
  /** qualcosa è cambiato al Dungeon: code, guerre, presenze */
  | { t: 'dungeon'; note?: 'warSent' | 'warRefused' | 'warAccepted' | 'warOff' | 'queueLeft'; club?: string }
  | { t: 'match'; match: MatchView | null }
  | { t: 'flag'; x: number; z: number; name: string }
  /** `all` = elenco completo della mappa */
  | { t: 'markers'; list: MarkerView[]; all?: boolean }
  | { t: 'markerGone'; id: number }
  /** `all` = elenco completo */
  | { t: 'litter'; list: LitterView[]; all?: boolean }
  | { t: 'litterGone'; id: number }
  /** un pezzo unico abbandonato è diventato del museo */
  | { t: 'rescued'; type: string; serial: string }
  /** monete maturate dalla collezione mentre non si era collegati */
  | { t: 'museumPay'; coins: number }
  | { t: 'achievement'; key: string }
  | { t: 'quest'; key: string }
  | { t: 'maps'; list: TreasureView[]; note?: MapNote; name?: string; coins?: number }
  /** senza `note`: qualcosa è cambiato fra aste e proposte */
  | { t: 'market'; note?: MarketNote; name?: string; type?: string; n?: number }
  /** modalità god: pezzi ancora sepolti o esposti, [codice, indice in FINDS, x, z, profondità]; null = spenta */
  | { t: 'god'; items: GodItem[] | null; /** aggiorna un solo pezzo */ one?: boolean }
  | { t: 'godGone'; id: string }
  /** prova con giocatori simulati: riepilogo per chi l'ha avviata, null = finita */
  | { t: 'test'; test: TestView | null; /** giocatori di prova rimossi dal mondo */ erased?: number }
  /** pezzi ancora da trovare in quest'area, per rarità nell'ordine di RARITIES: quanti, mai dove */
  | { t: 'left'; n: number[] }
  | { t: 'bye'; reason: 'elsewhere' }
  | { t: 'res'; id: string; ok: boolean; err?: string; data?: unknown };

/** Una pagina del Catalogo del mese: chi, quando e dove solo per i pezzi già trovati. */
export interface LedgerRow { serial: string; type: string; by?: string; at?: number; x?: number; z?: number }
/** Numeri di sempre di un giocatore, per la visuale delle statistiche. */
export interface LifeStats { since: number; count: Record<Measure, number>; holes: number; value: number; rank: number; best: { type: string; serial: string; at: number } | null }
export interface LedgerPage { n: number; pages: number; rows: LedgerRow[] }
