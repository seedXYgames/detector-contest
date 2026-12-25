// Animali del bosco (Wildfire Games, 0 A.D., CC BY-SA 3.0: vedi CREDITS.md): compaiono lontano e scappano dietro un riparo.
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { heightAt, shoreAt, solidGap, TreeIndex, type Vec2, type World } from '../shared/world';
import index from './assets/wild/wild.json';
import { named, Rig, RigPack, type RigInfo } from './rig';

/** Coniglio, volpe, cinghiale, cervo: nell'ordine di `kind`. */
const KINDS = ['rabbit', 'fox', 'boar', 'deer'] as const;
const PACK = new RigPack(named(import.meta.glob('./assets/wild/*.{webp,bin}', { query: '?url', import: 'default', eager: true })), 'wild.bin', (skin) => (skin.startsWith('fox') ? 1 : 1.3));
/** Metri percorsi in un giro completo della corsa e secondi di un giro da fermo. */
const STRIDE = [1.1, 1.9, 2.0, 4.2], REST = [5, 6, 4, 5];

function animal(kind: number, scene: Scene, onMesh: (m: Mesh) => void) {
  const body = new TransformNode('wildlife', scene);
  const a = { body, rig: null as Rig | null, kind, phase: 0, rest: 0, gait: 0, route: [] as Vec2[], running: false, age: 0, unseen: 0 };
  void PACK.data().then((data) => { a.rig = new Rig(scene, (index as unknown as Record<string, RigInfo>)[KINDS[kind]], PACK, data, body); a.rig.meshes.forEach(onMesh); }, (e) => console.warn('animali non caricati', e));
  body.setEnabled(false);
  return a;
}

function escapeRoute(w: World, trees: TreeIndex, start: Vec2, player: Vec2, kind: number): Vec2[] {
  const clearance = [0.2, 0.32, 0.45, 0.65][kind];
  const clear = (a: Vec2, b: Vec2) => {
    const n = Math.ceil(Math.hypot(b.x-a.x, b.z-a.z) / 0.4);
    for (let i=0; i<=n; i++) {
      const x=a.x+(b.x-a.x)*i/n, z=a.z+(b.z-a.z)*i/n;
      if (Math.max(Math.abs(x),Math.abs(z)) > w.half-1 || Math.hypot(x,z)<29 || shoreAt(w,x,z)<0.6 || solidGap(w,trees,x,z)<clearance) return false;
    }
    return true;
  };
  const away = Math.atan2(start.x-player.x, start.z-player.z);
  const candidates = trees.near(start.x,start.z,18).filter(t => {
    const dx=t.x-start.x, dz=t.z-start.z, d=Math.hypot(dx,dz);
    return d>7 && d<18 && dx*Math.sin(away)+dz*Math.cos(away)>d*0.4 && (kind<2 || (t.rock && t.s>1));
  });
  candidates.sort((a,b)=>Number(b.rock)-Number(a.rock));
  for (const t of candidates) {
    const angle=Math.atan2(t.x-player.x,t.z-player.z);
    const r=(t.rock?t.s:t.s*0.27)+clearance+0.38;
    for (const sign of [-1,1]) {
      const path: Vec2[]=[];
      for (let i=4;i>=0;i--) {
        const a=angle+sign*i*Math.PI/6;
        const next={x:t.x+r*Math.sin(a),z:t.z+r*Math.cos(a)};
        if (!clear(path.at(-1) ?? start,next)) break;
        path.push(next);
      }
      if (path.length===5) return path;
    }
  }
  return [];
}

export class Wildlife {
  private animals: ReturnType<typeof animal>[];
  private cooldown = 0;
  private world?: World;
  constructor(private scene: Scene, onMesh: (m: Mesh) => void) {
    this.animals = [0,0,1,1,2,3].map(k=>animal(k,scene,onMesh));
  }
  /** Animali in vista, per le orme. */
  each(f: (id: string, x: number, z: number) => void): void { this.animals.forEach((a, i) => { if (a.body.isEnabled()) f(`a${i}`, a.body.position.x, a.body.position.z); }); }
  /** Ne fa comparire uno davanti a chi lo chiama: resta lì finché non ci si avvicina. Falso se non c'è posto. */
  call(kind: number, w: World, trees: TreeIndex, x: number, z: number, yaw: number): boolean {
    const far = (b: { body: TransformNode }) => (b.body.isEnabled() ? 1 / (1 + Math.hypot(b.body.position.x - x, b.body.position.z - z)) : 0);
    const a = this.animals.filter((b) => b.kind === kind && b.rig).sort((b, c) => far(b) - far(c))[0];
    if (w.arena || !a) return false;
    const room = [0.2, 0.32, 0.45, 0.65][kind];
    for (let i = 0; i < 160; i++) {
      // prima al centro della vista e senza niente in mezzo, poi dove capita
      const turn = yaw + (Math.random() - 0.5) * (0.3 + i * 0.012), dist = 18.5 + Math.random() * 5, sx = Math.sin(turn), sz = Math.cos(turn), u = x + sx * dist, v = z + sz * dist;
      if (Math.hypot(u, v) < 31 || Math.max(Math.abs(u), Math.abs(v)) > w.half - 4 || shoreAt(w, u, v) < 0.6 || solidGap(w, trees, u, v) < room) continue;
      if (i < 110) { let free = true; for (let d = 2; d < dist && free; d += 0.7) free = solidGap(w, trees, x + sx * d, z + sz * d) > 0.15; if (!free) continue; }
      a.body.position.set(u, heightAt(w, u, v), v); a.body.rotation.y = turn + 1.57;
      a.phase = a.gait = a.age = a.unseen = 0; a.route = []; a.running = false; a.body.setEnabled(true);
      return true;
    }
    return false;
  }
  update(w: World, trees: TreeIndex, x: number, z: number, yaw: number, dt: number): void {
    if (this.world !== w) {
      this.world=w;
      this.cooldown=25+Math.random()*35;
      for (const a of this.animals) a.body.setEnabled(false);
    }
    if (w.arena || !this.scene.activeCamera) return;
    if (Math.hypot(x,z)>31) this.cooldown-=dt;
    if (this.cooldown<=0) {
      this.cooldown=45+Math.random()*75;
      const r=Math.random(), kind=r<0.56?0:r<0.92?1:r<0.98?2:3;
      const a=this.animals.find(b=>b.kind===kind && b.rig && !b.body.isEnabled());
      if (a) for (let i=0;i<12;i++) {
        const angle=yaw+(Math.random()-0.5)*1.6, dist=24+Math.random()*27;
        const u=x+Math.sin(angle)*dist,v=z+Math.cos(angle)*dist;
        if (Math.hypot(u,v)<32 || Math.max(Math.abs(u),Math.abs(v))>w.half-16) continue;
        const route=escapeRoute(w,trees,{x:u,z:v},{x,z},kind);
        if (!route.length) continue;
        a.body.position.set(u,heightAt(w,u,v),v);
        a.body.rotation.y=angle+1.57; a.phase=a.gait=0; a.rest=Math.random()*60;
        a.route=route; a.age=0; a.running=false; a.unseen=0;
        a.body.setEnabled(true); break;
      }
    }
    for (const a of this.animals) {
      if (!a.body.isEnabled()) continue;
      const p=a.body.position, dist=Math.hypot(p.x-x,p.z-z);
      a.age+=dt;
      a.unseen=this.scene.activeCamera.isInFrustum(a.rig!.body) ? 0 : a.unseen+dt;
      if (a.unseen>5 && dist>60) { a.body.setEnabled(false); continue; }
      this.pose(a, dt);
      if (!a.running) {
        if (a.route.length) {
          if (dist>20 && a.age<4+2*a.kind) continue;
        } else {
          if (dist>17 || a.age<1) continue;
          a.age=0;
          a.route=escapeRoute(w,trees,p,{x,z},a.kind);
          if (!a.route.length) continue;
        }
        a.running=true;
      }
      const target=a.route[0], dx=target.x-p.x, dz=target.z-p.z, d=Math.hypot(dx,dz);
      const step=Math.min(d,dt*[7,10,9,12][a.kind]);
      a.body.rotation.y=Math.atan2(dx,dz);
      p.x+=dx*step/d; p.z+=dz*step/d; a.phase+=step/STRIDE[a.kind];
      if (step===d) {
        a.route.shift();
        if (!a.route.length) { a.running=false; a.age=0; }
      }
      p.y=heightAt(w,p.x,p.z);
    }
  }
  /** Da fermo respira e si guarda attorno; in corsa il passo segue i metri percorsi. */
  private pose(a: ReturnType<typeof animal>, dt: number): void {
    const rig = a.rig!;
    a.gait += ((a.running ? 1 : 0) - a.gait) * (1 - Math.exp(-dt * 9));
    a.rest += (dt / REST[a.kind]) * rig.frames(0);
    rig.sample(0, a.rest);
    if (a.gait > 0.004) rig.sample(1, a.phase * rig.frames(1), a.gait);
    rig.apply();
  }
}
