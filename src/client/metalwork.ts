import {Geo,mixHex} from './geo';
import {ironwork} from './ironwork';
import {lathe} from './masonry';
import {Stuff} from './clay';
import {findType, type Art, FINDS} from '../shared/catalog';
import {aged,natural} from '../shared/finish';
import {hashString} from '../shared/rng';
const DARK = 0x3a2c22, WHITE = 0xf4efe2;
const SHAPES: Partial<Record<Art, (g: Geo, c: number) => void>> = {
  buckle(g, c) { for (const [x, y, w, h] of [[0, 0.86, 0.94, 0.14], [0, 0.14, 0.94, 0.14], [-0.41, 0.5, 0.14, 0.72], [0.41, 0.5, 0.14, 0.72], [-0.12, 0.5, 0.07, 0.72]]) g.box(x, y, 0, w, h, 0.1, c); g.beam([-0.12, 0.5, 0.06], [0.46, 0.5, 0.09], 0.055, mixHex(c, 0xffffff, 0.3)); for (const a of [-1, 1]) for (const b of [-1, 1]) g.sphere(a * 0.41, 0.5 + b * 0.36, 0.05, 0.07, 0.07, 0.05, mixHex(c, 0xffffff, 0.2), 10, 7); },
  compass(g, c) { g.push().tr(0, 0.46, 0).rx(Math.PI / 2); lathe(g, 0, 0, [[0, -0.1], [0.4, -0.08], [0.46, 0], [0.46, 0.08], [0.4, 0.1], [0.38, 0.05]], c, 40); lathe(g, 0, 0, [[0.38, 0.05], [0, 0.052]], WHITE, 36); g.pop(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.2 : 0.33; g.tri([Math.cos(a) * r, 0.46 + Math.sin(a) * r, 0.062], [Math.cos(a + 0.35) * 0.08, 0.46 + Math.sin(a + 0.35) * 0.08, 0.062], [Math.cos(a - 0.35) * 0.08, 0.46 + Math.sin(a - 0.35) * 0.08, 0.062], i % 2 ? 0x2f7f86 : DARK, [0, 0, 1]); } g.tri([0.18, 0.7, 0.08], [0.03, 0.44, 0.08], [-0.03, 0.48, 0.08], 0xc23a2e, [0, 0, 1]); g.tri([-0.18, 0.22, 0.08], [0.03, 0.44, 0.08], [-0.03, 0.48, 0.08], 0x44545a, [0, 0, 1]); g.cyl(0, 0.94, 0, 0.05, 0.05, 0.08, c, 'y', 12); g.push().tr(0, 1.03, 0); g.ring(0, 0, 0, 0.09, 0.03, c, 16); g.pop(); },
  brooch(g, c) { const light = mixHex(c, 0xffffff, 0.3); g.beam([-0.62, 0.2, 0], [0.62, 0.2, 0], 0.04, c); g.push().tr(-0.62, 0.24, 0); g.ring(0, 0, 0, 0.06, 0.03, c, 14); g.pop(); for (const [x, y, k] of [[-0.42, 0.42, 0.8], [0, 0.62, 1.1], [0.42, 0.42, 0.8]]) { g.push().tr(x, y, 0.02).sc(k, k, k); g.beam([0, -0.36, -0.01], [0, -0.1, 0], 0.025, c); g.sphere(0, 0, 0, 0.06, 0.13, 0.045, c, 12, 8); g.sphere(0, 0.15, 0, 0.045, 0.05, 0.04, light, 10, 7); g.tri([0, 0.24, 0], [-0.02, 0.18, 0], [0.02, 0.18, 0], DARK, [0, 0, 1]); for (const s of [-1, 1]) { for (const f of [1, -1]) { g.tri([s * 0.03, 0.09, f * 0.02], [s * 0.36, 0.16, f * 0.012], [s * 0.04, -0.04, f * 0.02], light, [0, 0, f]); g.tri([s * 0.01, -0.1, f * 0.015], [s * 0.1, -0.34, f * 0.01], [0, -0.16, f * 0.015], c, [0, 0, f]); } } g.sphere(0, 0.02, 0.045, 0.025, 0.035, 0.015, 0x2f6fa5, 8, 6); g.pop(); } },
};
const tau=2*Math.PI;
/** Il metallo di un ritrovamento porta con sé quanto è conservato: `Coat` ne ricava la lucentezza. */
class Relic extends Geo {
  constructor(seed:number,private grade:number){super(seed);}
  override iron(...hexes:number[]):this{return this.paint(Stuff.Iron+[-.38,-.16,.12,.38][this.grade],...hexes);}
}
/** `tint` = colore RGB del pezzo; null per il disegno di catalogo, col colore naturale del tipo. */
export function sculpt(g:Geo,key:string,tint:number|null,grade:number) {
  const f=findType(key), seed=hashString(key), tier=['junk','common','uncommon','rare','exceptional','unique','lore'].indexOf(f.rarity);
  const c=aged(tint??natural(key),grade);
  const hi=mixHex(c,0xfff5cf,[0.15,0.26,0.42,0.61][grade]),lo=mixHex(c,0x241d2c,0.67);
  g.iron(c,hi,lo);
  if(key==='copper-tablet'){
    g.box(0,.5,0,.8,1,.08,c);
    for(const x of [-.35,.35])for(const y of [.05,.95])g.sphere(x,y,.04,.027,.027,.025,hi,8,6);
    for(let i=0;i<8;i++)g.box(0,.18+i*.085,.042,.52-(i%3)*.035,.015,.008,lo);
    return;
  }
  const gem=key==='ruby-ring'?0xe32240:key==='jade-chain'?0x0cc48b:key==='violet-band'?0x9155ef:key==='heart-lake'?0x11d8ee:key==='amber-pin'?0xff8c16:[0x039997,0xdf274b,0x296adf,0x8c4de0,0x0b9471,0x234262][seed%6];
  const n=FINDS.filter(x=>x.art===f.art).findIndex(x=>x.key===key);
  g.jit=[0.21,0.12,0.046,0.015][grade];
  const round=(x:number,y:number,z:number,r:number,m:number,d=0.05,k=40)=>g.cyl(x,y,z,r,r,d,m,'z',k);
  const dot=(x:number,y:number,z:number,r:number,m:number)=>g.sphere(x,y,z,r,r,r*0.68,m,8,5);
  const jewel=(x:number,y:number,r:number,z=0.085,k=7,m=gem)=>{
    round(x,y,z,r*1.17,hi,0.055,k);
    g.cyl(x,y,z+0.048,r,r*0.62,0.084,m,'z',k);
    round(x,y,z+0.092,r*0.59,mixHex(m,0xffffff,0.26),0.008,k);
    dot(x-r*0.34,y+r*0.29,z+0.101,r*0.175,WHITE);
  };
  const radial=(many:number,draw:(i:number)=>void)=>{
    for(let i=0;i<many;i++){g.push().tr(0,0.5,0).rz(tau*i/many);draw(i);g.pop();}
  };
  const star=(x:number,y:number,z:number,r:number,k:number,m:number)=>{
    for(let i=0;i<k;i++) {
      g.push().tr(x,y,z).rz(i*tau/k);
      g.tri([-r*0.25,0,0],[r*0.25,0,0],[0,r,0.02],m,[0,0,1]);g.pop();
    }
  };
  if(key==='three-swallows'||f.art==='compass'||key==='belt-buckle') {
    SHAPES[f.art]!(g,c);
    if(key==='three-swallows') {
      g.ring(0,0.45,-0.05,0.49,0.042,hi,44,0,Math.PI);
      for(const x of [-0.42,0,0.42]) jewel(x,x?0.44:0.64,0.047,0.06,6);
    }
  } else switch(f.art) {
    case 'coin':case 'seal':{
      const coin=f.art==='coin', sides=coin?[48,12,8,40,52,10,42,14,48,54,60][n]??48:36;
      round(0,0.5,0,0.48,c,0.098,sides);
      round(0,0.5,0.054,0.40,lo,0.014,sides);
      g.ring(0,0.5,0.06,0.432,0.032,hi,sides);
      g.ring(0,0.5,0.07,0.32,0.018,c,sides);
      radial(24+tier*2,i=>g.box(0,0.37,0.067,i%3?0.019:0.033,0.043,0.021,hi));
      if(!coin) {
        g.ring(0,1,0,0.083,0.036,c,16);
        if(n===2) for(const sign of [-1,1])g.push().tr(0,0.92,-0.05).rz(sign*0.38).box(0,0.18,0,0.14,0.44,0.06,sign<0?0xc7383a:0x296f98).pop();
        if(n===0)g.box(0,0.5,0.085,0.41,0.24,0.046,c);
        if(n===0)for(const d of [-1,1])g.beam([d*0.21,0.62,0.12],[0,0.45,0.12],0.025,lo);
        else {star(0,0.5,0.09,0.3,[5,9,5,4][n],hi);jewel(0,0.5,0.1);}
      } else if(key==='eclipse-coin'){
        radial(16,i=>g.box(0,0.237,0.107,0.028,i%2?0.086:0.16,0.03,hi));
        round(0,0.5,0.11,0.194,0xffc33e);
        round(0.046,0.54,0.142,0.163,0x191932);
        radial(4,()=>dot(0,0.433,0.1,0.056,gem));
      } else if(n===0){g.box(0,0.5,0.1,0.086,0.445,0.06,hi);g.box(0,0.28,0.1,0.24,0.05,0.05,c);g.beam([-0.13,0.6,0.1],[0,0.72,0.1],0.076,hi);}
      else if(n===1){g.box(0,0.38,0.09,0.05,0.3,0.044,hi);for(let i=0;i<5;i++)dot(Math.sin(i*1.26)*0.135,0.575+Math.cos(i*1.26)*0.1,0.105,0.112,c);}
      else if(n===2){g.ring(0,0.5,0.1,0.225,0.062,hi,22,Math.PI,2*Math.PI);g.box(0,0.48,0.11,0.05,0.44,0.045,c);g.box(0,0.609,0.11,0.27,0.051,0.05,hi);g.ring(0,0.733,0.11,0.052,0.023,hi,12);}
      else if(n===4){radial(4,()=>g.box(0.045,0.153,0.104,0.11,0.235,0.05,hi));dot(0,0.5,0.135,0.068,c);}
      else if(n===5){for(const x of [-1,1])g.beam([x*0.12,0.715,0.1],[x*0.21,0.29,0.1],0.04,hi);for(let i=0;i<4;i++)g.box(0,0.35+i*0.095,0.11,0.43-i*0.046,0.043,0.034,c);}
      else if(n===8){g.box(0,0.48,0.103,0.265,0.36,0.055,c);for(const x of [-0.12,0,0.12])g.box(x,0.686,0.11,0.07,0.11,0.064,hi);g.box(0,0.37,0.14,0.074,0.154,0.04,lo);}
      else {star(0,0.5,0.085,0.295,[0,0,0,12,0,0,3,6,0,8][n],hi);dot(0,0.5,0.12,n===3?0.139:0.075,n===9?gem:c);}
      break;
    }
    case 'ring':{
      g.push().tr(0,0.39,0).rx(-0.49);
      for(const z of [-0.084,0,0.084])g.ring(0,0,z,0.35,z===0?0.13:0.065,z===0?c:hi,40);
      if(n===2)for(const d of [-1,1])for(let i=0;i<40;i++){
        const point=(k:number):[number,number,number]=>{
          const a=k*tau/40,r=0.367+d*Math.sin(10*a)*0.043;
          return [Math.cos(a)*r,Math.sin(a)*r,0.12+d*Math.cos(10*a)*0.035];
        };
        g.beam(point(i),point(i+1),0.047,d>0?hi:c);
      }
      if(n===1)for(let i=0;i<28;i++)g.push().rz(i*tau/28).tr(0,0.36,0.11).rz(0.65).box(0,0,0,0.035,0.114,0.04,c).pop();
      g.pop();
      if(n>=3) {
        jewel(0,0.808,0.117+(n-3)*0.028,0.04,n===5?4:n===6?8:6);
        for(const x of [-1,1])for(let i=0;i<tier-1;i++)dot(x*(0.2+0.058*i),0.70-0.058*i,0.12,0.052,hi);
      }
      break;
    }
    case 'chain':{
      const many=24+n*2;
      for(let i=0;i<many;i++){
        const a=i*tau/many,x=0.46*Math.cos(a),y=0.712+0.5*Math.sin(a);
        if(key==='pearl-chain')dot(x,y,0,0.071,WHITE);
        else g.push().tr(x,y,0).rz(a).ry(i%2?0.78:-0.55).sc(0.65,1,1).ring(0,0,0,0.074,0.031,i%2?hi:c,10).pop();
      }
      if(n===1)star(0,0.098,0.09,0.207,5,hi);
      else if(n===2){g.box(0,0.03,0.07,0.115,0.48,0.11,c);g.box(0,0.081,0.07,0.346,0.11,0.12,hi);}
      else if(key==='heart-lake'){
        for(const d of [-1,1]){dot(d*0.139,0.065,0.062,0.161,hi);g.beam([d*0.246,0.02,0.09],[0,-0.26,0.09],0.11,c);}
        jewel(0,-0.019,0.202,0.15,4);
      } else if(n) {g.push().tr(0,0.04,0.02).sc(n===3?0.72:1,1.18,1);jewel(0,0,0.17,0.05,n===5?4:9);g.pop();}
      if(n>=4)for(const d of [-1,1])for(let i=0;i<3;i++)jewel(d*(0.22+0.102*i),0.226+0.097*i,0.056);
      break;
    }
    case 'plate':case 'buckle':{
      const w=n===1?0.58:1,h=n===1?1:0.643;
      g.box(0,0.5,0,w,h,0.092,c);g.box(0,0.5,0.05,w-0.103,h-0.105,0.04,lo);
      for(const d of [-1,1])for(const e of [-1,1])dot(d*(w/2-0.055),0.5+e*(h/2-0.055),0.066,0.041,hi);
      if(n===1&&f.art==='plate'){g.ring(0,0.787,0.095,0.085,0.032,c,16);for(let i=0;i<4;i++)g.box(0,0.25+i*0.1,0.095,i===3?0.2:0.34,0.048,0.02,hi);}
      else if(n===2){for(const d of [-1,1])for(let i=0;i<3;i++)g.beam([d*0.1,0.368,0.1],[d*(0.19+i*0.085),0.723-i*0.058,0.1],0.038,hi);dot(0,0.4,0.116,0.12,c);}
      else if(n===3){for(let i=-1;i<=1;i++)dot(i*0.224,0.406,0.109,0.086,hi);g.box(0,0.54,0.1,0.685,0.098,0.053,c);g.box(0.13,0.647,0.1,0.229,0.145,0.053,hi);}
      else if(n===0){for(let i=-1;i<=1;i++)star(i*0.24,0.5,0.09,0.127,5,hi);}
      else {star(0,0.5,0.08,0.274,12,hi);jewel(0,0.5,0.1);for(const d of [-1,1])g.box(d*0.337,0.5,0.085,0.072,0.373,0.054,c);}
      break;
    }
    case 'brooch':{
      const many=[5,8,4,12][n];
      radial(many,i=>{g.push().tr(0,0.277,0).sc(n===0?0.41:0.67,1,1).ring(0,0,0,0.201,0.052,hi,16).pop(); if(n)dot(0,0.368,0.051,0.062,i%2?c:gem);});
      jewel(0,0.5,0.168,0.065,6+n);break;
    }
    case 'key':{
      g.ring(0,0.84,0,0.21,0.078,c,n===1?4:32);g.cyl(0,0.33,0,0.054,0.054,0.7,c);
      for(let i=0;i<=n+1;i++)g.box(i%2&&n===1?-0.105:0.102,i*0.078,0,0.21-i%2*0.068,0.048,0.084,hi);
      if(n>=2){for(const d of [-1,1])g.ring(d*0.182,0.846,0,0.142,0.059,hi,16);jewel(0,0.839,0.112,0.035,n===3?4:8);}
      if(n===3)star(0,0.849,0.018,0.346,8,c);
      break;
    }
    case 'goblet':lathe(g,0,0,[[0,0],[0.332,0.038],[0.29,0.108],[0.075,0.153],[0.065,0.431],[0.32,0.582],[0.386,0.918],[0.421,0.974],[0.362,0.981],[0.275,0.64],[0,0.582]],c,32);for(const d of [-1,1])g.ring(d*0.36,0.741,0,0.159,0.053,hi,24);jewel(0,0.764,0.105,0.363);break;
    case 'crown':{
      g.cyl(0,0.317,0,0.47,0.51,0.206,c,'y',32);
      for(const y of [0.201,0.431])g.push().tr(0,y,0).rx(Math.PI/2).ring(0,0,0,0.507,0.045,hi,36).pop();
      const many=n?7:12;
      for(let i=0;i<many;i++){
        g.push().ry(i*tau/many).tr(0,0,0.48);
        const y=n?0.823+0.151*Math.cos(i*tau/many):i%2?0.68:0.82;
        g.tri([-1.65/many,0.42,0],[1.65/many,0.42,0],[0,y,0.064],hi,[0,0,1]);
        g.beam([-1.65/many,0.42,0],[0,y,0.064],0.025,c);
        g.beam([1.65/many,0.42,0],[0,y,0.064],0.025,c);
        dot(0,y,0.067,0.041,gem);jewel(0,0.325,n?0.095:0.061,0.04,4);g.pop();
      } break;
    }
    case 'dagger':{
      g.push().tr(0,0.45,0).rz(-0.47);
      for(const d of [-1,1]){
        g.tri([0,-0.15,0.07],[d*0.133,-0.15,0],[0,0.787,0],d===1?0xfef5ce:0x79aabb,[d*0.32,0,1]);
        g.beam([0,-0.14,0],[d*0.32,-0.046,0],0.076,c);
        if(n){
          g.beam([0,-0.089,0.02],[d*0.258,-0.228,0.04],0.058,hi);
          for(let i=0;i<3;i++)g.beam([d*0.118,-0.094+i*0.043,0.014],[d*(0.374-i*0.063),0.041+i*0.075,0.01],0.035,hi);
          for(let i=1;i<5;i++)dot(0,i*0.113,0.073,0.036-i*0.003,0x06dcff);
        }
      }
      g.cyl(0,-0.36,0,0.063,0.063,0.442,lo);
      for(let i=0;i<6;i++)g.cyl(0,-0.215-i*0.054,0,0.068,0.068,0.018,hi);
      jewel(0,-0.128,0.093,0.06,4);dot(0,-0.586,0,0.101,c);g.pop();break;
    }
    case 'nail':g.push().tr(0,0.5,0).rz(0.56).cyl(0,0,0,0.012,0.086,1,c).cyl(0,0.48,0,0.194,0.18,0.087,hi).pop();break;
    case 'cap':round(0,0.5,0,0.403,c,0.13,16);radial(16,()=>g.box(0,0.409,-0.06,0.109,0.108,0.18,lo));star(0,0.5,0.08,0.27,5,hi);break;
    case 'iron':ironwork(g,key,{c,hi,lo,gem});break;
    case 'scrap':for(let i=0;i<4;i++)g.push().tr(i*0.17-0.25,0.5,0).rz(i*0.41).box(0,0,i*0.055,0.201,0.81-i*0.098,0.064,i%2?c:lo).pop();break;
  }
}
export function model(key:string,tint:number|null,grade:number,mark?:import('../shared/lore').Mark) {
  const g=new Relic(hashString(key),grade);sculpt(g,key,tint,grade);
  if(mark){
    const art=findType(key).art;
    const disc=art==='coin'||art==='seal';
    g.push().tr(disc?0:.18,disc?.5:.43,disc?.194:.135).rx(Math.PI/2).sc(disc?1:.52,1,disc?1:.52);
    g.cyl(0,0,0,.225,.22,.022,0xb99460,'y',22);
    punch(g,mark.people,.012);
    if(mark.variant==='overstrike'||mark.variant==='alliance'){
      g.push().tr(.125,.018,.02).sc(.67,.67,.67);
      g.cyl(0,0,0,.22,.216,.026,0xd4a76a,'y',20);punch(g,mark.other!,.015);g.pop();
    }
    if(mark.variant==='scar')for(const v of [-.04,.04])g.beam([-.15,.025,v-.1],[.15,.025,v+.1],.017,0x56372a);
    g.pop();
  }
  return g.fit(0.48);
}

export function punch(g:Geo,symbol:number,y:number){
 const sides=[3,8,5][Math.floor(symbol/3)];
 for(let j=0;j<sides;j++){
   const u=2*Math.PI*j/sides,v=2*Math.PI*(j+1)/sides;
   g.beam([.18*Math.cos(u),y,.18*Math.sin(u)],[.18*Math.cos(v),y,.18*Math.sin(v)],.012,0x524e3d);
 }
 for(let j=0;j<=symbol%3;j++)g.box(-.07+j*.066,y,0,.014,.01,.124,0x554f3e);
}
