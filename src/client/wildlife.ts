import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { heightAt, shoreAt, solidGap, TreeIndex, type Vec2, type World } from '../shared/world';
import { Geo } from './geo';

function animal(kind: number, scene: Scene, mat: Material) {
  const rabbit = kind === 0, fox = kind === 1, elk = kind === 3;
  const fur = [0x977659,0xbf5523,0x523c31,0x694530][kind], dark = 0x30231d, cream = 0xf0dec2;
  const g = new Geo(34+kind), leg = [0.12,0.27,0.29,0.95][kind], y = leg + 0.14;
  const neck = elk ? 0.55 : rabbit ? 0.13 : fox ? 0.11 : 0;
  g.sphere(0,y,0,fox?0.16:0.21,fox?0.16:0.24,rabbit?0.28:0.43,fur,10,7);
  const z = rabbit ? 0.22 : 0.42, h = y + neck;
  if (elk) g.beam([0,y,0.26],[0,h,z],0.24,fur);
  g.sphere(0,h,z,0.155,0.165,0.19,fur);
  g.sphere(0,h-0.045,z+0.15,0.095,0.08,rabbit?0.07:0.155,fox?cream:fur);
  g.sphere(0,h-0.03,z+(rabbit?0.21:0.29),0.05,0.039,0.035,dark);
  for (const s of [-1,1]) {
    g.sphere(s*0.115,h+0.035,z+0.11,0.025,0.029,0.023,dark);
    g.cyl(s*0.093,h+(rabbit?0.25:0.17),z-0.04,0.07,0.015,rabbit?0.36:0.16,fur);
    if (elk) {
      g.beam([s*0.09,h+0.1,z],[s*0.52,h+0.32,z-0.1],0.052,cream);
      for (let i=0;i<3;i++) g.beam([s*(0.24+i*0.12),h+0.17+i*0.06,z-0.06],[s*(0.26+i*0.14),h+0.39+i*0.06,z],0.036,cream);
    }
    if (kind===2) g.beam([s*0.1,h-0.1,z+0.21],[s*0.135,h,z+0.26],0.03,cream);
  }
  if (fox) {
    g.beam([0,y,-0.27],[0,y+0.08,-0.83],0.17,fur);
    g.sphere(0,y+0.08,-0.84,0.078,0.08,0.13,cream);
  } else if (rabbit) g.sphere(0,y,-0.26,0.078,0.08,0.07,cream);
  const body=g.build('wildlife',scene,mat), legs:Mesh[]=[];
  for (const s of [-1,1]) for (const d of [-1,1]) {
    const l=new Geo(2);
    l.cyl(0,-leg/2,0,0.033,0.062,leg+0.045,dark);
    const m=l.build('leg',scene,mat,body);
    m.position.set(s*0.092,leg,d*(rabbit?0.13:0.23)); legs.push(m);
  }
  body.scaling.setAll([0.72,1,1.35,1.55][kind]);
  body.setEnabled(false);
  return {body,legs,kind,phase:0, route: [] as Vec2[], running:false, age:0, unseen:0};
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
  constructor(private scene: Scene, mat: Material) {
    this.animals = [0,0,1,1,2,3].map(k=>animal(k,scene,mat));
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
      const a=this.animals.find(b=>b.kind===kind && !b.body.isEnabled());
      if (a) for (let i=0;i<12;i++) {
        const angle=yaw+(Math.random()-0.5)*1.6, dist=24+Math.random()*27;
        const u=x+Math.sin(angle)*dist,v=z+Math.cos(angle)*dist;
        if (Math.hypot(u,v)<32 || Math.max(Math.abs(u),Math.abs(v))>w.half-16) continue;
        const route=escapeRoute(w,trees,{x:u,z:v},{x,z},kind);
        if (!route.length) continue;
        a.body.position.set(u,heightAt(w,u,v),v);
        a.body.rotation.y=angle+1.57;
        a.route=route; a.age=0; a.running=false; a.unseen=0;
        a.body.setEnabled(true); break;
      }
    }
    for (const a of this.animals) {
      if (!a.body.isEnabled()) continue;
      const p=a.body.position, dist=Math.hypot(p.x-x,p.z-z);
      a.age+=dt;
      a.unseen=this.scene.activeCamera.isInFrustum(a.body) ? 0 : a.unseen+dt;
      if (a.unseen>5 && dist>60) { a.body.setEnabled(false); continue; }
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
      p.x+=dx*step/d; p.z+=dz*step/d; a.phase+=step*(a.kind===0?5:3);
      if (step===d) {
        a.route.shift();
        if (!a.route.length) { a.running=false; a.phase=0; a.age=0; }
      }
      p.y=heightAt(w,p.x,p.z)+Math.abs(Math.sin(a.phase))*(a.kind===0?0.19:0.075);
      a.legs.forEach((m,i)=>m.rotation.x=Math.sin(a.phase)*(i===0||i===3?1:-1)*0.72);
    }
  }
}
