import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {FINDS, isSunk, RARITIES, WEAR} from '../src/shared/catalog';
import {finish} from '../src/shared/finish';
import {coilPlane} from '../src/shared/coil';
import {model} from '../src/client/metalwork';
import {detectorParts} from '../src/client/detectors';

vi.mock('../src/client/surface',()=>({encodeSkin:()=>1}));

it('distribuisce le monete su cinque rarità e cinque unici distinti senza aumentare la scorta',()=>{
  const land=FINDS.filter(f=>!isSunk(f));
  const counts=RARITIES.map(r=>land.filter(f=>f.rarity===r).reduce((sum,f)=>sum+f.count,0));
  expect(counts).toEqual([30000,16000,3600,380,20,5,0]);
  expect(land.filter(f=>f.rarity==='unique').map(f=>f.count)).toEqual([1,1,1,1,1]);
  expect(new Set(FINDS.filter(f=>f.art==='coin').map(f=>f.rarity)).size).toBe(5);
  expect(new Set(WEAR.map(w=>w.key)).size).toBe(WEAR.length);
});
it('mantiene la finitura per matricola e varia colore e conservazione',()=>{
  const all=new Set<string>();
  for(let i=0;i<500;i++){
    const serial='#'+String(i).padStart(6,'0');
    const f=finish('jade-chain',serial);
    expect(f).toEqual(finish('jade-chain',serial));
    all.add(JSON.stringify(f));
  }
  // un colore a testa, preso da tutta la gamma
  expect(all.size).toBe(500);
  for(const s of [16,8,0]){const v=[...all].map(x=>JSON.parse(x).rgb>>s&255);expect(Math.min(...v)).toBeLessThan(12);expect(Math.max(...v)).toBeGreaterThan(243);}
});
it('ogni reperto ha geometria distinta e una tavola di miniature WebP',()=>{
  const shapes=new Set<string>();
  for(const f of FINDS){
    const g=model(f.key,null,2);
    expect(g.pos.every(Number.isFinite)).toBe(true);
    expect(g.idx.length).toBeGreaterThan(30);
    shapes.add(JSON.stringify(g.pos));
    for(const i of [0,1,2,3,'rest'])expect(readFileSync(`public/relics/${f.key}-${i}.webp`).toString('ascii',8,12)).toBe('WEBP');
  }
  expect(shapes.size).toBe(FINDS.length);
  const detectors=['grillo','tasso','gufo'].map(k=>detectorParts(k).coil.idx.length);
  expect(new Set(detectors).size).toBe(3);
});
it('la piastra poggia sul bordo di una buca stretta, scende in uno scavo largo e si inclina',()=>{
  expect(coilPlane(0,0,(x,z)=>Math.hypot(x,z)<0.135?-0.26:0).y).toBeCloseTo(0);
  expect(coilPlane(0,0,(x,z)=>Math.hypot(x,z)<0.25?-0.26:0).y).toBeCloseTo(-0.26);
  const plane=coilPlane(0,0,(x,z)=>0.3*x-0.18*z);
  expect(plane.sx).toBeCloseTo(0.3);expect(plane.sz).toBeCloseTo(-0.18);
  expect(plane.y).toBeCloseTo(0);
});
