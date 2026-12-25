// La statua della piazza: un cercatore d'altri tempi, scolpito con gli stessi pezzi dei personaggi e tutto di pietra: alza il Graal, ha la pala in mano e il metal detector sulla schiena.
import type { Body, Outfit } from '../shared/catalog';
import { Clay, Soft, Stuff } from './clay';
import { detectorParts } from './detectors';
import type { Geo, V3 } from './geo';
import { drawFace, drawHat, hipX, KNEE, looks, measure, neck, RIG, sculpt, shoulderX, type PartName } from './people';

const BODY: Body = { sex: 'male', skin: 0, build: 1, hair: 6, cut: 2, beard: 4, nose: 2, specs: 0 };
const OUTFIT: Outfit = { top: { key: 'wear-sash', color: 6 }, legs: { key: 'wear-hunter', color: 7 }, boots: { key: 'wear-steel', color: 7 } };
const GRAIN = (Stuff.Leather + 1) / 16;
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Raccoglie i pezzi già in posa. */
class Cast {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  /** Ruota attorno a x, poi y, e sposta; `long` allunga il pezzo in z. */
  put(g: Geo, at: V3, rx = 0, ry = 0, rz = 0, long = 1): void {
    const o = this.pos.length / 3, [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
    const turn = (x: number, y: number, z: number): V3 => { const a = x * cz - y * sz, b = x * sz + y * cz, c = b * cx - z * sx, d = b * sx + z * cx; return [a * cy + d * sy, c, d * cy - a * sy]; };
    for (let i = 0; i < g.pos.length; i += 3) { const p = turn(g.pos[i], g.pos[i + 1], g.pos[i + 2] * long); this.pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); this.nor.push(...unit(turn(g.nor[i], g.nor[i + 1], g.nor[i + 2] / long))); }
    for (const c of g.col) this.col.push(c);
    for (const i of g.idx) this.idx.push(i + o);
  }
  /** Braccio dalla spalla a due segmenti; restituisce dove finisce il pugno. */
  arm(part: (n: PartName) => Geo, side: 'L' | 'R', at: V3, up: V3, low: V3, long: number): V3 {
    const a = unit(up), b = unit(low), aim = (v: V3): [number, number] => [-Math.atan2(v[1], Math.hypot(v[0], v[2])), Math.atan2(v[0], v[2])], L = RIG.arm * long;
    const elbow: V3 = [at[0] + a[0] * L, at[1] + a[1] * L, at[2] + a[2] * L], hand = 0.217 * long;
    this.put(part(`arm${side}`), at, ...aim(a), 0, long); this.put(part(`wrist${side}`), elbow, ...aim(b), 0, long);
    this.put(part(`grip${side}`), [elbow[0] + b[0] * L, elbow[1] + b[1] * L, elbow[2] + b[2] * L], ...aim(b));
    return [elbow[0] + b[0] * hand, elbow[1] + b[1] * hand, elbow[2] + b[2] * hand];
  }
  /** Drappo con un dritto e un rovescio. */
  drape(n: number, m: number, at: (u: number, v: number) => V3, lum: (u: number, v: number) => number): void {
    const e = 1e-3;
    for (const s of [1, -1]) {
      const o = this.pos.length / 3;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const u = i / n, v = j / m, p = at(u, v), a = at(u + e, v), b = at(u, v + e), x = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], y = [b[0] - p[0], b[1] - p[1], b[2] - p[2]];
        const k = unit([s * (x[1] * y[2] - x[2] * y[1]), s * (x[2] * y[0] - x[0] * y[2]), s * (x[0] * y[1] - x[1] * y[0])]), l = lum(u, v);
        this.pos.push(p[0] + k[0] * 0.008, p[1] + k[1] * 0.008, p[2] + k[2] * 0.008); this.nor.push(...k); this.col.push(l, l, l, GRAIN);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j, b = a + m + 1; if (s > 0) this.idx.push(a, a + 1, b, a + 1, b + 1, b); else this.idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
}
/** Pietra scolpita: chiara dove sporge, scura negli incavi, con le colature della pioggia e qualche macchia di lichene. */
function stone(c: Cast): Cast {
  for (let i = 0, q = 0; i < c.pos.length; i += 3, q += 4) {
    const x = c.pos[i], y = c.pos[i + 1], z = c.pos[i + 2], l = Math.min(1, 0.3 * c.col[q] + 0.59 * c.col[q + 1] + 0.11 * c.col[q + 2]), up = c.nor[i + 1];
    const run = 0.5 + 0.5 * Math.sin(x * 38 + 2 * Math.sin(z * 31) + Math.sin(y * 5)), spot = 0.5 + 0.28 * Math.sin(x * 9 + 2.3 * Math.sin(y * 6 + z * 5)) + 0.22 * Math.sin(y * 17 + 1.9 * Math.sin(x * 13 - z * 11));
    const k = (0.5 + 0.5 * Math.sqrt(l)) * (1 - 0.13 * run * Math.max(0, 1 - Math.abs(up))) * (0.94 + 0.12 * spot), g = Math.max(0, spot - 0.72) * (0.6 + 0.6 * Math.max(0, up));
    c.col[q] = 0.74 * k * (1 - 0.5 * g); c.col[q + 1] = 0.715 * k * (1 - 0.2 * g); c.col[q + 2] = 0.66 * k * (1 - 0.6 * g); c.col[q + 3] = GRAIN;
  }
  return c;
}
/** Dove sta il pugno alzato, in unità del personaggio: lì comincia il Graal. */
const HIP = hipX(1), SIDE = shoulderX(1), SHOULDER: V3 = [SIDE, RIG.shoulder, 0], RAISE: [V3, V3] = [[0.62, 0.62, 0.12], [0.16, 1, 0.1]], REACH = 1.06;

export function sculptHero(): Cast {
  const c = new Cast(), piece = (n: PartName) => sculpt(n, BODY, OUTFIT, false, false);
  c.put(grail(), new Cast().arm(() => new Soft(), 'R', SHOULDER, ...RAISE, REACH));
  // un piede sullo scoglio, l'altro ben piantato
  const step = 0.88, knee: V3 = [-HIP, RIG.hip - Math.cos(step) * KNEE, Math.sin(step) * KNEE];
  c.put(piece('legR'), [HIP, RIG.hip, -0.01], 0, 0.16); c.put(piece('shinR'), [HIP, RIG.hip - KNEE, -0.01], 0, 0.3);
  c.put(piece('legL'), [-HIP, RIG.hip, 0], -step, -0.12); c.put(piece('shinL'), knee, 0.05, -0.2);
  c.put(piece('body'), [0, 0, 0]);
  const head = new Soft(4), face = looks(BODY); drawFace(head, { ...face, hat: true, line: 0.335 }); neck(head, face.skin); drawHat(head, 'ranger', 0x8a6a48); head.shade(); measure('head', head);
  c.put(head, [0, RIG.neck, 0], -0.2, 0.3, -0.05);
  c.arm(piece, 'R', SHOULDER, ...RAISE, REACH);
  // la sinistra sul manico della pala piantata
  const hand = c.arm(piece, 'L', [-SIDE, RIG.shoulder, 0], [-0.8, -0.5, 0.18], [-0.12, -1, 0.3], 1.05), g = new Soft(6), [x, y, z] = hand;
  g.of(Stuff.Metal).tube([[x - 0.055, y + 0.02, z], [x + 0.055, y + 0.02, z]], 0.02, 0xc9a070).tube([[x, y + 0.02, z], [x, 0.17, z + 0.03]], 0.0165, 0xc9a070);
  g.clay(new Clay().box(x, 0.09, z + 0.035, 0.15, 0.21, 0.022, 0.02).slice((X, Y) => Y + 0.02 - Math.abs(X - x) * 0.9, 0.01), 0xb9b0a0, 0.009).box(x, 0.19, z + 0.032, 0.16, 0.014, 0.036, 0xb9b0a0);
  // scoglio, con monete e un cofanetto aperto a metà
  g.clay(new Clay().ell(0, -0.05, 0.02, 0.42, 0.075, 0.36, 0.06).ell(-0.15, 0.02, 0.22, 0.17, 0.085, 0.17, 0.05).ell(0.24, -0.02, -0.12, 0.17, 0.09, 0.14, 0.05).ell(-0.34, 0, 0.06, 0.13, 0.07, 0.14, 0.05).slice((X, Y, Z) => (Math.hypot(X, Z) < 0.14 && X > 0 ? 0.002 : 0.105) - Y, 0.01).warp((X, Y, Z) => 0.007 * Math.sin(X * 31 + Y * 20) * Math.sin(Z * 27 + 1) + 0.003 * Math.sin(X * 80) * Math.sin(Z * 74)), 0x77706a, 0.012);
  g.push().tr(0.27, 0.03, 0.2).ry(0.5); g.box(0, 0.035, 0, 0.2, 0.09, 0.13, 0x8a6a48); for (const d of [-0.07, 0.07]) g.box(d, 0.035, 0, 0.018, 0.095, 0.138, 0xe0c890); g.push().tr(0, 0.08, -0.062).rx(-0.75); g.clay(new Clay().ell(0, 0, 0.062, 0.1, 0.05, 0.066).above(0, 0.004), 0x8a6a48, 0.009); g.pop().pop();
  g.shade(); c.put(g, [0, 0, 0]);
  // mantello mosso dal vento
  c.drape(44, 34, (u, v) => {
    const a = (u - 0.5) * 2, w = 0.15 + 0.27 * v ** 0.8, fold = Math.sin(u * 27 + v * 2.2) * (0.006 + 0.034 * v), gust = v * v;
    return [a * w - 0.16 * gust, 0.995 - 0.05 * a * a - 0.85 * v + 0.05 * gust * Math.sin(u * 5), -0.13 + 0.07 * a * a * (1 - v) - 0.05 * v - 0.17 * gust + fold - 0.03 * Math.sin(v * Math.PI)];
  }, (u, v) => 0.42 + 0.26 * Math.sin(u * 27 + v * 2.2 + Math.PI) * Math.min(1, v * 2));
  // il metal detector di traverso sulla schiena, con la piastra sopra la spalla sinistra
  const gear = detectorParts('grillo', Soft), from: V3 = [0.2, 0.44, -0.33], to: V3 = [-0.44, 1.5, -0.2], way: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  c.put(gear.shaft, from, -Math.atan2(way[1], Math.hypot(way[0], way[2])), Math.atan2(way[0], way[2]), 0, Math.hypot(...way)); c.put(gear.coil, to, Math.PI / 2 - 0.15, 0.12, 0.5);
  return stone(c);
}
/** Il calice, dritto, con la base nel pugno: gambo a nodi, coppa sbalzata con gemme e raggiera. */
function grail(): Soft {
  const g = new Soft(9), GOLD = 0xf0bd48, DEEP = 0xc98e2a, TAU = Math.PI * 2;
  g.of(Stuff.Metal).lathe([[0, -0.115], [0.088, -0.115], [0.092, -0.105], [0.08, -0.095], [0.045, -0.08], [0.022, -0.06], [0.019, 0.03], [0.026, 0.045], [0.02, 0.055]], GOLD);
  g.lathe([[0.02, 0.05], [0.04, 0.062], [0.047, 0.08], [0.04, 0.098], [0.02, 0.11], [0.018, 0.125], [0.03, 0.135], [0.075, 0.15], [0.112, 0.18], [0.13, 0.225], [0.134, 0.275], [0.142, 0.318], [0.147, 0.326], [0.142, 0.332], [0.131, 0.32], [0.122, 0.27], [0.112, 0.215], [0.08, 0.175], [0, 0.165]], GOLD, 48);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, c = Math.cos(a), s = Math.sin(a); g.tube([[c * 0.045, 0.142, s * 0.045], [c * 0.098, 0.164, s * 0.098], [c * 0.127, 0.205, s * 0.127]], 0.0075, DEEP); }
  g.lathe([[0.128, 0.236], [0.139, 0.24], [0.141, 0.282], [0.132, 0.286]], DEEP, 48);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a); g.of(Stuff.Gloss).sphere(c * 0.142, 0.261, s * 0.142, 0.016, 0.016, 0.016, i % 2 ? 0x1f7fd0 : 0xd0203a, 10, 7); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.of(Stuff.Gloss).sphere(Math.cos(a) * 0.046, 0.08, Math.sin(a) * 0.046, 0.009, 0.009, 0.009, 0x1fa06a, 8, 5); }
  // raggiera dietro la coppa
  g.of(Stuff.Metal).ring(0, 0.255, -0.03, 0.205, 0.014, GOLD, 24);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, r = i % 2 ? 0.275 : 0.34; if (Math.sin(a) < -0.8) continue; g.push().tr(Math.cos(a) * 0.21, 0.255 + Math.sin(a) * 0.21, -0.03).rz(a - Math.PI / 2).cyl(0, (r - 0.21) / 2, 0, 0.012, 0.002, r - 0.21, GOLD).pop(); }
  return g.shade(0.4);
}
