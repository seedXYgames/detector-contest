// Finitura fotografica di edifici e oggetti costruiti: il colore resta quello scelto dal costruttore, la materia (venature,
// scandole, ruggine, intonaco scrostato) viene dalle texture, proiettate lungo gli assi del pezzo.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { Skin } from './skin';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { realAssets } from './realAssets';

/** Il materiale di ogni vertice viaggia nel canale alfa del colore: (indice + 1) / 16, 1 = nessuna texture. */

export class SurfacePlugin extends MaterialPluginBase {
  constructor(material: Skin) { super(material, 'DcSurface', 205, { DCSURF: false }); this._enable(true); }
  override getClassName(): string { return 'DcSurface'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCSURF = true; }
  override getSamplers(samplers: string[]): void { samplers.push('bAlb', 'bNor'); }
  override getAttributes(attributes: string[], _s: Scene, _m: AbstractMesh): void { if (!attributes.includes('color')) attributes.push('color'); }
  override isReadyForSubMesh(): boolean { return realAssets().build.isReady() && realAssets().buildN.isReady(); }
  override bindForSubMesh(ubo: UniformBuffer): void { ubo.setTexture('bAlb', realAssets().build); ubo.setTexture('bNor', realAssets().buildN); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vLp;\nvarying vec3 vLn;\nvarying float vSkin;\n',
      CUSTOM_VERTEX_MAIN_END: 'vLp=position;vLn=normal;\n#ifdef VERTEXCOLOR\nvSkin=color.a;\n#else\nvSkin=1.0;\n#endif\n',
    };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
varying vec3 vLp;
varying vec3 vLn;
varying float vSkin;
uniform highp sampler2DArray bAlb;
uniform highp sampler2DArray bNor;
float sH(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float sVn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(sH(i),sH(i+vec3(1,0,0)),f.x),mix(sH(i+vec3(0,1,0)),sH(i+vec3(1,1,0)),f.x),f.y),mix(mix(sH(i+vec3(0,0,1)),sH(i+vec3(1,0,1)),f.x),mix(sH(i+vec3(0,1,1)),sH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
{
  float grime=sVn(vLp*1.7)*0.6+sVn(vLp*6.0)*0.4;
  int id=int(floor(vSkin*16.0+0.5))-1;
  if(id>=0&&id<15){
    vec3 an=abs(vLn);
    // u corre in orizzontale, v in verticale (o lungo la falda)
    vec2 uv=an.y>0.86?vec2(vLp.z,vLp.x):an.x>an.z?vec2(vLp.z,an.y>0.5?length(vLp.xy)*sign(vLp.y+100.0):vLp.y):vec2(vLp.x,an.y>0.5?length(vLp.zy):vLp.y);
    float sc=id==1?0.37:id==3?0.42:id==2?0.3:id==5?0.4:id==4?0.5:id==6?0.8:id==7?0.34:id==8?0.62:id==9?1.4:id==10?0.6:id==11?0.5:id==12?0.42:id==13?0.7:id==14?0.9:0.55;
    if(id==6||id==14)uv=uv.yx;
    vec3 q=vec3(uv*sc,float(id));
    vec3 t=texture(bAlb,q).rgb,n=texture(bNor,q).rgb;
    if(id==2)t=mix(vec3(0.5),t,0.5);
    float m=0.5,tl=dot(t,vec3(0.3,0.59,0.11));
    float keep=id==11?0.75:id==12||id==13||id==14?0.5:id==4?0.6:id==2?0.3:id==7?0.45:id==8?0.55:id==0||id==6?0.4:0.25;
    vec3 c=dcC.rgb*mix(vec3(tl),t,keep)/m;
    // vernice scrostata: dove il tempo ha lavorato affiora il legno grigio
    if(id==1)c=mix(c,t*vec3(0.5,0.45,0.4),0.5*smoothstep(0.62,0.8,grime+0.25*(0.5-tl)));
    dcC.rgb=c;
    // rilievo: base tangente ricavata dalle derivate
    vec3 p1=dFdx(vPositionW),p2=dFdy(vPositionW);vec2 u1=dFdx(uv),u2=dFdy(uv);
    vec3 a=cross(p2,normalW),b=cross(normalW,p1),T=a*u1.x+b*u2.x,B=a*u1.y+b*u2.y;
    float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
    vec2 d=(n.xy*2.0-1.0)*1.1;
    normalW=normalize(normalW+(T*d.x+B*d.y)*k);
    // n.z è la quota del rilievo: fughe e venature profonde restano in ombra; la ruggine e l'intonaco sono opachi, piastrelle e parquet lucidi
    dcAo*=mix(1.0,smoothstep(0.1,0.85,n.z),0.7);
    float base=id==0?0.82:id==1?0.7:id==2?0.95:id==3?0.62:id==4?0.6:id==5?0.9:id==6?0.55:id==7?0.72:id==8?0.86:id==9?0.96:id==10?0.6:id==11?0.92:id==12?0.5:id==13?0.4:0.66;
    dcRough=base+0.22*(0.5-tl)+0.2*(grime-0.5)+0.12*(0.5-n.z);
    dcMetal=id==4?0.45*smoothstep(0.35,0.6,tl):0.0;
  }
  // sporco che sale da terra, colature, polvere
  dcC.rgb*=(id==2||id>=11?0.9+0.16*grime:0.74+0.42*grime)*((id==0||id==1||id==2||id==5||id==8)&&vLp.y>-0.2?0.62+0.38*smoothstep(0.0,0.9,vLp.y+0.35*grime):1.0);
}`,
    };
  }
}
