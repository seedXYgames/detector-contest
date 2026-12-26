// Oggetti gettati a terra: i reperti con la loro forma, strumenti e caddy in un sacchetto; sopra, il nome nel colore della rarità.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { findType, isCaddy, toolRarity, TOOLS, type Rarity } from '../shared/catalog';
import { finish } from '../shared/finish';
import type { LitterView } from '../shared/protocol';
import { floorAt, type World } from '../shared/world';
import { el } from './dom';
import { Geo } from './geo';
import { RARITY_COLOR } from './god';
import { label as itemLabel } from './engraving';
import { name } from './i18n';
import { model } from './metalwork';

const FAR = 60, LABEL = 16, HURRY = 60_000;
const tool = (v: LitterView): boolean => v.level !== undefined;
const rarityOf = (v: LitterView): Rarity => (tool(v) ? toolRarity(v.type) : findType(v.type).rarity);
export const litterName = (v: LitterView): string => (tool(v) ? `${name(Object.values(TOOLS).flat().find((o) => o.key === v.type)!.name)} +${v.level}` : itemLabel(v.type, v.serial));

interface Piece { view: LitterView; mesh: Mesh | null; label: HTMLElement | null }
export class Litter {
  private all = new Map<number, Piece>();
  constructor(private scene: Scene, private mat: StandardMaterial, private labels: HTMLElement) {}
  set(list: LitterView[], whole: boolean): void { if (whole) this.clear(); for (const view of list) { this.remove(view.id); this.all.set(view.id, { view, mesh: null, label: null }); } }
  remove(id: number): void { const p = this.all.get(id); if (p) { this.hide(p); this.all.delete(id); } }
  clear(): void { for (const id of [...this.all.keys()]) this.remove(id); }
  near(x: number, z: number, r = 2): LitterView | null {
    let best: LitterView | null = null;
    for (const { view: v } of this.all.values()) { const d = Math.hypot(v.x - x, v.z - z); if (d < r) { best = v; r = d; } }
    return best;
  }
  private build(v: LitterView): Mesh {
    if (!tool(v) && !isCaddy(v.type)) {
      const { rgb, grade } = finish(v.type, v.serial), m = model(v.type, rgb, grade, v.mark).build('litter', this.scene, this.mat);
      m.scaling.setAll(0.2); m.rotation.set(-1.2, v.id * 2.4, 0); return m;
    }
    // sacchetto di tela legato in cima
    const g = new Geo(v.id), c = parseInt(RARITY_COLOR[rarityOf(v)].slice(1), 16);
    g.jit = 0.05; g.sphere(0, 0.1, 0, 0.15, 0.115, 0.13, 0xa9875a, 10, 7); g.cyl(0, 0.225, 0, 0.055, 0.035, 0.05, 0xa9875a, 'y', 9); g.cyl(0, 0.25, 0, 0.04, 0.075, 0.05, 0xb89868, 'y', 9);
    g.jit = 0;
    // il cordino gira attorno al collo
    g.cyl(0, 0.232, 0, 0.049, 0.049, 0.014, c, 'y', 12);
    const m = g.build('litter', this.scene, this.mat); m.rotation.y = v.id * 2.4; return m;
  }
  update(w: World, now: number, x: number, z: number, talk: boolean, project: (x: number, y: number, z: number) => { x: number; y: number } | null): void {
    for (const p of this.all.values()) {
      const v = p.view, d = Math.hypot(v.x - x, v.z - z), y = floorAt(w, v.x, v.z), left = v.until - now;
      if (d > FAR || left <= 0) { this.hide(p); continue; }
      if (!p.mesh) { p.mesh = this.build(v); p.mesh.position.set(v.x, y + (tool(v) || isCaddy(v.type) ? 0 : 0.03), v.z); p.mesh.isPickable = false; }
      const s = talk && d < LABEL ? project(v.x, y + 0.42, v.z) : null;
      if (!s) { if (p.label) p.label.style.display = 'none'; continue; }
      if (!p.label) { this.labels.append((p.label = el('div', { class: 'tagname litter' }))); p.label.style.color = RARITY_COLOR[rarityOf(v)]; }
      const text = litterName(v) + (left < HURRY ? ` · ${Math.ceil(left / 1000)} s` : '');
      if (p.label.textContent !== text) p.label.textContent = text;
      p.label.style.display = ''; p.label.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`; p.label.style.opacity = String(Math.min(1, 1.5 - d / LABEL));
    }
  }
  private hide(p: Piece): void { p.mesh?.dispose(); p.label?.remove(); p.mesh = p.label = null; }
}
