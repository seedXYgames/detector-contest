import { describe, expect, it } from 'vitest';
import { DETECTORS, FINDS } from '../src/shared/catalog';
import { findGoodPass, Instrument, IRON_MAX, isGood, reachOf, respond, type Reading, type Target, type Weather } from '../src/shared/signal';

const starter=DETECTORS[0],top=DETECTORS.at(-1)!;
const BROWN = 0.12, RED = 0.8;
const at = (type: string, depth: number, x = 0, z = 0, angle = 0.4, salt = 77): Target => ({ type, x, z, depth, angle, salt });
/** Passata di 40 cm centrata sul punto, letta ogni centimetro. */
const pass = (t: Target[], dir: number, off = 0, o: { mineral?: number; weather?: Weather; model?: typeof starter } = {}): Reading[] => {
  const out: Reading[] = [];
  for (let u = -0.3; u <= 0.3001; u += 0.01)
    out.push(respond(t, { x: Math.cos(dir) * u - Math.sin(dir) * off, z: Math.sin(dir) * u + Math.cos(dir) * off, dir }, o.model ?? starter, o.mineral ?? BROWN, o.weather ?? 'sun'));
  return out;
};
const spread = (r: Reading[]) => { const i = r.filter(isGood).map((x) => x.id); return Math.max(...i) - Math.min(...i); };
const peak = (r: Reading[]) => Math.max(...r.map((x) => x.strength));

describe('lettura del segnale', () => {
  it('entro la portata un pezzo buono ha sempre una passata che lo rivela, anche sotto il ferro e con la neve', () => {
    for (const f of FINDS.filter((x) => x.id > IRON_MAX))
      for (const mineral of [BROWN, 0.5, RED])
        for (const model of DETECTORS)
          for (const q of [0.1, 0.4, 0.7, 0.9, 0.98])
            for (const weather of ['sun', 'rain', 'snow'] as Weather[]) {
              const t = at(f.key, reachOf(f.key, model, mineral) * q, 0, 0, q * 3, Math.round(q * 1000));
              expect(findGoodPass(t, [t], model, mineral, weather), `${f.key} ${mineral} ${model.key} ${q} ${weather}`).not.toBeNull();
            }
  });

  it('in profondità, nella terra rossa, il ferro prevale e il tono buono resta breve', () => {
    const t = at('copper-coin', reachOf('copper-coin', starter, RED) * 0.93);
    const best = findGoodPass(t, [t], starter, RED)!;
    const heard = pass([t], best.dir, 0, { mineral: RED }).filter((r) => r.strength > 0);
    const good = heard.filter(isGood);
    expect(good.length).toBeGreaterThan(0);
    expect(good.length).toBeLessThan(heard.length / 2);
    // lungo l'asse del pezzo si sente solo ferro
    expect(pass([t], t.angle, 0, { mineral: RED }).some(isGood)).toBe(false);
  });

  it('la terra mineralizzata rende l’ID meno stabile, e la stessa passata si ripete identica', () => {
    const t = [at('copper-coin', 0.1)];
    expect(spread(pass(t, 1.1, 0.02, { mineral: RED }))).toBeGreaterThan(spread(pass(t, 1.1, 0.02)));
    expect(pass(t, 1.1, 0.02, { mineral: RED })).toEqual(pass(t, 1.1, 0.02, { mineral: RED }));
  });

  it('un chiodo può imitare per un istante l’ID di una moneta, sempre circondato dal ferro', () => {
    const nail = [at('iron-nail', 0.06)];
    let fakes = 0;
    for (let k = 0; k < 24; k++) for (const off of [-0.14, -0.1, 0, 0.1, 0.14]) {
      const p = pass(nail, (k / 24) * Math.PI, off), good = p.filter(isGood);
      if (!good.length) continue;
      fakes++;
      expect(p.some((r) => r.strength > 0 && !isGood(r))).toBe(true);
      expect(good.length).toBeLessThan(12);
    }
    expect(fakes).toBeGreaterThan(0);
  });

  it('un segnale debole, pulito e ripetuto è sempre un bersaglio buono', () => {
    for (const f of FINDS.filter((x) => x.id <= IRON_MAX))
      for (let salt = 1; salt < 30; salt++)
        for (const q of [0.05, 0.3, 0.6, 0.9])
          for (let k = 0; k < 12; k++) for (const off of [0, 0.08, 0.13]) {
            const p = pass([at(f.key, reachOf(f.key, starter, BROWN) * q, 0, 0, 0, salt)], (k / 12) * Math.PI, off).filter((r) => r.strength > 0);
            expect(p.length > 0 && p.every(isGood)).toBe(false);
          }
    const deep = pass([at('silver-coin', reachOf('silver-coin', starter, BROWN) * 0.9)], 0.3).filter((r) => r.strength > 0);
    expect(deep.length).toBeGreaterThan(0);
    expect(deep.every(isGood)).toBe(true);
    expect(peak(deep)).toBeLessThan(0.25);
  });

  it('moneta accanto a un chiodo: di traverso prevale il ferro, girando si isola la moneta', () => {
    const coin = at('copper-coin', 0.13, 0, 0), nail = at('iron-nail', 0.05, 0.13, 0, 1.57, 5);
    const across = pass([coin, nail], Math.PI / 2, -0.06), along = pass([coin, nail], 0);
    const share = (p: Reading[]) => p.filter(isGood).length / p.filter((r) => r.strength > 0).length;
    expect(share(across)).toBeLessThan(0.2);
    expect(share(along)).toBeGreaterThan(0.25);
    expect(pass([coin], 0).filter((r) => r.strength > 0).every(isGood)).toBe(true);
  });

  it('la pioggia aiuta un poco, la neve ostacola un poco, il resto non cambia nulla', () => {
    const t = [at('copper-coin', 0.24)];
    const p = (weather: Weather) => peak(pass(t, 0.9, 0, { weather }));
    expect(p('rain')).toBeGreaterThan(p('sun'));
    expect(p('snow')).toBeLessThan(p('sun'));
    expect(p('rain') / p('snow')).toBeLessThan(1.6);
    for (const w of ['cloudy', 'wind', 'fog'] as Weather[]) expect(pass(t, 0.9, 0, { weather: w })).toEqual(pass(t, 0.9));
  });

  it('moneta e anello dello stesso rame danno ID diversi in modo ripetibile', () => {
    const id = (type: string) => pass([at(type, 0.1)], 1.9)[30].id;
    expect(id('copper-coin') - id('copper-ring')).toBeGreaterThan(6);
  });

  it('un modello migliore arriva più a fondo, oscilla meno e risponde prima', () => {
    const deep = [at('copper-coin', 0.36)];
    expect(peak(pass(deep, 0.5))).toBe(0);
    expect(peak(pass(deep, 0.5, 0, { model: top }))).toBeGreaterThan(0);
    const t = [at('copper-coin', 0.12)];
    expect(spread(pass(t, 1.1, 0.03, { mineral: RED, model: top }))).toBeLessThan(spread(pass(t, 1.1, 0.03, { mineral: RED })));
    const delay = (m: typeof starter) => {
      const i = new Instrument();
      i.push(0, { id: 60, strength: 1, iron: 0, good: 1 });
      let ms = 0;
      while (!i.drain(ms, m).length) ms += 10;
      return ms;
    };
    expect(delay(top)).toBeLessThan(delay(starter));
  });
});

it('il rumore del terreno produce diversi ID bassi, ripetibili nello stesso punto', () => {
  const ids = new Set<number>();
  for (let i=0;i<1000;i++) {
    const coil = {x:i*0.3,z:0,dir:0};
    const r = respond([], coil, starter, 1, 'sun');
    if (r.strength < 0.04) continue;
    expect(r.id).toBe(respond([],coil,starter,1,'sun').id);
    expect(r.id).toBeLessThanOrEqual(18);
    expect(r.iron).toBe(1);
    ids.add(r.id);
  }
  expect(ids.size).toBeGreaterThan(5);
});
