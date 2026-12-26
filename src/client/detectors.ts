import {Geo} from './geo';
import {DETECTORS} from '../shared/catalog';

/** Quanto sta sopra l'asta la mano, e con lei l'avambraccio; dove sta il bracciolo dietro la mano. */
export const GRIP_UP=0.062;
const CUFF_Z=-0.215;
/** Classe dell'elettronica (0 base, 1 media, 2 alta) e luce dello schermo di ogni modello. */
const TIER:Record<string,[0|1|2,number]>={grillo:[0,0x92e4cc],riccio:[0,0xffa84a],tasso:[1,0xffbc47],volpe:[1,0xff7a4a],lontra:[1,0x7fd6ff],talpa:[1,0xc79bff],falco:[2,0xff5d4d],gufo:[2,0x55edff]};
export function detectorParts(key:string,G=Geo) {
  const model=DETECTORS.find(d=>d.key===key)??DETECTORS[0],[grade,led]=TIER[model.key]??TIER.grillo,lacquer=parseInt(model.color.slice(1),16);
  const a=new G(2),r=new G(3),carbon=0x182530, alloy=model.key==='falco'?0x8d2f2a:[0x65818a,0xb9cdd5,0xf6cb5b][grade];
  a.jit=r.jit=0.026;a.iron(alloy);r.iron(alloy);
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
  // ogni modello ha la sua centralina: aculei, orecchie, tubi stagni, artigli, alette
  if(model.key==='riccio')for(let i=-2;i<=2;i++)for(const z of [-0.012,0.016])a.frustum(i*0.024,z,0.055,0.014,0.014,0.092-Math.abs(i)*0.006,0.002,0.002,alloy);
  if(model.key==='volpe')for(const d of [-1,1])a.frustum(d*0.052,0,0.055,0.04,0.03,0.105,0.004,0.006,lacquer,d*0.01);
  if(model.key==='lontra')for(const d of [-1,1])a.cyl(d*(w/2+0.006),0,0.004,0.021,0.021,0.13,lacquer,'y',14).cyl(d*(w/2+0.006),0.068,0.004,0.024,0.024,0.014,alloy,'y',14).cyl(d*(w/2+0.006),-0.068,0.004,0.024,0.024,0.014,alloy,'y',14);
  if(model.key==='talpa'){a.box(0,0,0.048,w*0.8,0.09,0.036,lacquer);for(const x of [-1,0,1])a.box(x*0.036,0.064,0,0.016,0.018,0.05,alloy);}
  if(model.key==='falco')for(const d of [-1,1])for(const j of [0,1,2])a.beam([d*w/2,0.036-j*0.032,-0.006],[d*(w/2+0.055-j*0.013),0.066-j*0.034,0.034],0.013,j?alloy:lacquer,0.022);
  a.pop();
  if(grade===2)for(const d of [-1,1])a.beam([d*0.026,0,0.24],[d*0.012,0,0.916],0.009,led);
  let last:[number,number,number]=[0,0.09,0.19];
  for(let i=0;i<=48;i++){
    const angle=i*0.87,pt:[number,number,number]=[0.027*Math.cos(angle),0.027*Math.sin(angle),0.253+i/68];
    a.beam(last,pt,0.008,grade===2?alloy:0x9eaeb0);last=pt;
  }
  a.beam(last,[0,0.022,1],0.01,carbon);
  const K=model.key;
  if(K==='riccio'){
    r.push().rx(Math.PI/2);r.ring(0,0,0,0.118,0.036,carbon,28);r.ring(0,0,-0.019,0.117,0.011,lacquer,28);r.cyl(0,0,0,0.05,0.05,0.022,lacquer,'z',20);
    for(let i=0;i<3;i++)r.push().rz(i*Math.PI/3).box(0,0,0,0.024,0.22,0.018,carbon).pop();
    for(let i=0;i<14;i++)r.push().rz(i*Math.PI/7).frustum(0,0,0.13,0.02,0.02,0.162,0.003,0.003,alloy).pop();
    r.pop();
  }else if(K==='volpe'){
    // piastra a punta, come un muso
    const pts:[number,number,number][]=[];for(let i=0;i<30;i++){const t=i/30*Math.PI*2,n=Math.cos(t);pts.push([Math.sin(t)*0.112*(1-0.36*n),0,n*0.166]);}
    for(let i=0;i<30;i++){const p=pts[i],q=pts[(i+1)%30];r.beam(p,q,0.034,carbon,0.03);r.beam([p[0],0.017,p[2]],[q[0],0.017,q[2]],0.013,lacquer);r.sphere(p[0],0,p[2],0.0175,0.0155,0.0175,carbon,8,5);}
    r.box(0,0,0,0.026,0.02,0.3,carbon);r.beam([-0.115,0,-0.03],[0.115,0,-0.03],0.022,lacquer);for(const d of [-1,1])r.beam([d*0.085,0,0.075],[0,0,-0.02],0.016,alloy);
  }else if(K==='lontra'){
    // disco chiuso e stagno
    r.cyl(0,0,0,0.158,0.158,0.03,carbon,'y',36).cyl(0,0.018,0,0.146,0.152,0.012,lacquer,'y',36).cyl(0,0.026,0,0.082,0.09,0.01,alloy,'y',30).cyl(0,0.0305,0,0.066,0.068,0.004,lacquer,'y',30);
    for(let i=0;i<8;i++)r.sphere(0.122*Math.cos(i*Math.PI/4),0.0255,0.122*Math.sin(i*Math.PI/4),0.009,0.005,0.009,alloy,8,5);
  }else if(K==='talpa'){
    // telaio quadrato da profondità
    for(const d of [-1,1]){r.box(d*0.142,0,0,0.034,0.034,0.25,carbon).box(0,0,d*0.142,0.25,0.034,0.034,carbon).box(d*0.142,0.019,0,0.013,0.01,0.25,lacquer).box(0,0.019,d*0.142,0.25,0.01,0.013,lacquer);
      for(const e of [-1,1])r.cyl(d*0.133,0,e*0.133,0.03,0.03,0.044,alloy,'y',16);r.beam([d*0.13,0,-0.13],[-d*0.13,0,0.13],0.019,lacquer);}
    r.box(0,0,0,0.1,0.024,0.1,carbon);
  }else if(K==='falco'){
    // due anelli affiancati e punte d'ala
    r.push().rx(Math.PI/2);for(const d of [-1,1]){r.push().tr(d*0.075,0,0).sc(0.62,1,1).ring(0,0,0,0.13,0.028,carbon,28).ring(0,0,-0.016,0.129,0.01,lacquer,28).ring(0,0,0,0.066,0.018,alloy,22).pop();
      for(const j of [0,1,2])r.beam([d*0.13,0.03-j*0.045,0],[d*(0.192-j*0.012),-0.012-j*0.05,0],0.016,j?lacquer:alloy,0.012);r.box(d*0.075,0,-0.004,0.1,0.02,0.018,lacquer);}
    r.box(0,0,0,0.036,0.24,0.024,carbon).box(0,0.088,-0.014,0.018,0.04,0.007,led).pop();
  }else{
  r.push().rx(Math.PI/2).sc(grade===1?0.79:1,1,1);
  r.ring(0,0,0,0.15,0.031,carbon,32);
  r.ring(0,0,-0.017,0.149,0.01,lacquer,32);
  if(!grade){r.box(0,0,0,0.283,0.032,0.018,lacquer);r.box(0,0,0,0.031,0.284,0.021,carbon);}
  else for(const d of [-1,1]){
    r.ring(d*0.034,0,0,0.111,0.019,alloy,24);
    r.box(d*0.034,0,0,0.025,0.274,0.022,carbon);
  }
  if(grade===2)for(let i=0;i<6;i++)r.push().rz(i*Math.PI/3).box(0,0.094,-0.012,0.021,0.106,0.019,lacquer).box(0,0.143,-0.024,0.026,0.03,0.006,led).pop();
  r.pop();
  }
  r.cyl(0,0.023,0,0.035,0.025,0.045,alloy);
  // asta tutta rientrata, come si porta nello zaino: l'origine è l'attacco della piastra
  const c=new G(4);c.jit=0.026;
  c.cyl(0,0,-0.23,0.017,0.013,0.46,carbon,'z',12);c.cyl(0,0,-0.27,0.026,0.026,0.24,lacquer,'z',12);
  for(const z of [-0.148,-0.075,-0.03])c.cyl(0,0,z,0.027,0.027,0.016,alloy,'z',12);
  let end:[number,number,number]=[0.03,0,-0.2];
  for(let i=1;i<=26;i++){const t=i*0.87,pt:[number,number,number]=[0.03*Math.cos(t),0.03*Math.sin(t),-0.2+i/140];c.beam(end,pt,0.008,grade===2?alloy:0x9eaeb0);end=pt;}
  return {shaft:a,coil:r,stem:c};
}
