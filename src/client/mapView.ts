// Carta del mondo: terreno, boschi, acque, sentieri, luoghi, caddy e giocatori. I pezzi sepolti solo in modalità god.
// Alberi e massi non si segnano uno per uno: i puntini si scambiavano per reperti.
import { KEEPER_AT, DUNGEON, HALLS, PLACES, mineralAt, pathAt, shoreAt, STATION, type Box, type World } from '../shared/world';
import type { MarkerView, PlayerView, TreasureView } from '../shared/protocol';
import { el,icon } from './dom';
import { PINS } from './art';
import { MINE, remains, THEIRS } from './flags';
import type { God } from './god';
import { t } from './i18n';

interface Source { profile():{career?:{tutorial:number}}; party?():number[]; world(): World; players(): PlayerView[]; me(): { x: number; z: number; yaw: number }; caddies(): { x: number; z: number }[]; god: God; maps(): TreasureView[]; markers(): { list: MarkerView[]; me: number }; /** ora del server */ now(): number }
/** `span` = metà del lato corto della carta, che può essere larga quanto si vuole. */
/** Sfondo già disegnato: si rifà solo se cambia la mappa o ci si sposta parecchio. */
let base: { world: World; cx: number; cz: number; span: number; canvas: HTMLCanvasElement } | null = null;

let forest: { world: World; at: (x: number, z: number) => number } | null = null;
/** Quanto è fitto il bosco in un punto, 0..1: alberi contati per celle e sfumati. */
function canopy(w: World): (x: number, z: number) => number {
  const C = 9, m = Math.ceil(w.grid / C) + 2, n = m * 2 + 1, raw = new Float32Array(n * n), soft = new Float32Array(n * n);
  for (const o of w.trees) raw[(Math.round(o.z / C) + m) * n + Math.round(o.x / C) + m]++;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += raw[(j + b) * n + i + a] * (a && b ? 1 : a || b ? 2 : 4); soft[j * n + i] = s / 16; }
  return (x, z) => {
    const fx = x / C + m, fz = z / C + m, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j * n + i;
    const d = (soft[k] * (1 - a) + soft[k + 1] * a) * (1 - b) + (soft[k + n] * (1 - a) + soft[k + n + 1] * a) * b;
    return Math.max(0, Math.min(1, (d - 0.7) / 0.9));
  };
}
type Sign = 'cabin' | 'camp' | 'picnic' | 'caddy';
/** Segni dei luoghi: sagome color carta e inchiostro, diverse dai puntatori colorati della modalità god. */
function sign(g: CanvasRenderingContext2D, kind: Sign, a: number, b: number): void {
  g.fillStyle = '#fbf1d8'; g.strokeStyle = '#173f47'; g.lineWidth = 2; g.lineJoin = 'round';
  g.beginPath();
  if (kind === 'cabin') { g.moveTo(a - 8, b + 7); g.lineTo(a - 8, b - 1); g.lineTo(a, b - 9); g.lineTo(a + 8, b - 1); g.lineTo(a + 8, b + 7); g.closePath(); }
  else if (kind === 'camp') { g.moveTo(a - 9, b + 7); g.lineTo(a, b - 8); g.lineTo(a + 9, b + 7); g.closePath(); g.moveTo(a, b + 7); g.lineTo(a, b - 1); }
  else if (kind === 'picnic') { g.rect(a - 8, b - 5, 16, 4); g.rect(a - 6, b - 1, 3, 7); g.rect(a + 3, b - 1, 3, 7); }
  else { g.rect(a - 7, b - 8, 14, 3); g.rect(a - 8, b, 16, 5); g.moveTo(a - 5, b - 5); g.lineTo(a - 5, b); g.moveTo(a + 5, b - 5); g.lineTo(a + 5, b); }
  g.fill(); g.stroke();
  if (kind === 'caddy') { g.fillStyle = '#173f47'; for (const s of [-5, 5]) { g.beginPath(); g.arc(a + s, b + 6, 2.8, 0, 7); g.fill(); } }
}
function pennant(g: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#fbf1d8'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 18); g.stroke();
  g.beginPath(); g.moveTo(x, y - 19); g.lineTo(x + 14, y - 13.5); g.lineTo(x, y - 8); g.closePath(); g.lineWidth = 4; g.stroke(); g.fillStyle = color; g.fill();
  g.lineWidth = 2.5; g.strokeStyle = '#173f47'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 19); g.stroke();
}
/** Il «!» dice che il premio è pronto da ritirare. */
export function questMark(stage?:number) {
  return stage===7?'!':'';
}
/** Segno delle missioni sulla mappa: rimbalza sopra Ottone, all'emporio. */
export function questPin(go?: () => void) {
  return el('span',{class:'questPin'+(go?' live':''),hidden:true,on:go?{click:go}:{}},icon(PINS.quests));
}
export function mapLegend(): HTMLElement {
  return el('p', { class: 'maplegend' }, ...(['caddy', 'cabin', 'camp', 'picnic'] as Sign[]).map((k) => { const c = el('canvas', { width: 22, height: 22 }); sign(c.getContext('2d')!, k, 11, 11); return el('span', {}, c, t(k)); }),
    ...([[MINE, 'myMarker'], [THEIRS, 'otherMarkers']] as const).map(([color, k]) => { const c = el('canvas', { width: 22, height: 22 }); pennant(c.getContext('2d')!, 5, 21, color); return el('span', {}, c, t(k)); }));
}

export function terrain(...a: Parameters<typeof survey>): HTMLCanvasElement { const job = survey(...a); for (;;) { const r = job.next(); if (r.done) return r.value; } }
/** Disegna il terreno a strisce: chi ha fretta di rispondere al mouse ne fa una alla volta. */
function* survey(w: World, cx: number, cz: number, span: number, W: number, H: number): Generator<void, HTMLCanvasElement> {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!, img = g.createImageData(W, H), px = (2 * span) / Math.min(W, H), hw = (W * px) / 2, hh = (H * px) / 2, n = w.grid * 2 + 1;
  if (forest?.world !== w) forest = { world: w, at: canopy(w) };
  const woods = forest.at;
  for (let j = 0; j < H; j++) {
    if (j % 24 === 23) yield;
    for (let i = 0; i < W; i++) {
      const x = cx - hw + (i + 0.5) * px, z = cz + hh - (j + 0.5) * px, o = (j * W + i) * 4;
      if (Math.max(Math.abs(x), Math.abs(z)) > w.half) { img.data.set([32, 60, 66, 255], o); continue; }
      const k = (Math.round(z) + w.grid) * n + Math.round(x) + w.grid, h = w.heights[k];
      // luce da nord-ovest: le colline si leggono anche nella carta intera
      const light = 1 + Math.max(-0.2, Math.min(0.2, (h - w.heights[k - 2 + 2 * n] || 0) * 0.16));
      let q = mineralAt(w, x, z) > 0.46 ? [222, 176, 138] : [206, 210, 150];
      const wood = woods(x, z);
      if (wood > 0) q = q.map((v, c) => v + ([104, 142, 92][c] - v) * 0.62 * wood);
      if (pathAt(w, x, z) < Math.max(1.1, px * 0.8)) q = [250, 238, 208];
      if (shoreAt(w, x, z) < Math.min(0.8, px * 0.35)) q = [96, 160, 180];
      else q = q.map((v) => v * light);
      img.data.set([q[0], q[1], q[2], 255], o);
    }
  }
  g.putImageData(img, 0, 0);
  const P = (x: number, z: number): [number, number] => [(x - cx + hw) / px, (cz + hh - z) / px], near = (x: number, z: number) => Math.abs(x - cx) < hw + 4 && Math.abs(z - cz) < hh + 4;
  g.strokeStyle = '#6b4427'; g.lineWidth = Math.max(4, 1.9 / px);
  for (const b of w.bridges) { const s = Math.sin(b.rot) * Math.max(b.half, px * 4), k = Math.cos(b.rot) * Math.max(b.half, px * 4); g.beginPath(); g.moveTo(...P(b.x - s, b.z - k)); g.lineTo(...P(b.x + s, b.z + k)); g.stroke(); }
  for (const s of w.sites) if (near(s.x, s.z)) sign(g, s.kind, ...P(s.x, s.z));
  if (!w.arena) {
    const house = (q: Box, color: string) => { const [a, b] = P(q.x0, q.z1), [c1, d] = P(q.x1, q.z0); g.fillStyle = color; g.fillRect(a, b, c1 - a, d - b); };
    house(STATION, '#b5533a'); house(DUNGEON, '#5b5662'); house(HALLS[0], '#5d7a70'); house(HALLS[1], '#c9b98a'); house(HALLS[2], '#c9b98a');
  }
  return c;
}

/** Riquadro scelto con lo zoom: centro e metà del lato, in metri. */
export interface View { x: number; z: number; span: number }
type Sheet = View & { canvas: HTMLCanvasElement };
/** Carta grande: tutta la mappa sotto, il dettaglio del riquadro sopra; mentre si muove si riusa ciò che c'è, poi il dettaglio si ridisegna a strisce. */
let atlas: { world: World; whole: Sheet; detail: Sheet | null; job: Generator<void, HTMLCanvasElement> | null; aim: View } | null = null;
const same = (a: View | null, b: View): boolean => !!a && Math.abs(a.span / b.span - 1) < 1e-3 && Math.hypot(a.x - b.x, a.z - b.z) < b.span * 1e-3;
/** Tiene il riquadro dentro la mappa. */
export function hold(w: World, v: View): void { v.span = Math.max(28, Math.min(w.half, v.span)); const q = w.half - v.span; v.x = Math.max(-q, Math.min(q, v.x)); v.z = Math.max(-q, Math.min(q, v.z)); }
function unroll(g: CanvasRenderingContext2D, w: World, v: View, S: number): void {
  if (atlas?.world !== w) atlas = { world: w, whole: { x: 0, z: 0, span: w.half, canvas: terrain(w, 0, 0, w.half, S, S) }, detail: null, job: null, aim: { x: 0, z: 0, span: 0 } };
  const lay = (s: Sheet) => { const k = S / (2 * v.span), d = 2 * s.span * k; g.drawImage(s.canvas, (s.x - s.span - v.x) * k + S / 2, (v.z - s.z - s.span) * k + S / 2, d, d); };
  if (same(atlas.whole, v)) { lay(atlas.whole); return; }
  lay(atlas.whole); if (atlas.detail) lay(atlas.detail);
}
/** Porta avanti il dettaglio per qualche millesimo; dice se ce n'è uno nuovo, se sta lavorando o se è tutto a posto. */
export function refine(w: World, v: View, S: number): 'new' | 'work' | 'idle' {
  if (atlas?.world !== w || same(atlas.whole, v) || same(atlas.detail, v)) return 'idle';
  if (!atlas.job || !same(atlas.aim, v)) { atlas.aim = { ...v }; atlas.job = survey(w, v.x, v.z, v.span, S, S); }
  for (const t = performance.now(); performance.now() - t < 7;) { const r = atlas.job.next(); if (r.done) { atlas.detail = { ...atlas.aim, canvas: r.value }; atlas.job = null; return 'new'; } }
  return 'work';
}
/** `span` = metà del lato mostrato attorno al giocatore, 0 = tutta la mappa; oppure un riquadro qualsiasi, su una carta quadrata. */
export function drawMap(c: HTMLCanvasElement, h: Source, area: number | View, mini = false, pin?:HTMLElement): void {
  const view = typeof area === 'object' ? area : null, span = view ? (view.span < h.world().half ? view.span : 0) : area as number;
  const w = h.world(), me = h.me(), W = c.width, H = c.height, S = Math.min(W, H), g = c.getContext('2d')!, R = span || w.half;
  const keep = (v: number, side: number) => { const q = (R * side) / S; return span && q < w.half ? Math.max(-w.half + q, Math.min(w.half - q, v)) : 0; }, cx = view ? view.x : keep(me.x, W), cz = view ? view.z : keep(me.z, H);
  if (view) unroll(g, w, view, S);
  else if (!base || base.world !== w || base.span !== R || base.canvas.width !== W || base.canvas.height !== H || Math.hypot(base.cx - cx, base.cz - cz) > R * 0.2) base = { world: w, cx, cz, span: R, canvas: terrain(w, cx, cz, R, W, H) };
  const b = view ? { cx, cz } : base!, k = S / (2 * R), P = (x: number, z: number): [number, number] => [(x - b.cx) * k + W / 2, (b.cz - z) * k + H / 2];
  if (!view) g.drawImage(base!.canvas, 0, 0);
  for (const c of h.caddies()) {
    let [x, y] = P(c.x, c.z);
    // accanto a una baita o a un campeggio il segno si scosta, per leggerli entrambi
    const s = w.sites.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < 12);
    if (s) { const [a, b] = P(s.x, s.z), d = Math.hypot(x - a, y - b) || 1, k = Math.max(1, 21 / d); x = a + (x - a) * k; y = b + (y - b) * k; }
    if (x > -10 && y > -10 && x < W + 10 && y < H + 10) sign(g, 'caddy', x, y);
  }
  // cerchi di ricerca delle mappe del tesoro, mai il punto esatto
  const zone = (z: { x: number; z: number; r: number }, color: string, text: string) => {
    const [x, y] = P(z.x, z.z), r = Math.max(9, z.r * k);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = `${color}38`; g.fill();
    g.setLineDash([12, 7]); g.lineWidth = 4; g.strokeStyle = color; g.stroke(); g.setLineDash([]);
    g.font = '800 17px system-ui'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#fbf1d8'; g.strokeText(text, x, y - r - 8); g.fillStyle = color; g.fillText(text, x, y - r - 8); g.textAlign = 'start';
  };
  if (!w.arena) { for (const m of h.maps()) zone(m, '#5d2c80', t('mapZone')); }
  if (!w.arena) {
    const { list, me: mine } = h.markers(), taken: [number, number, number][] = [];
    g.font = '700 16px system-ui'; g.lineJoin = 'round';
    // i propri per ultimi, così restano sopra; le scritte che si coprirebbero si saltano
    const own = list.filter((m) => m.player === mine), others = list.filter((m) => m.player !== mine);
    for (const m of [...others, ...own]) { const [x, y] = P(m.x, m.z); if (x > -20 && y > -5 && x < W + 5 && y < H + 24) pennant(g, x, y, m.player === mine ? MINE : THEIRS); }
    if (!mini) for (const m of [...own, ...others]) {
      const [x, y] = P(m.x, m.z), text = t('markerOf', { n: m.name }) + (m.player === mine ? ` · ${remains(m.until - h.now())}` : ''), wide = g.measureText(text).width;
      if (x < 0 || y < 0 || x > W || y > H || taken.some(([a, b, l]) => Math.abs(b - y) < 17 && x < a + l + 8 && a < x + wide + 8)) continue;
      taken.push([x, y, wide]);
      g.lineWidth = 4; g.strokeStyle = '#fbf1d8'; g.strokeText(text, x + 18, y - 8); g.fillStyle = m.player === mine ? '#a83f12' : '#8c1f5b'; g.fillText(text, x + 18, y - 8);
    }
  }
  if (!mini) h.god.draw(g, P, span || w.arena ? 2.6 : 1);
  g.lineWidth = 4; g.font = '700 17px system-ui'; g.strokeStyle = '#fbf1d8';
  for (const p of h.players()) {
    const [x, y] = P(p.x, p.z);
    if (x < 0 || y < 0 || x > W || y > H) continue;
    g.fillStyle = !w.arena && h.party?.().includes(p.id) ? '#94da32' : p.side === undefined ? '#2f7f86' : p.side ? '#8c3b8f' : '#2f7f86'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.stroke();
    if (mini) continue;
    g.strokeText(p.name, x + 11, y + 6); g.fillStyle = '#173f47'; g.fillText(p.name, x + 11, y + 6);
  }
  if (!w.arena && span) {
    g.save();
    for (const id of ['warehouse', 'museum'] as const) {
      const [x, y] = P(PLACES[id].x, PLACES[id].z), side = id === 'museum' ? 1 : -1;
      g.fillStyle = side < 0 ? '#20565d' : '#573860';
      g.strokeStyle = '#fff3cb'; g.lineWidth = 3;
      g.fillRect(x-7,y-7,14,14); g.strokeRect(x-7,y-7,14,14);
      if (!mini) {
        g.textAlign = side > 0 ? 'left' : 'right';
        g.strokeText(t(id), x+side*13, y+5); g.fillText(t(id), x+side*13, y+5);
      }
    }
    g.restore();
  }
  const [x, y] = P(me.x, me.z);
  g.save(); g.translate(x, y); g.rotate(me.yaw); g.fillStyle = '#e0642c'; g.strokeStyle = '#fff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
  if(pin) {
    const stage=h.profile()?.career?.tutorial;
    const dest=KEEPER_AT.tools;
    let [a,b]=P(dest.x,dest.z);
    const away=a<0 || b<0 || a>W || b>H;
    pin.hidden=w.arena || stage===undefined || (away && stage===8);
    // fuori dal riquadro resta sul bordo, dalla parte giusta
    if(away){const o=W*0.13,q=Math.max(Math.abs(a-W/2)/(W/2-o),Math.abs(b-H/2)/(H/2-o));a=W/2+(a-W/2)/q;b=H/2+(b-H/2)/q;}
    pin.classList.toggle('away',away);
    if(!pin.hidden){
      const mark=questMark(stage);
      if(pin.dataset.mark!==mark)pin.dataset.mark=mark;
      pin.title='Ottone · '+t(stage===8?'quests':'firstSignal');
      pin.style.left=(100*a/W)+'%';
      pin.style.top=(100*b/H)+'%';
      pin.classList.toggle('below',!away && b<H*0.25);
    }
  }
  if (mini) return;
  // scala: quanto misura un tratto della carta
  const len = R > 400 ? 200 : R > 100 ? 50 : R > 45 ? 20 : 10;
  g.fillStyle = '#173f47'; g.fillRect(18, H - 24, len * k, 5); g.lineWidth = 4; g.strokeStyle = '#fbf1d8'; g.strokeText(`${len} m`, 18, H - 32); g.fillText(`${len} m`, 18, H - 32);
}

/** Cartina ferma con una bandierina: dove è stato trovato un pezzo. `span` 0 = tutta la mappa. */
export function drawSpot(c: HTMLCanvasElement, w: World, x: number, z: number, span: number): void {
  const R = span || w.half, W = c.width, H = c.height, g = c.getContext('2d')!, k = Math.min(W, H) / (2 * R), hold = (v: number, side: number) => { const q = side / 2 / k; return q < w.half ? Math.max(-w.half + q, Math.min(w.half - q, v)) : 0; }, cx = hold(x, W), cz = hold(z, H);
  g.drawImage(terrain(w, cx, cz, R, W, H), 0, 0);
  const a = (x - cx) * k + W / 2, b = (cz - z) * k + H / 2;
  g.fillStyle = '#e0642c33'; g.strokeStyle = '#e0642c'; g.lineWidth = 3; g.beginPath(); g.arc(a, b, 17, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = '#173f47'; g.lineWidth = 4; g.beginPath(); g.moveTo(a, b); g.lineTo(a, b - 34); g.stroke(); g.fillStyle = '#e0642c'; g.beginPath(); g.moveTo(a, b - 36); g.lineTo(a + 24, b - 28); g.lineTo(a, b - 20); g.closePath(); g.fill(); g.lineWidth = 2; g.stroke();
}
