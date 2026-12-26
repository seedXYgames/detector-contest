// Muri che fermano le torce. Per ogni fascio acceso si guarda, in tutte le direzioni, qual è il primo muro: il risultato sta in
// una piccola immagine che i materiali leggono, così un edificio copre la luce in ogni qualità grafica. Porte e finestre la lasciano passare.
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { ARCH, type Box, doorOf, DUNGEON, MUSEUM, STATION, TOWERS, WAREHOUSE, WING, type World } from '../shared/world';

/** Direzioni attorno a ogni torcia. */
const N = 1024, ROWS = 4;
type Spot = { x: number; y: number; z: number };
/** Apertura in un muro: centro, larghezza, quote. */
type Gap = [c: number, w: number, y0: number, y1: number];
/** Mezzeria di un muro: `at` sull'asse `axis` (0 = x, 1 = z), da `a` a `b` sull'altro. `y0`-`y1` è la parte aperta, se c'è. */
interface Wall { axis: 0 | 1; at: number; a: number; b: number; top: number; peak: number; mid: number; half: number; open: boolean; y0: number; y1: number; home: Box | null }

const T = 0.15;
/** Muro con le sue aperture; con `peak` finisce a punta, come sotto un tetto a due falde. */
function wall(home: Box | null, axis: 0 | 1, at: number, a: number, b: number, top: number, gaps: Gap[] = [], peak = top): Wall[] {
  const list: Wall[] = [], put = (p: number, q: number, y0 = 0, y1 = 0) => { if (q - p > 0.01) list.push({ axis, at, a: p, b: q, top, peak, mid: (a + b) / 2, half: (b - a) / 2, open: y1 > y0, y0, y1, home }); };
  let k = a;
  for (const [c, w, y0, y1] of [...gaps].sort((p, q) => p[0] - q[0])) { put(k, c - w / 2); put(c - w / 2, c + w / 2, y0 || -99, y1); k = c + w / 2; }
  put(k, b);
  return list;
}
const mid = (b: Box): number => (b.x0 + b.x1) / 2;
/** Stesse misure dei muri disegnati in village.ts. */
const TOWN: Wall[] = (() => {
  const S = STATION, W = WAREHOUSE, M = MUSEUM, G = WING, D = DUNGEON, pair = (c: number, d: number, w: number, y0: number, y1: number): Gap[] => [-1, 1].map((s): Gap => [c + s * d, w, y0, y1]);
  return [
    ...wall(S, 1, S.z0 + T, S.x0 + T, S.x1 - T, 3.76, [[0, 5.2, 0, 2.78], ...[-7.2, -4.45, 4.45, 7.2].map((c): Gap => [c, 1.55, 1.05, 2.55])]),
    ...wall(S, 1, S.z1 - T, S.x0 + T, S.x1 - T, 3.76),
    ...[S.x0 + T, S.x1 - T].flatMap((x) => wall(S, 0, x, S.z0 + T, S.z1 - T, 3.76, [[15.75, 1.2, 1.35, 2.6]], 5.98)),
    ...wall(W, 1, W.z1 - T, W.x0 + T, W.x1 - T, 3.55, [[mid(W), doorOf(W) * 2, 0, 2.55], ...pair(mid(W), 2.42, 1, 1.15, 2.25)], 5.73),
    ...wall(W, 1, W.z0 + T, W.x0 + T, W.x1 - T, 3.55, [], 5.73),
    ...[W.x0 + T, W.x1 - T].flatMap((x) => wall(W, 0, x, W.z0 + T, W.z1 - T, 3.6, [[(W.z0 + W.z1) / 2, 1.2, 1.5, 2.5]])),
    ...wall(M, 1, M.z1 - T, M.x0 + T, M.x1 - T, 4.8, [[mid(M), doorOf(M) * 2, 0, 3.15], ...pair(mid(M), 3.85, 1.45, 1.2, 3.1)], 6.75),
    ...wall(M, 1, M.z0 + T, M.x0 + T, M.x1 - T, 4.8, [], 6.75),
    ...wall(M, 0, M.x0 + T, M.z0 + T, M.z1 - T, 4.8), ...wall(M, 0, M.x1 - T, M.z0 + T, M.z1 - T, 4.8, [[ARCH.z, ARCH.half * 2, 0, ARCH.h]]),
    ...wall(G, 1, G.z1 - T, G.x0 + T, G.x1 - T, 4.6, [[mid(G), doorOf(G) * 2, 0, 3.15], ...pair(mid(G), 2.72, 1.4, 1.2, 3)]),
    ...wall(G, 1, G.z0 + T, G.x0 - T, G.x1 - T, 4.6), ...wall(G, 0, G.x1 - T, G.z0 + T, G.z1 - T, 4.6), ...wall(G, 0, G.x0 + T, M.z1 - T, G.z1 - T, 4.6),
    // il Dungeon è pieno: basta il contorno, appena dentro la pietra
    ...[D.z0 + 0.2, D.z1 - 0.2].flatMap((z) => wall(null, 1, z, D.x0 + 0.2, D.x1 - 0.2, 4.9)), ...[D.x0 + 0.2, D.x1 - 0.2].flatMap((x) => wall(null, 0, x, D.z0 + 0.2, D.z1 - 0.2, 4.9)),
    ...TOWERS.flatMap(([x, z, r]) => [...wall(null, 0, x, z - r + 0.15, z + r - 0.15, 6.3), ...wall(null, 1, z, x - r + 0.15, x + r - 0.15, 6.3)]),
  ];
})();

const crest = (w: Wall, u: number): number => w.top + (w.peak - w.top) * Math.max(0, 1 - Math.abs(u - w.mid) / w.half);
const COS = Float32Array.from({ length: N }, (_, i) => Math.cos(((i + 0.5) / N - 0.5) * 2 * Math.PI)), SIN = Float32Array.from({ length: N }, (_, i) => Math.sin(((i + 0.5) / N - 0.5) * 2 * Math.PI));

// Per direzione due punti: [scarto del muro pieno, suo asse, cima, scarto dell'apertura], [asse dell'apertura, da, a, cima]. Scarto 0 = niente.
const data = new Float32Array(N * ROWS * 2 * 4), near = new Float32Array(N), nearOpen = new Float32Array(N);
const done = Array.from({ length: ROWS }, () => ({ x: NaN, z: NaN }));
let walls: Wall[] = [];
const textures = new WeakMap<Scene, RawTexture>();
let main: RawTexture | null = null;
const make = (scene: Scene, from: Float32Array): RawTexture => RawTexture.CreateRGBATexture(from, N, ROWS * 2, scene, false, false, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
/** L'immagine dei muri. Le scene dei ritratti non hanno muri: ne ricevono una vuota. */
export function wallTexture(scene: Scene): RawTexture {
  let t = textures.get(scene);
  if (!t) textures.set(scene, (t = make(scene, new Float32Array(data.length))));
  return t;
}

/** Muri della mappa: villaggio e baite. `scene` è quella del gioco. */
export function raiseWalls(world: World, scene: Scene): void {
  main = wallTexture(scene);
  walls = world.arena ? [] : [...TOWN];
  for (const s of world.sites) if (s.kind === 'cabin') {
    const turned = s.turn % 2 === 1, hx = turned ? 1.8 : 2.3, hz = turned ? 2.3 : 1.8, side = s.y + 2.6, peak = s.y + 4;
    for (const k of [-1, 1]) walls.push(...wall(null, 0, s.x + k * hx, s.z - hz, s.z + hz, side, [], turned ? side : peak), ...wall(null, 1, s.z + k * hz, s.x - hx, s.x + hx, side, [], turned ? peak : side));
  }
  for (const d of done) d.x = NaN;
}

function look(row: number, p: Spot): void {
  const o = row * 2 * N * 4, q = o + N * 4;
  data.fill(0, o, o + N * 8); near.fill(Infinity); nearOpen.fill(Infinity);
  for (const w of walls) {
    const off = w.at - (w.axis ? p.z : p.x), me = w.axis ? p.x : p.z;
    if (Math.abs(off) < 1e-3) continue;
    const angle = (u: number) => (w.axis ? Math.atan2(off, u - me) : Math.atan2(u - me, off));
    const s = angle(w.a); let e = angle(w.b) - s;
    if (e > Math.PI) e -= 2 * Math.PI; else if (e < -Math.PI) e += 2 * Math.PI;
    const from = (Math.min(s, s + e) / (2 * Math.PI) + 0.5) * N - 0.5, to = (Math.max(s, s + e) / (2 * Math.PI) + 0.5) * N - 0.5;
    // da dentro un edificio il soffitto chiude tutto
    const inside = !!w.home && p.x > w.home.x0 && p.x < w.home.x1 && p.z > w.home.z0 && p.z < w.home.z1, best = w.open ? nearOpen : near;
    for (let k = Math.ceil(from); k <= to; k++) {
      const i = ((k % N) + N) % N, t = off / (w.axis ? SIN[i] : COS[i]);
      if (!(t > 0) || t >= best[i]) continue;
      best[i] = t;
      const top = inside ? 999 : crest(w, me + t * (w.axis ? COS[i] : SIN[i])), a = o + i * 4, b = q + i * 4;
      if (w.open) { data[a + 3] = off; data[b] = w.axis; data[b + 1] = w.y0; data[b + 2] = w.y1; data[b + 3] = top; } else { data[a] = off; data[a + 1] = w.axis; data[a + 2] = top; }
    }
  }
}
/** Aggiorna i muri visti dalle torce accese; chi sta fermo non costa nulla. */
export function castWalls(beams: { p: Spot & { w: number } }[]): void {
  let fresh = false;
  beams.forEach(({ p }, i) => {
    const d = done[i];
    if (!(p.w > 0) || (Math.abs(d.x - p.x) < 0.002 && Math.abs(d.z - p.z) < 0.002)) return;
    look(i, p); d.x = p.x; d.z = p.z; fresh = true;
  });
  if (fresh) main?.update(data);
}

/** Primo muro fra `p` e `p + v`: frazione del percorso, 1 se la via è libera. */
function hit(p: Spot, vx: number, vy: number, vz: number): number {
  let best = 1;
  for (const w of walls) {
    const v = w.axis ? vz : vx, t = v ? (w.at - (w.axis ? p.z : p.x)) / v : -1;
    if (t <= 0 || t >= best) continue;
    const u = (w.axis ? p.x : p.z) + t * (w.axis ? vx : vz), y = p.y + vy * t;
    if (u >= w.a && u <= w.b && y < crest(w, u) && !(w.open && y > w.y0 && y < w.y1)) best = t;
  }
  return best;
}
/** Quanta strada fa il centro del fascio prima di un muro. */
export const reach = (p: Spot, d: Spot, far = 60): number => far * hit(p, d.x * far, d.y * far, d.z * far);
/** Contro un muro la torcia tesa in avanti sbucherebbe dall'altra parte: resta dal lato di chi la tiene. */
export function holdBack(body: { x: number; z: number }, p: Spot): void {
  const dx = p.x - body.x, dz = p.z - body.z, l = Math.hypot(dx, dz);
  if (l < 0.01) return;
  const slack = 0.2, k = (l + slack) / l, t = hit({ x: body.x, y: p.y, z: body.z }, dx * k, 0, dz * k);
  if (t < 1) { const s = Math.max(0, t * k - slack / l); p.x = body.x + dx * s; p.z = body.z + dz * s; }
}

/** `dcSee(torcia, punto, fila)`: 1 se la luce arriva, 0 se c'è un muro in mezzo. */
export const WALLS_GLSL = `
uniform highp sampler2D dcWall;
float dcRay(vec3 a,vec3 v,int i,int row){
  i=(i+${N})%${N};
  vec4 w=texelFetch(dcWall,ivec2(i,row*2),0),o=texelFetch(dcWall,ivec2(i,row*2+1),0);
  if(w.x!=0.0){float h=w.y>0.5?v.z:v.x;if(w.x*h>0.0&&abs(h)>abs(w.x)&&a.y+v.y*w.x/h<w.z)return 0.0;}
  if(w.w!=0.0){float h=o.x>0.5?v.z:v.x;if(w.w*h>0.0&&abs(h)>abs(w.w)){float y=a.y+v.y*w.w/h;if(y<o.w&&(y<o.y||y>o.z))return 0.0;}}
  return 1.0;
}
float dcSee(vec3 a,vec3 b,int row){
  vec3 v=b-a;
  if(abs(v.x)+abs(v.z)<0.001)return 1.0;
  float u=(atan(v.z,v.x)/6.28318531+0.5)*${N}.0-0.5,k=floor(u);
  return mix(dcRay(a,v,int(k),row),dcRay(a,v,int(k)+1,row),u-k);
}
`;
