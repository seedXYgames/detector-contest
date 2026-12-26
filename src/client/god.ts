// Modalità god (\god e \gode in chat): puntatori sopra i pezzi sepolti e punti sulla carta, colorati per rarità. Solo per le prove.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { TARGETS as FINDS, RARITIES, type Rarity } from '../shared/catalog';
import type { GodItem } from '../shared/protocol';
import { heightAt, type World } from '../shared/world';
import { el, icon } from './dom';
import { findArt } from './art';
import { Geo, writeMatrix } from './geo';
import { name, num, t } from './i18n';

export const RARITY_COLOR: Record<Rarity, string> = { junk: '#8b8f92', common: '#f4efe0', uncommon: '#43d17c', rare: '#3fa2ff', exceptional: '#c45cff', unique: '#ffc21f', lore: '#e8743b' };
/** Distanza (m) a cui si vede il puntatore e sua altezza: i pezzi rari si vedono da tutta la mappa. */
const LOOK: Record<Rarity, [number, number]> = { junk: [35, 0.7], common: [70, 1.1], uncommon: [130, 1.6], rare: [2000, 5], exceptional: [2000, 9], unique: [2000, 14], lore: [2000, 14] };
const MAX = 6000, LABELS = 10;

/** Quanti pezzi restano per rarità: lo vedono tutti; i colori servono anche da legenda in modalità god. */
export const rarityArt = (r: Rarity): string => findArt(FINDS.find(f => f.rarity === r)!.key);
export const leftLegend = (n: number[]): HTMLElement => el('p', { class: 'godlegend' }, ...RARITIES.map((r, i) => el('span', {style: `--rarity:${RARITY_COLOR[r]}`}, icon(rarityArt(r), 'sample'), t(`r_${r}`), el('b', {}, num(n[i] ?? 0)))));

export class God {
  readonly items = new Map<string, GodItem>();
  readonly root = el('div', { class: 'godlabels' });
  on = false;
  private mesh: Mesh;
  private matrix = new Float32Array(MAX * 16);
  private color = new Float32Array(MAX * 4);
  private at = { x: 1e9, z: 1e9 };
  private near: GodItem[] = [];
  private tags = Array.from({ length: LABELS }, () => el('div', { class: 'godtag', hidden: true }));
  constructor(scene: Scene) {
    const g = new Geo(1), m = new StandardMaterial('god', scene);
    // punta sul terreno, stelo e rombo in alto: altezza unitaria
    g.jit = 0; g.cyl(0, 0.13, 0, 0, 0.055, 0.26, 0xffffff, 'y', 6); g.cyl(0, 0.5, 0, 0.018, 0.018, 0.6, 0xffffff, 'y', 4); g.cyl(0, 0.8, 0, 0, 0.09, 0.14, 0xffffff, 'y', 4); g.cyl(0, 0.93, 0, 0.09, 0, 0.13, 0xffffff, 'y', 4);
    m.disableLighting = true; m.emissiveColor.set(1, 1, 1); m.fogEnabled = false;
    this.mesh = g.build('god', scene, m);
    // si vedono anche attraverso alberi e colline
    this.mesh.renderingGroupId = 1; this.mesh.alwaysSelectAsActiveMesh = true; this.mesh.applyFog = false;
    this.mesh.thinInstanceSetBuffer('matrix', this.matrix, 16, false); this.mesh.thinInstanceSetBuffer('color', this.color, 4, false);
    this.mesh.setEnabled(false);
    this.root.append(...this.tags);
  }
  set(items: GodItem[] | null, one = false): void {
    // l'aggiornamento di un pezzo non riaccende mai la modalità spenta
    if (one && !this.on) return;
    if (!one) this.items.clear();
    if (items) for (const i of items) this.items.set(i[0], i);
    this.on = !!items;
    this.at.x = 1e9;
    this.mesh.setEnabled(this.on);
    for (const e of this.tags) e.hidden = true;
  }
  remove(id: string): void { this.items.delete(id); this.at.x = 1e9; }
  static rarity(i: GodItem): Rarity { return FINDS[i[1]].rarity; }

  update(w: World, x: number, z: number, hide: boolean, project: (x: number, y: number, z: number) => { x: number; y: number } | null): void {
    if (!this.on) return;
    this.root.hidden = hide; this.mesh.isVisible = !hide;
    if (Math.hypot(x - this.at.x, z - this.at.z) > 2) {
      this.at = { x, z };
      const rgb = Object.fromEntries(RARITIES.map((r) => [r, [1, 3, 5].map((k) => parseInt(RARITY_COLOR[r].slice(k, k + 2), 16) / 255)]));
      const close: [number, GodItem][] = [];
      let n = 0;
      for (const i of this.items.values()) {
        const r = God.rarity(i), [far, tall] = LOOK[r], d = Math.hypot(i[2] - x, i[3] - z);
        if (d > far || n >= MAX) continue;
        if (d < 14 && r !== 'junk') close.push([d, i]);
        // da lontano i puntatori rari si ingrossano, per restare leggibili
        const k = 1 + d / 90;
        writeMatrix(this.matrix, n * 16, i[2], heightAt(w, i[2], i[3]), i[3], 0, Math.max(1, tall / 2.5) * k, tall * Math.sqrt(k), Math.max(1, tall / 2.5) * k);
        this.color.set([...rgb[r], 1], n * 4);
        n++;
      }
      this.mesh.thinInstanceCount = n; this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('color');
      this.mesh.setEnabled(n > 0);
      this.near = close.sort((a, b) => a[0] - b[0]).slice(0, LABELS).map((c) => c[1]);
    }
    this.tags.forEach((e, k) => {
      const i = this.near[k], r = i && God.rarity(i), p = i && project(i[2], heightAt(w, i[2], i[3]) + LOOK[r][1] + 0.1, i[3]);
      e.hidden = !p;
      if (!p) return;
      const text = `${name(FINDS[i[1]].name)} · ${t(`r_${r}`)} · ${Math.round(i[4] * 100)} cm`;
      if (e.textContent !== text) { e.textContent = text; e.style.setProperty('--rc', RARITY_COLOR[r]); }
      e.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    });
  }
  /** Punti sulla carta: prima i comuni, sopra i più rari. */
  draw(g: CanvasRenderingContext2D, P: (x: number, z: number) => [number, number], zoom: number): void {
    if (!this.on) return;
    for (const r of RARITIES) {
      const s = { junk: 1, common: 1.4, uncommon: 2.2, rare: 4, exceptional: 6, unique: 8, lore: 8 }[r] * (r === 'junk' || r === 'common' || r === 'uncommon' ? zoom : 1);
      g.fillStyle = r === 'common' ? '#ffffff' : RARITY_COLOR[r]; g.strokeStyle = '#102a30'; g.lineWidth = 1.5;
      for (const i of this.items.values()) {
        if (God.rarity(i) !== r) continue;
        const [x, y] = P(i[2], i[3]);
        if (s < 3) { g.fillRect(x - s / 2, y - s / 2, s, s); continue; }
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - s * 0.7, y - s * 1.6); g.arc(x, y - s * 1.7, s * 0.75, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      }
    }
  }
}
