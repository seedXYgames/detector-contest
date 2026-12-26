import { DETECTORS, findType, type Text } from '../src/shared/catalog';
import { bi, clan, tablet, type Stone, type Mark } from '../src/shared/lore';
import { Rng } from '../src/shared/rng';
import { findGoodPass } from '../src/shared/signal';
import { TreeIndex, diggable, heightAt, pathAt, shoreAt, type World, type Vec2 } from '../src/shared/world';
import { bury, monthStock, sink, waterStock, type Stock, type Buried } from './bury';

export type Site = Vec2 & { group: number; kind: 'ford' | 'capital' | 'village' | 'battle' | 'temple' | 'crossing'; angle: number };
export type Valley = { sites: Site[]; stones: Stone[]; hints: Text[] };
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const along = (a: Vec2, b: Vec2, t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const offset = (p: Vec2, a: number, d: number) => ({ x: p.x + d * Math.cos(a), z: p.z + d * Math.sin(a) });
export const withStones = (w: World, stones: Stone[]): World => ({
  ...w,
  colliders: [...w.colliders, ...stones.filter((s) => s.h > 0.09).map(({ x, z, r }) => ({ x0: x - r, x1: x + r, z0: z - r, z1: z + r }))],
});

function plan(w: World, r: Rng, people: number[]) {
  const trees = new TreeIndex(w),
    sites: Site[] = [],
    stones: Stone[] = [];
  const dry = (p: Vec2) => Math.hypot(p.x, p.z) > 52 && diggable(w, p.x, p.z, trees, 0.85);
  function locate(anchor: Vec2, kind: Site['kind'], group: number, radius: number, spacing: number) {
    const pool: Vec2[] = [];
    for (let i = 0; i < 850; i++) {
      const p = offset(anchor, r.range(0, 6.283), r.range(1, radius) * (i < 700 ? 1 : 1.75));
      if (dry(p) && sites.every((t) => dist(t, p) > spacing)) pool.push(p);
    }
    const score = (p: Vec2) =>
      kind === 'crossing'
        ? pathAt(w, p.x, p.z)
        : kind === 'ford'
          ? dist(anchor, p) + Math.abs(shoreAt(w, p.x, p.z) - 2) * 3
          : kind === 'capital'
            ? [-heightAt(w, p.x, p.z), Math.abs(shoreAt(w, p.x, p.z) - 15), -trees.near(p.x, p.z, 22).length][group]
            : dist(anchor, p);
    if (!pool.length) throw Error('site');
    const p = { ...pool.map((p) => ({ p, n: score(p) })).sort((a, b) => a.n - b.n)[0].p, kind, group, angle: r.range(0, Math.PI) };
    sites.push(p);
    return p;
  }
  const bridges = w.bridges.filter((b) => Math.hypot(b.x, b.z) > 155 && Math.max(Math.abs(b.x), Math.abs(b.z)) < 775);
  const stream = r.pick(w.streams),
    ford = locate(bridges.length ? r.pick(bridges) : r.pick(stream.pts), 'ford', 1, 22, 0);
  const theta = Math.atan2(ford.z, ford.x);
  for (const i of [0, 1, 2])
    locate(i === 1 ? ford : offset({ x: 0, z: 0 }, theta + (i - 1) * 2.1, 540), 'capital', i, i === 1 ? 105 : 240, i === 1 ? 48 : 290);
  for (let i = 0; i < 3; i++) {
    const home = sites[1 + i],
      other = sites[1 + ((i + 1) % 3)];
    locate(along(home, { x: 0, z: 0 }, 0.68), 'crossing', i, 145, 55);
    locate(home, 'village', i, 175, 82);
    locate(along(home, other, 0.29), 'village', i, 125, 70);
    locate(home, 'temple', i, 245, 102);
    locate(along(home, other, 0.54), 'battle', i, 156, 94);
  }
  for (const p of sites) {
    if (p.kind === 'battle') continue;
    const capital = p.kind === 'capital',
      temple = p.kind === 'temple';
    const stone = (q: Vec2, h: number, radius: number, symbol = -1) => {
      if (dry(q) && pathAt(w, q.x, q.z) > 1.3 && stones.every((s) => dist(s, q) > s.r + radius + 0.12))
        stones.push({ ...q, h, r: radius, symbol, a: p.angle });
    };
    if (p.kind === 'village') {
      for (let j = 0; j < 7; j++) stone(offset(p, p.angle + (Math.PI * 2 * j) / 7, 0.68), 0.054, 0.19);
    }
    for (let j = 0; j < (capital ? 26 : 9); j++) {
      const a = p.angle + ((j % 3) * Math.PI) / 2;
      const q = offset(offset(p, a, capital ? 31 : 4), a + Math.PI / 2, (j - (capital ? 10 : 4)) * 1.3);
      const contour = p.group === 2 ? offset(p, p.angle + j * 0.17, capital ? 30 : 8) : q;
      if (r.chance(0.75)) stone(contour, r.range(0.016, 0.065), r.range(0.22, 0.52));
    }
    for (let j = 0; j < 40; j++) {
      const q = offset(p, p.angle + (j % 2) * Math.PI, 2 + j * 0.24),
        before = stones.length;
      stone(q, temple ? 0.64 : 0.23, 0.34, people[p.group]);
      if (stones.length > before) break;
    }
  }
  return { sites, stones, hints: [] as Text[] };
}
export function generateValley(
  base: World,
  secret: string,
  prefix: string,
  people: number[],
  plot: number,
  missing: number[],
  stock: Stock = monthStock(),
  water = true,
) {
  const r = new Rng('antiquity:' + secret);
  let land: Valley | undefined;
  for (let i = 0; i < 32 && !land; i++) {
    try {
      land = plan(base, r, people);
    } catch (e) {
      if (!(e instanceof Error && e.message === 'site')) throw e;
    }
  }
  if (!land) throw Error('No viable valley');
  const { sites, stones, hints } = land,
    w = withStones(base, stones),
    trees = new TreeIndex(w);
  const tabs: Buried[] = [],
    numbers = new Map<string, number>(),
    ford = sites[0];
  const starts = [11, 12, 13, 3],
    hard = [7, 8, 17, 18];
  const capitals = sites.filter((p) => p.kind === 'capital'),
    crossings = sites.filter((p) => p.kind === 'crossing'),
    battles = sites.filter((p) => p.kind === 'battle'),
    temples = sites.filter((p) => p.kind === 'temple'),
    villages = sites.filter((p) => p.kind === 'village');
  const middle = r.shuffle([...villages, ...battles, ...temples]);
  const hardSites = [...capitals, ford];
  for (let n = 1; n <= 20; n++) {
    const easy = starts.includes(n),
      j = hard.indexOf(n),
      site = easy ? (n === 3 ? ford : crossings[n - 11]) : j >= 0 ? hardSites[j] : middle.pop()!;
    const sector = Math.round((Math.atan2(site.x, site.z) * 4) / Math.PI + 8) % 8;
    const it = ['settentrione', 'nord-est', 'oriente', 'sud-est', 'meridione', 'sud-ovest', 'occidente', 'nord-ovest'][sector],
      en = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][sector];
    const words = {
      capital: bi('le mura interrotte', 'the broken walls'),
      village: bi('i focolari', 'the hearths'),
      battle: bi('il campo di ferro', 'the field of iron'),
      temple: bi('la pietra votiva', 'the votive stone'),
      ford: bi('il passaggio sul fiume', 'the river crossing'),
      crossing: bi('la vecchia pista', 'the old trail'),
    }[site.kind];
    hints.push(bi('Verso ' + it + ', presso ' + words.it + '.', 'To the ' + en + ', near ' + words.en + '.'));
    if (!missing.includes(n)) continue;
    const id = prefix + '-cu-' + r.u32().toString(36) + '-' + r.u32().toString(36);
    for (let attempt = 0; attempt < 500; attempt++) {
      const q = offset(site, r.range(0, 6.283), r.range(1, attempt < 250 ? (easy ? 5 : j >= 0 ? 18 : 11) : 36));
      if (!diggable(w, q.x, q.z, trees, 0.65) || tabs.some((t) => dist(t, q) < 2)) continue;
      const t = {
        ...q,
        id,
        type: tablet,
        angle: r.range(0, Math.PI),
        salt: r.int(1, 2 ** 30),
        depth: easy ? 0.055 : j >= 0 ? 0.19 : r.range(0.09, 0.15),
      };
      if (!findGoodPass(t, [t], DETECTORS[0], 1, 'snow')) continue;
      tabs.push(t);
      numbers.set(id, n);
      break;
    }
    if (!numbers.has(id)) throw Error('Tablet ' + n);
  }
  const marked = new Map<string, Mark>(),
    variants = new Map<string, Mark>();
  const eventSite = [ford, villages[2], temples[0], ford, temples[2]][plot];
  const relic = ['three-swallows', 'iron-key', 'moon-band', 'griffin-seal', 'royal-cup'][plot];
  const prefer = (key: string, k: number, free: (x: number, z: number) => boolean) => {
    const group = clan(key),
      battle = key === 'iron-scrap',
      cue = key === ['belt-buckle', 'twin-key', 'thimble', 'dog-tag', 'rose-seal'][plot];
    if (group < 0 && !battle) return;
    const risk = r.next(),
      event = battle || risk < 0.1 || (cue && k < 18) || key === relic;
    const art = findType(key).art;
    if (battle ? risk > 0.16 : !event && risk >= 0.45 && key !== 'three-swallows') return;
    const home = capitals[Math.max(0, group)],
      p = sites[4 + Math.max(0, group) * 5 + r.int(0, 3)];
    const fight = battles[battle ? r.int(0, 2) : (group + r.pick([0, 2])) % 3];
    const offering = !event && (art === 'ring' || art === 'chain') && r.chance(0.27);
    const market = !event && art === 'coin' && r.chance(0.13);
    const centre = offering
      ? temples[group]
      : market
        ? capitals[(group + 1) % 3]
        : key === relic || (cue && event)
          ? eventSite
          : event
            ? fight
            : r.pick([p, home, along(home, p, r.next())]);
    for (let a = 0; a < 90; a++) {
      let q: Vec2;
      if (cue && k < 18 && plot === 0) q = offset(along(ford, capitals[1], k / 18), r.range(0, 6.28), r.range(1, 6 + a * 0.22));
      else if (centre === fight) {
        const end = battle ? 82 : group === fight.group ? 105 : 45;
        q = offset(offset(fight, fight.angle, r.range(-66, end)), fight.angle + Math.PI / 2, r.range(-13, 13));
      } else q = offset(centre, r.range(0, 6.28), r.range(0, offering ? 14 : market ? 28 : event ? 24 : 145));
      if (free(q.x, q.z)) {
        if (!battle) {
          const variant =
            cue || key === relic
              ? 'seal'
              : art === 'coin'
                ? group === 1 && event
                  ? 'overstrike'
                  : group !== 2 && r.chance(0.28)
                    ? 'alliance'
                    : event
                      ? 'scar'
                      : 'plain'
                : event && r.chance(0.3)
                  ? 'scar'
                  : 'plain';
          if (variant !== 'plain')
            variants.set(q.x + ':' + q.z, { people: people[group], variant, motif: plot, other: people[group === 1 ? 0 : 1] });
        }
        return q;
      }
    }
  };
  const pieces = bury(w, stock, prefix, secret, tabs, prefer);
  for (const item of pieces) {
    const v = variants.get(item.x + ':' + item.z);
    if (v) marked.set(item.id, v);
  }
  const wet = water ? sink(w, waterStock(), prefix + '-w', secret) : [];
  const near = wet.filter((i) => dist(i, ford) < 65);
  const donors = wet.filter((i) => dist(i, ford) > 80 && ['river-sword', 'ford-helmet', 'horseshoe'].includes(i.type));
  for (const i of near.slice(0, 8)) {
    const donor = donors.pop();
    if (!donor) break;
    [donor.x, i.x] = [i.x, donor.x];
    [donor.z, i.z] = [i.z, donor.z];
  }
  return { land, items: [...pieces, ...tabs, ...wet], numbers, marked };
}
