// Finitura dei personaggi: trama dei tessuti, ciocche, pelle e cuoio calcolate nello shader, senza immagini da scaricare.
import type { Skin } from './skin';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { Scene } from '@babylonjs/core/scene';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

/** Tempo dei luccichii, in secondi: scorre sempre uguale, da fermi e di corsa. */
export const gleam = { t: 0 };
export class Coat extends MaterialPluginBase {
  constructor(m: Skin) { super(m, 'DcCoat', 190, { DCCOAT: false }); this._enable(true); }
  override getClassName(): string { return 'DcCoat'; }
  override prepareDefines(d: object, _s: Scene, mesh: AbstractMesh): void { (d as Record<string, boolean>).DCCOAT = mesh.useVertexColors; }
  override getUniforms() { return { ubo: [{ name: 'dcGleam', size: 1, type: 'float' }], fragment: '#ifdef DCCOAT\nuniform float dcGleam;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat('dcGleam', gleam.t); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: '#ifdef DCCOAT\nvarying vec4 vCp;\n#endif\n', CUSTOM_VERTEX_MAIN_END: '#ifdef DCCOAT\nvCp=vec4(position,color.a);\n#endif\n' };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCCOAT
varying vec4 vCp;
float cH(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float cN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float cK;
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `#ifdef DCCOAT
cK=vCp.w>0.97?-1.0:floor(vCp.w*16.0-0.5);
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
  else if(cK>7.5&&cK<8.5){h=0.004*cN(q*vec3(170.0,90.0,170.0));c=0.4*(cN(q*150.0)-0.5);}
  }
  float fd=1.0-smoothstep(0.0012,0.0045,px);
  dcC.rgb*=1.0+c*fd;
  vec3 dx=dFdx(vPositionW),dy=dFdy(vPositionW),r1=cross(dy,normalW),r2=cross(normalW,dx);float dt=dot(dx,r1);
  normalW=normalize(abs(dt)*normalW-sign(dt)*(dFdx(h)*r1+dFdy(h)*r2)*fd);
  // pelle, tessuti, cuoio, capelli, occhi, metallo, pelliccia: ognuno riflette a modo suo; il metallo è consumato a chiazze
  if(cK<0.5){dcRough=0.56;dcThin=vec3(0.42,0.1,0.05)*dcOn.w;}
  else if(cK<3.5){dcRough=0.93;dcThin=dcC.rgb*0.1*dcOn.w;}
  else if(cK<4.5)dcRough=0.5-0.7*c;
  else if(cK<5.5)dcRough=0.5;
  else if(cK<6.5)dcRough=0.1;
  else if(cK<7.5){float worn=cN(q*31.0)*0.6+cN(q*83.0)*0.4;dcRough=mix(0.24,0.62,worn);dcMetal=0.92;dcC.rgb*=0.84+0.3*(1.0-worn);}
  else if(cK<8.5)dcRough=0.96;
  else{dcRough=cK>12.5?0.2:0.3;dcMetal=0.5;}
}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef DCCOAT
if(cK>-0.5){
  // tenute potenziate: alone del grado e un riflesso che le percorre
  if(cK>8.5){
    float g=cK-9.0,edge=pow(1.0-clamp(dot(viewDirectionW,normalW),0.0,1.0),2.1),beat=0.8+0.2*sin(dcGleam*2.1+vCp.y*7.0);
    if(g>3.5)finalColor.rgb=mix(finalColor.rgb,surfaceAlbedo,0.55)+surfaceAlbedo*(0.22+0.2*edge)*(0.75+0.25*sin(dcGleam*1.6+vCp.y*18.0));
    else{
      vec3 tone=g<0.5?vec3(0.4,1.0,0.72):g<1.5?vec3(0.1,0.78,1.0):g<2.5?vec3(0.72,0.2,1.0):vec3(1.0,0.62,0.1);
      float power=g<0.5?0.16:0.34+(g-1.0)*0.13,wave=pow(0.5+0.5*sin(dot(vCp.xyz,vec3(11.0,15.0,8.0))-dcGleam*2.6),14.0);
      tone=dcLin(tone);finalColor.rgb+=1.3*tone*power*(0.06+1.35*edge)*beat+mix(tone,vec3(1.0),0.45)*wave*power*(g<0.5?0.5:1.25);
    }
  }}
#endif
`,
    };
  }
}
