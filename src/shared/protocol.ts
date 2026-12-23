// Messaggi tra browser e server (JSON su WebSocket).
import type { Body, Outfit, Rarity, ToolSlot } from './catalog';
import type { Scoop } from './holes';
import type { Weather } from './signal';

export type Tool = 'detector' | 'digger' | 'pinpointer';

// ---------------------------------------------------------------- dal browser

export type ClientMessage =
  | { t: 'hello'; token: string; name?: string; body?: Body }
  | { t: 'move'; x: number; z: number; yaw: number; tool: Tool }
  /** tratto percorso dalla piastra dall'ultimo invio: punti [x, z, direzione] equispaziati nel tempo */
  | { t: 'coil'; p: [number, number, number][] }
  /** punta del pinpointer: quota rispetto alla superficie originaria (negativa = dentro la buca) */
  | { t: 'probe'; x: number; y: number; z: number }
  /** richiesta con risposta; `id` univoco: ripeterla restituisce lo stesso esito */
  | { t: 'req'; id: string; op: string; args: Record<string, unknown> };

// ---------------------------------------------------------------- dal server

export interface PlayerView {
  id: number; name: string; club: string | null; x: number; z: number; yaw: number; tool: Tool;
  coil: [number, number] | null; torch: boolean; outfit: Outfit; body: Body; detector: string;
}
export interface SeenItem { id: string; x: number; z: number; /** m sotto la superficie; null = nella zolla */ depth: number | null }
export interface HoleView {
  id: number; x: number; z: number; scoops: Scoop[]; clod: { x: number; z: number }; open: boolean;
  /** solo per le buche ricoperte: ms residui della chiazza e durata totale */
  fade?: { left: number; total: number };
  seen: SeenItem[];
}
export interface Profile {
  id: number; name: string; money: number; xp: number; points: number; club: { id: number; name: string; leader: boolean } | null;
  equipped: Record<ToolSlot, string>; tools: string[]; batteries: number; charge: number; torch: boolean;
  wear: string[]; outfit: Outfit; body: Body;
}
export interface BagItem { id: string; type: string; month: string; at: number }
export interface FindEntry { id: string; type: string; month: string; at: number; player: string; sold?: boolean }
export type LogEntry =
  | { kind: 'join'; at: number; name: string }
  | { kind: 'chat'; at: number; name: string; text: string }
  | { kind: 'find'; at: number; name: string; type: string; rarity: Rarity };
export interface SkyView { weather: Weather; /** differenza fra l'orologio del server e quello del browser si ricava da `now` */ now: number }
export interface ClubView { id: number; name: string; open: boolean; leader: string; members: string[]; mine: boolean; pending: boolean; requests?: { id: number; name: string }[] }
export interface BoardRow { rank: number; name: string; points: number; me: boolean }

export type ServerMessage =
  | { t: 'needName'; reason?: string }
  | { t: 'welcome'; first: boolean; month: string; seed: number; profile: Profile; holes: HoleView[]; log: LogEntry[]; sky: SkyView; x: number; z: number }
  | { t: 'players'; list: PlayerView[] }
  | { t: 'place'; x: number; z: number }
  /** letture arrivate dallo strumento, in ordine: [ID, intensità, quota buona] */
  | { t: 'signal'; r: [number, number, number][] }
  | { t: 'pin'; v: number }
  | { t: 'hole'; hole: HoleView }
  | { t: 'holeGone'; id: number }
  | { t: 'log'; entry: LogEntry }
  /** evento globale per i ritrovamenti da Raro in su */
  | { t: 'beam'; x: number; z: number; name: string; type: string; rarity: Rarity }
  | { t: 'profile'; profile: Profile }
  | { t: 'sky'; sky: SkyView }
  | { t: 'club' }
  | { t: 'bye'; reason: 'elsewhere' }
  | { t: 'res'; id: string; ok: boolean; err?: string; data?: unknown };
