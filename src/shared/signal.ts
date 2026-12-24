// Simulazione del metal detector. Un'unica funzione per ricerca e guida:
// ID e suono nascono dalla stessa risposta. Tutto è deterministico: ripetere la stessa passata
// nelle stesse condizioni dà lo stesso andamento, anche a un altro giocatore.
import { findType, type DetectorModel } from './catalog';
import { clamp, hash2, smoothstep, valueNoise2 } from './rng';

export type Weather = 'sun' | 'cloudy' | 'wind' | 'fog' | 'rain' | 'snow';

/** Fino a questo ID la lettura è ferrosa. */
export const IRON_MAX = 35;
/** Sotto questa intensità lo strumento tace. */
export const SILENCE = 0.04;

export interface Target {
  type: string;
  x: number;
  z: number;
  /** m di terra sopra il pezzo */
  depth: number;
  /** orientamento del pezzo nel piano, radianti */
  angle: number;
  /** rende diverse fra loro le letture di due esemplari uguali */
  salt: number;
}
export interface Coil {
  x: number;
  z: number;
  /** direzione della passata nel piano, radianti */
  dir: number;
}
export interface Reading {
  /** 0..99; 0 quando lo strumento tace */
  id: number;
  /** 0..1 */
  strength: number;
  /** quota ferrosa e quota buona del suono, somma 1 quando c'è un segnale */
  iron: number;
  good: number;
}
export const QUIET: Reading = { id: 0, strength: 0, iron: 0, good: 0 };

const WEATHER_DEPTH: Partial<Record<Weather, number>> = { rain: 0.96, snow: 1.05 };
const WEATHER_NOISE: Partial<Record<Weather, number>> = { rain: 0.85, snow: 1.2 };

/** Profondità massima a cui il modello sente quel tipo di pezzo in quel terreno (m). */
export function reachOf(type: string, model: DetectorModel, mineral: number): number {
  return model.depth * findType(type).size * (1 - 0.22 * mineral);
}

/**
 * Risposta istantanea della piastra.
 * L'impronta della piastra è stretta lungo la passata e larga di traverso: per questo cambiare direzione
 * separa due pezzi vicini.
 */
export function respond(targets: readonly Target[], coil: Coil, model: DetectorModel, mineral: number, weather: Weather): Reading {
  const c = Math.cos(coil.dir), s = Math.sin(coil.dir);
  let ironW = 0, goodW = 0, ironId = 0, goodId = 0;
  for (const t of targets) {
    const type = findType(t.type);
    const depth = Math.max(0, t.depth);
    const reach = reachOf(t.type, model, mineral);
    if (depth >= reach) continue;
    const dx = coil.x - t.x, dz = coil.z - t.z;
    const r2 = dx * dx + dz * dz;
    if (r2 > 0.36) continue;
    // la neve affievolisce il segnale ma non lo cancella: un pezzo alla portata resta alla portata
    const q = Math.min(0.985, (depth * (WEATHER_DEPTH[weather] ?? 1)) / reach);
    const along = dx * c + dz * s, across = -dx * s + dz * c;
    const parallel = Math.cos(coil.dir - t.angle) ** 2;
    const wu = 0.075 * (1 + 0.6 * type.elong * parallel) * (1 - 0.35 * q);
    const wv = 0.16 * (1 - 0.35 * q);
    const amp = (0.12 + 0.88 * (1 - q) ** 1.5) * Math.exp(-((along / wu) ** 2) - (across / wv) ** 2);
    if (amp < 0.004) continue;
    // oscillazione dell'ID: dipende da punto e direzione, non dal caso
    const wobble = (valueNoise2(along / 0.035, coil.dir * 2.5 + across / 0.06, t.salt) - 0.5) * 2
      * (1 - model.stability) * (0.35 + q + 0.9 * mineral) * (WEATHER_NOISE[weather] ?? 1) * 11;
    if (type.id <= IRON_MAX) {
      // il bordo di un ferro poco profondo, sfiorato nella direzione giusta, dà un picco buono brevissimo
      const edge = q < 0.6
        ? Math.exp(-(((Math.abs(across) / wv - 0.9) / 0.22) ** 2)) * Math.exp(-((along / (0.35 * wu)) ** 2)) * smoothstep(0.7, 0.95, parallel)
        : 0;
      const fake = 0.95 * edge;
      ironW += amp * (1 - fake);
      ironId += amp * (1 - fake) * clamp(type.id + wobble, 1, IRON_MAX);
      goodW += amp * fake;
      goodId += amp * fake * (52 + 24 * hash2(t.salt, 3, 11) + wobble * 0.5);
    } else {
      // al limite della portata, in terra mineralizzata, il ferro copre il pezzo buono;
      // resta sempre un punto stretto e una direzione (di traverso al pezzo) in cui affiora il tono buono
      const cover = smoothstep(0.5, 0.9, q) * smoothstep(0.25, 0.7, mineral);
      const sweet = Math.exp(-r2 / 0.0009) * smoothstep(0.75, 0.95, 1 - parallel);
      const fe = cover * (1 - sweet);
      const id = type.id - 9 * type.elong * parallel - 4 * q + wobble * (1 - 0.6 * sweet);
      goodW += amp * (1 - fe);
      goodId += amp * (1 - fe) * clamp(id, IRON_MAX + 5, 99);
      ironW += amp * fe;
      ironId += amp * fe * clamp(22 + wobble, 4, IRON_MAX);
    }
  }
  // brontolio del suolo mineralizzato: sempre ferroso, mai buono
  const ground = mineral * smoothstep(0.74, 0.9, valueNoise2(coil.x / 0.3, coil.z / 0.3, 907)) * 0.09;
  if (ground > 0) { ironW += ground; ironId += ground * (2 + 16 * valueNoise2(coil.x * 2, coil.z * 2, 3127)); }

  const strength = ironW + goodW;
  if (strength < SILENCE) return QUIET;
  const a = (1.25 * ironW) ** 1.6, b = goodW ** 1.6;
  const good = b / (a + b);
  const id = good >= 0.5 ? goodId / goodW : ironId / ironW;
  return { id: Math.round(clamp(id, 1, 99)), strength: Math.min(1, strength), iron: 1 - good, good };
}

export const isGood = (r: Reading): boolean => r.strength >= SILENCE && r.good >= 0.5 && r.id > IRON_MAX;

/** Cerca attorno al pezzo una passata che faccia emergere il tono buono. */
export function findGoodPass(target: Target, all: readonly Target[], model: DetectorModel, mineral: number, weather: Weather = 'sun'): Coil | null {
  const near = all.filter((o) => Math.abs(o.x - target.x) < 0.8 && Math.abs(o.z - target.z) < 0.8);
  let best: Coil | null = null, score = 0;
  for (let k = 0; k < 24; k++) {
    const dir = (k / 24) * Math.PI;
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++) {
        const coil = { x: target.x + i * 0.02, z: target.z + j * 0.02, dir };
        const r = respond(near, coil, model, mineral, weather);
        if (isGood(r) && r.good * r.strength > score) { score = r.good * r.strength; best = coil; }
      }
  }
  return best;
}

/** Tempo di risposta del modello: la lettura arriva in ritardo rispetto alla piastra. */
export class Instrument {
  private queue: { t: number; r: Reading }[] = [];
  push(t: number, r: Reading): void { this.queue.push({ t, r }); }
  /** Letture arrivate al display entro l'istante t. */
  drain(t: number, model: DetectorModel): Reading[] {
    const out: Reading[] = [];
    while (this.queue.length && this.queue[0].t <= t - model.response) out.push(this.queue.shift()!.r);
    return out;
  }
  reset(): void { this.queue.length = 0; }
}

/** Altezza del tono (Hz), identica per tutti i modelli: ronzio per il ferro, note più acute al salire dell'ID. */
export function toneOf(id: number): number {
  return id <= IRON_MAX ? 95 + id * 1.4 : 300 * 2 ** ((id - IRON_MAX) / 40);
}

/** Vicinanza letta dal pinpointer, 0..1. */
export function pinpoint(distances: readonly number[], range: number, focus: number): number {
  let v = 0;
  for (const d of distances) if (d < range) v = Math.max(v, (1 - d / range) ** focus);
  return v;
}
