// Carta del mondo: terreno, acque, sentieri, luoghi, giocatori e, in modalità god, i pezzi sepolti.
import { DUNGEON, HOUSES, mineralAt, pathAt, shoreAt, STATION, type Box, type World } from '../shared/world';
import type { PlayerView } from '../shared/protocol';
import type { God } from './god';

interface Source { world(): World; players(): PlayerView[]; me(): { x: number; z: number; yaw: number }; god: God }
/** Sfondo già disegnato: si rifà solo se cambia la mappa o ci si sposta parecchio. */
let base: { world: World; cx: number; cz: number; span: number; canvas: HTMLCanvasElement } | null = null;

function terrain(w: World, cx: number, cz: number, span: number, S: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, img = g.createImageData(S, S), px = (2 * span) / S, n = w.grid * 2 + 1;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = cx - span + (i + 0.5) * px, z = cz + span - (j + 0.5) * px, o = (j * S + i) * 4;
      if (Math.max(Math.abs(x), Math.abs(z)) > w.half) { img.data.set([32, 60, 66, 255], o); continue; }
      const k = (Math.round(z) + w.grid) * n + Math.round(x) + w.grid, h = w.heights[k];
      // luce da nord-ovest: le colline si leggono anche nella carta intera
      const light = 1 + Math.max(-0.2, Math.min(0.2, (h - w.heights[k - 2 + 2 * n] || 0) * 0.16));
      let q = mineralAt(w, x, z) > 0.46 ? [222, 176, 138] : [206, 210, 150];
      if (pathAt(w, x, z) < Math.max(1.1, px * 0.8)) q = [250, 238, 208];
      if (shoreAt(w, x, z) < Math.min(0.8, px * 0.35)) q = [96, 160, 180];
      else q = q.map((v) => v * light);
      img.data.set([q[0], q[1], q[2], 255], o);
    }
  g.putImageData(img, 0, 0);
  const P = (x: number, z: number): [number, number] => [(x - cx + span) / px, (cz + span - z) / px], near = (x: number, z: number) => Math.max(Math.abs(x - cx), Math.abs(z - cz)) < span + 4;
  const small = px > 0.8;
  g.fillStyle = small ? '#4f7a3f55' : '#4f7a3fb8';
  for (const o of w.trees) if (near(o.x, o.z)) { const [a, b] = P(o.x, o.z), r = (1.5 * o.s) / px; if (small) g.fillRect(a - r * 0.8, b - r * 0.8, r * 1.6, r * 1.6); else { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); } }
  g.fillStyle = '#8d8a80';
  if (!small) for (const o of w.rocks) if (near(o.x, o.z)) { g.beginPath(); g.arc(...P(o.x, o.z), Math.max(1.5, (0.8 * o.s) / px), 0, 7); g.fill(); }
  g.strokeStyle = '#6b4427'; g.lineWidth = Math.max(4, 1.9 / px);
  for (const b of w.bridges) { const s = Math.sin(b.rot) * Math.max(b.half, px * 4), k = Math.cos(b.rot) * Math.max(b.half, px * 4); g.beginPath(); g.moveTo(...P(b.x - s, b.z - k)); g.lineTo(...P(b.x + s, b.z + k)); g.stroke(); }
  g.lineWidth = 2; g.strokeStyle = '#173f47';
  for (const s of w.sites) {
    if (!near(s.x, s.z)) continue;
    const [a, b] = P(s.x, s.z);
    g.beginPath();
    if (s.kind === 'cabin') { g.fillStyle = '#b5533a'; g.moveTo(a - 8, b + 7); g.lineTo(a - 8, b - 1); g.lineTo(a, b - 9); g.lineTo(a + 8, b - 1); g.lineTo(a + 8, b + 7); }
    else if (s.kind === 'camp') { g.fillStyle = '#e0a93f'; g.moveTo(a - 9, b + 7); g.lineTo(a, b - 8); g.lineTo(a + 9, b + 7); }
    else { g.fillStyle = '#2f7f86'; g.rect(a - 7, b - 4, 14, 4); g.rect(a - 5, b, 3, 6); g.rect(a + 2, b, 3, 6); }
    g.closePath(); g.fill(); g.stroke();
  }
  if (!w.arena) {
    const house = (q: Box, color: string) => { const [a, b] = P(q.x0, q.z1), [c1, d] = P(q.x1, q.z0); g.fillStyle = color; g.fillRect(a, b, c1 - a, d - b); };
    house(STATION, '#b5533a'); house(DUNGEON, '#5b5662'); for (const h of HOUSES) house(h, '#c98a52');
  }
  return c;
}

/** `span` = metà del lato mostrato attorno al giocatore; 0 = tutta la mappa. */
export function drawMap(c: HTMLCanvasElement, h: Source, span: number): void {
  const w = h.world(), me = h.me(), S = c.width, g = c.getContext('2d')!, R = span || w.half;
  const keep = (v: number) => (span ? Math.max(-w.half + R, Math.min(w.half - R, v)) : 0), cx = keep(me.x), cz = keep(me.z);
  if (!base || base.world !== w || base.span !== R || base.canvas.width !== S || Math.hypot(base.cx - cx, base.cz - cz) > R * 0.2) base = { world: w, cx, cz, span: R, canvas: terrain(w, cx, cz, R, S) };
  const b = base, k = S / (2 * R), P = (x: number, z: number): [number, number] => [(x - b.cx + R) * k, (b.cz + R - z) * k];
  g.drawImage(b.canvas, 0, 0);
  h.god.draw(g, P, span || w.arena ? 2.6 : 1);
  g.lineWidth = 4; g.font = '700 17px system-ui'; g.strokeStyle = '#fbf1d8';
  for (const p of h.players()) {
    const [x, y] = P(p.x, p.z);
    if (x < 0 || y < 0 || x > S || y > S) continue;
    g.fillStyle = p.side === undefined ? '#2f7f86' : p.side ? '#8c3b8f' : '#2f7f86'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.stroke();
    g.strokeText(p.name, x + 11, y + 6); g.fillStyle = '#173f47'; g.fillText(p.name, x + 11, y + 6);
  }
  const [x, y] = P(me.x, me.z);
  g.save(); g.translate(x, y); g.rotate(me.yaw); g.fillStyle = '#e0642c'; g.strokeStyle = '#fff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
  // scala: quanto misura un tratto della carta
  const len = R > 400 ? 200 : R > 100 ? 50 : 20;
  g.fillStyle = '#173f47'; g.fillRect(18, S - 24, len * k, 5); g.lineWidth = 4; g.strokeStyle = '#fbf1d8'; g.strokeText(`${len} m`, 18, S - 32); g.fillText(`${len} m`, 18, S - 32);
}
