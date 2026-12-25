import {Geo} from './geo';
import {DETECTORS} from '../shared/catalog';

/** Quanto sta sopra l'asta la mano, e con lei l'avambraccio; dove sta il bracciolo dietro la mano. */
export const GRIP_UP=0.062;
const CUFF_Z=-0.215;
export function detectorParts(key:string,G=Geo) {
  const grade=Math.max(0,DETECTORS.findIndex(d=>d.key===key)), lacquer=parseInt(DETECTORS[grade].color.slice(1),16);
  const a=new G(2),r=new G(3),carbon=0x182530, alloy=[0x65818a,0xb9cdd5,0xf6cb5b][grade],led=[0x92e4cc,0xffbc47,0x55edff][grade];
  a.jit=r.jit=0.026;
  a.cyl(0,0,0.352,0.02,0.013,1.296,carbon,'z',12);
  a.cyl(0,0,0.191,0.03,0.026,0.246,lacquer,'z',12);
  for(const z of [-0.29,-0.06,0.04,0.308,0.62,0.94])a.cyl(0,0,z,0.026,0.026,0.023,alloy,'z',12);
  for(let i=0;i<7;i++)a.cyl(0,0,-0.047+i*0.014,0.028,0.028,0.009,carbon,'z');
  // manico inclinato in avanti, stretto nel pugno, e bracciolo aperto in alto dove poggia l'avambraccio vicino al gomito
  a.beam([0,-0.006,-0.03],[0,0.128,0.052],0.034,carbon);a.beam([0,0.112,0.042],[0,0.131,0.054],0.04,alloy);
  a.box(0,0.012,CUFF_Z,0.03,0.03,0.05,carbon);
  for(const z of [-0.028,-0.014,0,0.014,0.028])a.ring(0,GRIP_UP,CUFF_Z+z,0.055,0.014,z?carbon:lacquer,18,Math.PI,2*Math.PI);
  for(const d of [-1,1]){a.box(d*0.056,GRIP_UP+0.014,CUFF_Z,0.013,0.034,0.07,carbon);a.box(d*0.0635,GRIP_UP+0.012,CUFF_Z,0.005,0.016,0.05,alloy);}
  a.beam([0,0,0.17],[0,0.075,0.165],0.03,carbon);
  const w=0.123+grade*0.029;
  a.push().tr(0,0.122,0.17).rx(0.35);
  a.box(0,0,0,w,0.118,0.066,carbon);
  a.box(0,0,-0.035,w-0.01,0.11,0.016,lacquer);
  a.box(0,0.014,-0.047,w-0.032,0.059,0.012,grade?0x0b2637:led);
  if(grade)for(let i=0;i<7;i++){
    const h=0.009+0.006*(i<4?i:7-i);
    a.box((i-3)*0.014,h/2-0.005,-0.055,0.008,h,0.006,led);
  }
  for(const x of [-1,0,1])a.cyl(x*0.031,-0.032,-0.048,0.01,0.01,0.014,x?carbon:led,'z');
  a.pop();
  if(grade===2)for(const d of [-1,1])a.beam([d*0.026,0,0.24],[d*0.012,0,0.916],0.009,led);
  let last:[number,number,number]=[0,0.09,0.19];
  for(let i=0;i<=48;i++){
    const angle=i*0.87,pt:[number,number,number]=[0.027*Math.cos(angle),0.027*Math.sin(angle),0.253+i/68];
    a.beam(last,pt,0.008,grade===2?alloy:0x9eaeb0);last=pt;
  }
  a.beam(last,[0,0.022,1],0.01,carbon);
  r.push().rx(Math.PI/2).sc(grade===1?0.79:1,1,1);
  r.ring(0,0,0,0.15,0.031,carbon,32);
  r.ring(0,0,-0.017,0.149,0.01,lacquer,32);
  if(!grade){r.box(0,0,0,0.283,0.032,0.018,lacquer);r.box(0,0,0,0.031,0.284,0.021,carbon);}
  else for(const d of [-1,1]){
    r.ring(d*0.034,0,0,0.111,0.019,alloy,24);
    r.box(d*0.034,0,0,0.025,0.274,0.022,carbon);
  }
  if(grade===2)for(let i=0;i<6;i++)r.push().rz(i*Math.PI/3).box(0,0.094,-0.012,0.021,0.106,0.019,lacquer).box(0,0.143,-0.024,0.026,0.03,0.006,led).pop();
  r.pop();r.cyl(0,0.023,0,0.035,0.025,0.045,alloy);
  return {shaft:a,coil:r};
}
