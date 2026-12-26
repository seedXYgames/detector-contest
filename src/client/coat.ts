// Finitura dei personaggi: trama dei tessuti, ciocche, pelle e cuoio calcolate nello shader, senza immagini da scaricare.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { Scene } from '@babylonjs/core/scene';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { on } from './effects';
import { metalGlsl } from './lustre';
import { bindRim, RIM_UBO, RIM_UNIFORM, rimGlsl } from './rim';

/** Tempo dei luccichii, in secondi: scorre sempre uguale, da fermi e di corsa. */
export const gleam = { t: 0 };
export class Coat extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcCoat', 190, { DCCOAT: false }); this._enable(true); }
  override getClassName(): string { return 'DcCoat'; }
  override prepareDefines(d: object, _s: Scene, mesh: AbstractMesh): void { (d as Record<string, boolean>).DCCOAT = mesh.useVertexColors; }
  override getUniforms() { return { ubo: [{ name: 'dcGleam', size: 1, type: 'float' }, { name: 'dcWorn', size: 1, type: 'float' }, { name: 'dcMetal', size: 1, type: 'float' }, RIM_UBO], fragment: `#ifdef DCCOAT\nuniform float dcGleam;\nuniform float dcWorn;\nuniform float dcMetal;\n${RIM_UNIFORM}#endif\n` }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat('dcGleam', gleam.t); u.updateFloat('dcWorn', on.relief); u.updateFloat('dcMetal', on.gloss); bindRim(u); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: '#ifdef DCCOAT\nvarying vec4 vCp;\n#endif\n', CUSTOM_VERTEX_MAIN_END: '#ifdef DCCOAT\nvCp=vec4(position,color.a);\n#endif\n' };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCCOAT
varying vec4 vCp;
float cH(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float cN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float cK,cS;
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `#ifdef DCCOAT
cK=vCp.w>0.97?-1.0:floor(vCp.w*16.0-0.5);
// quanto è conservato il metallo: 0 = opaco e rovinato, 1 = lucido. I graffi restano opachi
cS=clamp((vCp.w*16.0-14.6)/0.8,0.0,1.0);
if(cK>-0.5){
  vec3 q=vCp.xyz,gn=normalize(cross(dFdx(q),dFdy(q)));gn=abs(gn);
  vec2 uv=gn.y>0.75?q.xz:vec2(gn.x>gn.z?q.z:q.x,q.y);
  float h=0.0,c=0.0,px=length(fwidth(q));
  // da lontano la trama non si distingue: niente calcoli
  if(px<0.0045){
  if(cK<0.5){h=0.00013*cN(q*330.0);c=0.07*(cN(q*19.0)-0.5);}
  else if(cK<1.5){vec2 w=uv*860.0;h=0.00032*max(sin(w.x)*sign(sin(w.y*0.5)),sin(w.y)*sign(sin(w.x*0.5)));c=h*170.0;}
  else if(cK<2.5){vec2 w=uv*vec2(200.0,170.0);float z=abs(fract(w.x/6.2832)-0.5)*2.0;h=0.0028*abs(sin(w.x*0.5))*(0.55+0.45*sin(w.y+z*3.2));c=h*50.0-0.06;}
  else if(cK<3.5){float w=(uv.x+uv.y)*620.0;h=0.0003*sin(w);c=0.09*sin(w)+0.16*(cN(vec3(uv.x*420.0,uv.y*70.0,1.0))-0.5)+0.12*(cN(q*14.0)-0.5);}
  else if(cK<4.5){h=0.0005*cN(q*130.0)+0.0003*cN(q*310.0);c=0.24*(cN(q*22.0)-0.5);}
  else if(cK<5.5){float a=atan(q.x,q.z);h=0.0012*cN(vec3(a*34.0,q.y*13.0,1.0))+0.001*cN(q*vec3(170.0,16.0,170.0));c=0.34*(cN(vec3(a*30.0,q.y*9.0,2.0))-0.5);}
  // metallo: graffi sottili in due direzioni e qualche ammaccatura
  else if(dcWorn>0.5&&(cK<7.5&&cK>6.5||cK>13.5)){
    float s=smoothstep(0.7,0.9,cN(vec3((uv.x+uv.y*0.35)*620.0,(uv.y-uv.x*0.35)*24.0,3.0)))+smoothstep(0.74,0.92,cN(vec3((uv.x-uv.y*0.9)*30.0,(uv.y+uv.x*0.9)*560.0,8.0)));
    float w=smoothstep(0.6,0.95,cN(q*44.0));h=-0.0003*s-0.0022*w;c=0.2*s-0.14*w;cS*=1.0-0.5*min(s,1.0);
  }
  else if(cK>7.5&&cK<8.5){h=0.004*cN(q*vec3(170.0,90.0,170.0));c=0.4*(cN(q*150.0)-0.5);}
  }
  float fd=1.0-smoothstep(0.0012,0.0045,px);
  baseColor.rgb*=1.0+c*fd;
  vec3 dx=dFdx(vPositionW),dy=dFdy(vPositionW),r1=cross(dy,normalW),r2=cross(normalW,dx);float dt=dot(dx,r1);
  normalW=normalize(abs(dt)*normalW-sign(dt)*(dFdx(h)*r1+dFdy(h)*r2)*fd);
}
#endif
`,
      '!vec3 specularColor\\s*=\\s*vSpecularColor\\.rgb;': `vec3 specularColor=vSpecularColor.rgb;
#ifdef DCCOAT
if(cK>-0.5){
  if(cK<0.5){specularColor=vec3(0.11,0.09,0.08);glossiness=18.0;}
  else if(cK<3.5){specularColor=vec3(0.025);glossiness=8.0;}
  else if(cK<4.5){specularColor=vec3(0.17,0.15,0.12);glossiness=26.0;}
  else if(cK<5.5){specularColor=vec3(0.15,0.13,0.11);glossiness=22.0;}
  else if(cK<6.5){specularColor=vec3(0.6);glossiness=90.0;}
  else if(cK<7.5){specularColor=baseColor.rgb*0.9+0.15;glossiness=46.0;}
  else if(cK>8.5&&cK<13.5){specularColor=baseColor.rgb*0.8+0.35;glossiness=cK>12.5?110.0:64.0;}
  else if(cK>13.5&&dcMetal>0.5){specularColor=mix(vec3(0.05),baseColor.rgb*0.9+0.25,cS);glossiness=mix(10.0,60.0,cS);}
}
#endif
`,
      // controluce morbido: segue la luce che c'è, quindi di notte non brilla
      CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef DCCOAT
if(cK>13.5&&dcMetal>0.5)${metalGlsl('0.25+0.75*cS')}
// ritrovamenti e attrezzi: un filo appena, tinto dal pezzo, così il suo colore resta quello
if(cK>13.5&&dcRim.w>0.5)${rimGlsl('0.35', 0.7, 0.08)}
if(cK>-0.5&&cK<13.5){
  // al sole pieno i colori chiari non devono sbiancare: si comprime la luce, non la tinta
  float hm=max(color.r,max(color.g,color.b)),hc=cK<0.5?0.4:0.62,ht=hm>hc?hc+0.2*(1.0-exp((hc-hm)/0.3)):hm;
  // la luce fredda del cielo non deve ingrigire la pelle né accendere di blu le stoffe
  color.rgb=ht*mix(color.rgb/max(hm,0.001),baseColor.rgb/max(0.001,max(baseColor.r,max(baseColor.g,baseColor.b))),cK<0.5?0.75:0.4);
  float rm=pow(1.0-clamp(dot(viewDirectionW,normalW),0.0,1.0),3.0);color.rgb+=(baseColor.rgb*0.5+0.12)*rm*dot(color.rgb,vec3(0.6))*(cK<0.5?vec3(0.6,0.4,0.32):vec3(0.8))*(dcRim.w>0.5&&cK<8.5?0.35:1.0);
  // il cielo sulle parti rivolte in alto; le tenute potenziate hanno già il loro alone
  if(dcRim.w>0.5&&cK<8.5)${rimGlsl('cK<0.5?0.45:0.7', 0.5, 0.14)}
  // tenute potenziate: alone del grado e un riflesso che le percorre
  if(cK>8.5){
    float g=cK-9.0,edge=pow(1.0-clamp(dot(viewDirectionW,normalW),0.0,1.0),2.1),beat=0.8+0.2*sin(dcGleam*2.1+vCp.y*7.0);
    if(g>3.5)color.rgb=mix(color.rgb,baseColor.rgb,0.55)+baseColor.rgb*(0.22+0.2*edge)*(0.75+0.25*sin(dcGleam*1.6+vCp.y*18.0));
    else{
      vec3 tone=g<0.5?vec3(0.4,1.0,0.72):g<1.5?vec3(0.1,0.78,1.0):g<2.5?vec3(0.72,0.2,1.0):vec3(1.0,0.62,0.1);
      float power=g<0.5?0.16:0.34+(g-1.0)*0.13,wave=pow(0.5+0.5*sin(dot(vCp.xyz,vec3(11.0,15.0,8.0))-dcGleam*2.6),14.0);
      color.rgb+=tone*power*(0.06+1.35*edge)*beat+mix(tone,vec3(1.0),0.45)*wave*power*(g<0.5?0.5:1.25);
    }
  }}
#endif
`,
    };
  }
}
