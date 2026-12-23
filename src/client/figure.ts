// Cercatori buffi: due teste e mezzo di altezza, stivali enormi, cuffie vistose. Tutto procedurale.
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { DETECTORS, HAIRS, SKINS, WEAR_BY_KEY, WEAR_COLORS, type Body, type Outfit } from '../shared/catalog';
import type { Tool } from '../shared/protocol';
import { Geo, mixHex } from './geo';

const hex = (s: string): number => parseInt(s.slice(1), 16);
const GOLD = 0xe0b64a;

export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private parts: Partial<Record<'body' | 'head' | 'legL' | 'legR' | 'armL' | 'armR', Mesh>> = {};
  private shaft!: Mesh; private coil!: Mesh; private spade!: Mesh; private pin!: Mesh;
  private phase = 0;
  private digT = 1;
  private cheerT = 9;
  private look = '';
  private detector = '';

  constructor(private scene: Scene, private mat: Material, private onMesh: (m: Mesh) => void) {
    this.root = new TransformNode('figure', scene);
  }

  dress(body: Body, outfit: Outfit, detector: string): void {
    const look = JSON.stringify([body, outfit]);
    if (look !== this.look) { this.look = look; this.buildBody(body, outfit); }
    if (detector !== this.detector) { this.detector = detector; this.buildTools(detector); }
  }

  private part(name: keyof Figure['parts'], g: Geo, x: number, y: number, z: number): void {
    this.parts[name]?.dispose();
    const m = g.build(name, this.scene, this.mat, this.root);
    m.position.set(x, y, z); m.receiveShadows = true;
    this.parts[name] = m; this.meshes.push(m); this.onMesh(m);
  }

  private buildBody(b: Body, o: Outfit): void {
    const skin = hex(SKINS[b.skin]), hair = hex(HAIRS[b.hair]);
    const col = (s: keyof Outfit, d: number) => (o[s] ? hex(WEAR_COLORS[o[s]!.color]) : d);
    const style = (s: keyof Outfit) => (o[s] ? WEAR_BY_KEY.get(o[s]!.key)?.style ?? '' : '');
    const top = col('top', 0xd9812e), legs = col('legs', 0x3d4a6b), boots = col('boots', 0x2f7f86), wide = 1 + (b.build - 1) * 0.13;
    const dark = (c: number, k = 0.25) => mixHex(c, 0x1c140e, k), light = (c: number, k = 0.3) => mixHex(c, 0xfff4dd, k);

    for (const s of [-1, 1]) {
      const g = new Geo(5 + s); g.jit = 0.02;
      g.cyl(0, -0.1, 0, 0.085, 0.1, 0.22, legs);
      if (style('legs') === 'pockets') g.box(s * 0.09, -0.08, 0, 0.05, 0.11, 0.13, dark(legs));
      g.cyl(0, -0.23, 0, 0.115, 0.125, 0.16, boots); g.sphere(0, -0.31, 0.055, 0.125, 0.09, 0.19, boots, 9, 6); g.box(0, -0.375, 0.05, 0.22, 0.035, 0.34, dark(boots, 0.5));
      g.cyl(0, -0.15, 0, 0.135, 0.135, 0.035, light(boots));
      if (style('boots') === 'laced') for (let i = 0; i < 3; i++) g.box(0, -0.2 - i * 0.04, 0.125 + i * 0.03, 0.13, 0.014, 0.02, 0xf0e2c4);
      this.part(s < 0 ? 'legL' : 'legR', g, s * 0.105 * wide, 0.39, 0);
      const a = new Geo(8 + s); a.jit = 0.02;
      a.beam([0, 0, 0], [s * 0.05, -0.2, 0.02], 0.1, top); a.sphere(0, 0, 0, 0.075, 0.075, 0.075, top); a.cyl(s * 0.05, -0.21, 0.02, 0.065, 0.06, 0.05, light(top));
      a.sphere(s * 0.055, -0.27, 0.03, 0.062, 0.06, 0.062, skin); a.sphere(s * 0.02, -0.265, 0.07, 0.025, 0.035, 0.025, skin, 5, 4);
      this.part(s < 0 ? 'armL' : 'armR', a, s * 0.22 * wide, 0.7, 0);
    }

    const g = new Geo(2); g.jit = 0.02; g.segs = 12;
    g.push().sc(wide, 1, 1);
    g.sphere(0, 0.5, 0, 0.19, 0.16, 0.165, legs, 12, 7); g.sphere(0, 0.6, 0, 0.21, 0.2, 0.175, top, 12, 8);
    const kind = style('top');
    if (kind === 'tee') g.cyl(0, 0.62, 0, 0.213, 0.21, 0.035, light(top, 0.55));
    else {
      g.cyl(0, 0.46, 0, 0.215, 0.205, 0.13, top); g.cyl(0, 0.75, 0, 0.13, 0.1, 0.07, light(top)); g.box(0, 0.6, 0.175, 0.02, 0.26, 0.02, light(top, 0.5));
      for (const s of [-1, 1]) g.box(s * 0.11, 0.52, 0.165, 0.09, 0.07, 0.03, dark(top));
      if (kind === 'swallows') {
        g.cyl(0, 0.4, 0, 0.218, 0.218, 0.025, GOLD);
        for (const [x, y] of [[-0.12, 0.62], [0.12, 0.66], [0, 0.5]]) { g.tri([x - 0.07, y + 0.05, 0.2], [x, y, 0.21], [x - 0.01, y + 0.03, 0.21], GOLD, [0, 0, 1]); g.tri([x + 0.07, y + 0.05, 0.2], [x, y, 0.21], [x + 0.01, y + 0.03, 0.21], GOLD, [0, 0, 1]); }
      }
    }
    if (o.patch) { g.push().tr(-0.1, 0.67, 0.17).rx(-0.15); g.cyl(0, 0, 0, 0.055, 0.055, 0.025, col('patch', GOLD), 'z'); g.cyl(0, 0, 0.012, 0.032, 0.032, 0.02, GOLD, 'z'); g.pop(); }
    g.pop();
    // zaino gonfio con coperta arrotolata
    g.sphere(0, 0.6, -0.24, 0.17, 0.2, 0.13, 0x8a6a3c, 10, 7); g.box(0, 0.68, -0.33, 0.24, 0.16, 0.06, 0x6d5230); g.box(0, 0.62, -0.365, 0.05, 0.07, 0.02, GOLD); g.cyl(0, 0.84, -0.22, 0.065, 0.065, 0.36, 0x2f7f86, 'x');
    for (const s of [-1, 1]) g.beam([s * 0.12, 0.74, 0.1], [s * 0.14, 0.5, 0.15], 0.035, 0x6d5230);
    if (kind === 'swallows') for (const s of [-1, 1]) g.tri([s * 0.2, 0.72, -0.4], [0, 0.6, -0.41], [s * 0.03, 0.69, -0.41], GOLD, [0, 0, -1]);
    this.part('body', g, 0, 0, 0);

    const h = new Geo(4); h.jit = 0.015;
    h.sphere(0, 0.21, 0, 0.255, 0.24, 0.235, skin, 14, 10);
    for (const s of [-1, 1]) {
      h.sphere(s * 0.085, 0.22, 0.208, 0.026, 0.036, 0.02, 0x2a1c14, 8, 6); h.sphere(s * 0.079, 0.233, 0.224, 0.009, 0.011, 0.008, 0xffffff, 5, 4);
      h.sphere(s * 0.145, 0.15, 0.17, 0.045, 0.033, 0.03, mixHex(skin, 0xe0604a, 0.4), 8, 5); h.box(s * 0.085, 0.283, 0.206, 0.06, 0.014, 0.02, dark(hair, 0.2));
    }
    h.sphere(0, 0.175, 0.235, 0.03, 0.026, 0.03, mixHex(skin, 0xe0604a, 0.22), 8, 6); h.box(0, 0.112, 0.213, 0.075, 0.013, 0.014, 0x8c3b3b);
    h.sphere(0, 0.29, -0.045, 0.262, 0.2, 0.235, hair, 12, 8);
    const hat = style('hat'), hc = col('hat', 0xd9812e);
    h.segs = 14;
    if (hat === 'beanie') { h.sphere(0, 0.33, -0.01, 0.268, 0.2, 0.25, hc, 13, 8); h.cyl(0, 0.33, 0, 0.27, 0.262, 0.075, light(hc)); h.sphere(0, 0.56, -0.02, 0.065, 0.065, 0.065, light(hc, 0.6)); }
    if (hat === 'cap') { h.sphere(0, 0.33, -0.01, 0.268, 0.18, 0.25, hc, 13, 8); h.push().tr(0, 0.35, 0.25).sc(1, 0.12, 0.9); h.sphere(0, 0, 0, 0.18, 0.18, 0.18, dark(hc), 10, 6); h.pop(); }
    if (hat === 'brim' || hat === 'gilded') {
      h.cyl(0, 0.36, 0, 0.42, 0.4, 0.03, hc); h.cyl(0, 0.46, 0, 0.255, 0.2, 0.2, hc); h.cyl(0, 0.4, 0, 0.262, 0.255, 0.05, hat === 'gilded' ? GOLD : dark(hc, 0.4));
      if (hat === 'gilded') { h.cyl(0, 0.375, 0, 0.425, 0.42, 0.012, GOLD); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; h.sphere(Math.cos(a) * 0.23, 0.49, Math.sin(a) * 0.23, 0.02, 0.03, 0.02, GOLD, 5, 4); } }
    }
    // cuffie
    for (const s of [-1, 1]) { h.cyl(s * 0.265, 0.2, 0, 0.1, 0.1, 0.075, 0x24343a, 'x'); h.cyl(s * 0.31, 0.2, 0, 0.07, 0.06, 0.03, 0xd9812e, 'x'); }
    h.ring(0, 0.22, 0, 0.3, 0.035, 0x24343a, 12, 0.05, Math.PI - 0.05);
    this.part('head', h, 0, 0.77, 0);
  }

  private buildTools(key: string): void {
    for (const m of [this.shaft, this.coil, this.spade, this.pin]) m?.dispose();
    const c = hex((DETECTORS.find((d) => d.key === key) ?? DETECTORS[0]).color);
    const make = (name: string, g: Geo) => { const m = g.build(name, this.scene, this.mat); this.meshes.push(m); this.onMesh(m); m.receiveShadows = true; m.setEnabled(false); return m; };
    // asta lunga 1 lungo z: si scala tra mano e piastra
    const a = new Geo(1); a.box(0, 0, 0.5, 0.028, 0.028, 1, 0x24343a); a.box(0, 0, 0.16, 0.042, 0.042, 0.22, c); a.box(0, 0.065, 0.1, 0.09, 0.075, 0.11, 0x24343a); a.box(0, 0.07, 0.04, 0.07, 0.05, 0.012, 0x9fe0c8);
    this.shaft = make('shaft', a);
    const r = new Geo(1); r.segs = 16;
    for (let i = 0; i < 16; i++) { const p = (i / 16) * 6.283, q = ((i + 1) / 16) * 6.283; r.beam([Math.cos(p) * 0.15, 0, Math.sin(p) * 0.15], [Math.cos(q) * 0.15, 0, Math.sin(q) * 0.15], 0.034, 0x24343a, 0.026); }
    r.box(0, 0, 0, 0.29, 0.02, 0.035, c); r.box(0, 0, 0, 0.035, 0.02, 0.29, c); r.cyl(0, 0.022, 0, 0.032, 0.026, 0.04, c);
    this.coil = make('coil', r);
    const s = new Geo(1); s.beam([0, 0, 0], [0, 0, 0.42], 0.035, 0x8a5f3c); s.box(0, 0, -0.02, 0.13, 0.03, 0.03, 0x24343a); s.push().rx(Math.PI / 2); s.frustum(0, 0, 0.4, 0.13, 0.02, 0.6, 0.09, 0.015, 0xb9c0c2); s.pop();
    this.spade = make('spade', s);
    const p = new Geo(1); p.cyl(0, 0, 0.08, 0.03, 0.026, 0.16, 0xd9812e, 'z'); p.cyl(0, 0, 0.21, 0.02, 0.01, 0.12, 0x24343a, 'z');
    this.pin = make('pin', p);
  }

  dig(): void { this.digT = 0; }
  cheer(): void { this.cheerT = 0; }

  /** Posa e strumenti: `target` è dove punta lo strumento, in coordinate mondo. */
  /** Troppo lontano per vederlo: non si disegna. */
  hide(): void { if (this.root.isEnabled()) { this.root.setEnabled(false); for (const m of [this.shaft, this.coil, this.spade, this.pin]) m.setEnabled(false); } }
  pose(dt: number, x: number, y: number, z: number, yaw: number, speed: number, tool: Tool, target: Vector3 | null, seated = false): void {
    if (!this.root.isEnabled()) this.root.setEnabled(true);
    this.root.position.set(x, y, z); this.root.rotation.y = yaw;
    if (seated) { target = null; speed = 0; }
    this.phase += dt * (4 + speed * 3.2);
    this.digT = Math.min(1, this.digT + dt * 2.8); this.cheerT += dt;
    const k = Math.min(1, speed / 1.2), sw = Math.sin(this.phase) * 0.7 * k, idle = Math.sin(this.phase * 0.5) * 0.008;
    const p = this.parts;
    if (!p.body) return;
    p.legL!.rotation.x = seated ? -1.35 : sw; p.legR!.rotation.x = seated ? -1.35 : -sw;
    const bob = Math.abs(Math.cos(this.phase)) * 0.03 * k + idle, cheer = this.cheerT < 1.6 ? Math.abs(Math.sin(this.cheerT * 7)) * 0.12 : 0;
    this.root.position.y += cheer;
    p.body.position.y = bob; p.head!.position.y = 0.77 + bob * 1.2;
    p.head!.rotation.x = tool === 'detector' && !cheer ? 0.12 : target ? 0.25 : 0; if (seated) p.head!.rotation.x = 0; p.head!.rotation.z = Math.sin(this.phase * 0.5) * 0.03;
    p.armL!.rotation.x = cheer ? -2.6 : seated ? -1.2 : -sw * 0.8; p.armR!.rotation.x = cheer ? -2.6 : seated ? -1.2 : -1.1;
    for (const m of [this.shaft, this.coil, this.spade, this.pin]) m.setEnabled(false);
    if (!target || cheer) return;
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = 0.27, hz = 0.24;
    const hand = new Vector3(x + hx * c + hz * s, y + 0.6 + bob, z - hx * s + hz * c);
    if (tool === 'detector') {
      this.shaft.setEnabled(true); this.coil.setEnabled(true);
      const tip = target.add(new Vector3(0, 0.05, 0));
      this.shaft.position.copyFrom(hand); this.shaft.lookAt(tip); this.shaft.scaling.z = Vector3.Distance(hand, tip);
      this.coil.position.copyFrom(tip); this.coil.rotation.y = yaw;
    } else {
      const m = tool === 'digger' ? this.spade : this.pin, len = tool === 'digger' ? 0.6 : 0.27;
      m.setEnabled(true);
      const back = target.subtract(hand).normalize();
      const reach = tool === 'digger' ? Math.sin(Math.min(1, this.digT) * Math.PI) : 1;
      const tip = Vector3.Lerp(hand.add(back.scale(len)), target, this.digT < 1 || tool === 'pinpointer' ? reach : 0);
      m.position.copyFrom(tip.subtract(back.scale(len))); m.lookAt(tip);
    }
  }
  setVisible(v: boolean): void { this.root.setEnabled(v); if (!v) for (const m of [this.shaft, this.coil, this.spade, this.pin]) m?.setEnabled(false); }
  dispose(): void { for (const m of this.meshes) m.dispose(); this.root.dispose(); }
}
