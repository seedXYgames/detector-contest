// Marker comprati all'emporio: bandierine piantate nel mondo, con il nome di chi le ha messe.
// Nel mondo le vedono tutti; sulla mappa quelle altrui compaiono solo dopo averle viste piantate.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { MarkerView } from '../shared/protocol';
import { MARKER_LIFE } from '../shared/catalog';
import { heightAt, type World } from '../shared/world';
import { el } from './dom';
import { Geo } from './geo';
import { t } from './i18n';

export const MINE = '#e0642c', THEIRS = '#b8327a';
const TALL = 0.75, FAR = 90, LABEL = 28;

/** Tempo che resta a un marker: «1 h 58 min», poi i minuti, infine i secondi. */
export const remains = (ms: number): string => { const s = Math.max(0, Math.ceil(Math.min(ms, MARKER_LIFE) / 1000)), m = Math.ceil(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : s > 60 ? `${m} min` : `${s} s`; };
const KEY = 'detector-contest-flags';
function recall(): number[] { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } }

interface Planted { view: MarkerView; mesh: Mesh | null; label: HTMLElement | null }
export class Flags {
  private all = new Map<number, Planted>();
  constructor(private scene: Scene, private mat: StandardMaterial, private labels: HTMLElement) {}

  /** Marker altrui già visti da vicino: si ricordano anche riaprendo il gioco. */
  private seen = new Set<number>(recall());
  /** Ciò che si può segnare sulla mappa: i propri e quelli già visti nel mondo. */
  known(me: number): MarkerView[] { return [...this.all.values()].map((p) => p.view).filter((v) => v.player === me || this.seen.has(v.id)); }
  private keep(): void { try { localStorage.setItem(KEY, JSON.stringify([...this.seen])); } catch { /* memoria del browser non disponibile */ } }
  set(list: MarkerView[], whole: boolean): void {
    if (whole) { this.clear(); const ids = new Set(list.map((v) => v.id)); for (const id of this.seen) if (!ids.has(id)) this.seen.delete(id); this.keep(); }
    for (const view of list) { this.remove(view.id); this.all.set(view.id, { view, mesh: null, label: null }); }
  }
  remove(id: number): void { const p = this.all.get(id); if (p) { this.hide(p); this.all.delete(id); } }
  clear(): void { for (const id of [...this.all.keys()]) this.remove(id); }
  /** Il proprio marker a portata di mano. */
  near(player: number, x: number, z: number, r: number): MarkerView | null {
    let best: MarkerView | null = null;
    for (const { view: v } of this.all.values()) { const d = Math.hypot(v.x - x, v.z - z); if (v.player === player && d < r) { best = v; r = d; } }
    return best;
  }
  /** Si costruiscono solo le bandierine dei dintorni. */
  update(w: World, now: number, me: number, x: number, z: number, talk: boolean, project: (x: number, y: number, z: number) => { x: number; y: number } | null): void {
    for (const p of this.all.values()) {
      const v = p.view, d = Math.hypot(v.x - x, v.z - z);
      if (d > FAR) { this.hide(p); continue; }
      const y = heightAt(w, v.x, v.z);
      if (!p.mesh) {
        const g = new Geo(v.id), c = parseInt((v.player === me ? MINE : THEIRS).slice(1), 16), k = TALL * 0.32;
        g.beam([0, -0.12, 0], [0, TALL, 0], 0.018, 0xf0e2c4);
        for (const f of [1, -1]) g.tri([0, TALL, 0], [0, TALL - k, 0], [k * 1.3, TALL - k / 2, 0], c, [0, 0, f]);
        p.mesh = g.build('marker', this.scene, this.mat); p.mesh.position.set(v.x, y, v.z); p.mesh.isPickable = false;
      }
      const s = talk && d < LABEL ? project(v.x, y + TALL + 0.08, v.z) : null;
      if (s && v.player !== me && !this.seen.has(v.id) && s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight) { this.seen.add(v.id); this.keep(); }
      if (!s) { if (p.label) p.label.style.display = 'none'; continue; }
      if (!p.label) this.labels.append((p.label = el('div', { class: `tagname flag${v.player === me ? ' mine' : ''}` })));
      const text = t('markerOf', { n: v.name }) + (v.player === me ? ` · ${remains(v.until - now)}` : '');
      if (p.label.textContent !== text) p.label.textContent = text;
      p.label.style.display = ''; p.label.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`; p.label.style.opacity = String(Math.min(1, 1.4 - d / LABEL));
    }
  }
  private hide(p: Planted): void { p.mesh?.dispose(); p.label?.remove(); p.mesh = p.label = null; }
}
