// Materiale di base di tutto ciò che riceve luce: PBR di Babylon (metallo e rugosità) in spazio lineare.
// I colori del gioco restano scritti come sono sempre stati, in valori da schermo: lo shader li mescola così e li porta in lineare
// una volta sola, subito prima delle luci. I plugin lavorano su queste variabili:
//   dcC = colore (da schermo) e opacità, dcRough, dcMetal, dcAo = occlusione della luce del cielo, dcThin = quanta luce lascia passare.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { has, on } from './effects';

/** Cielo e sole del momento, in lineare: servono ai riflessi, al bordo luminoso e al controluce. */
export const heaven = { zenith: [0.1, 0.2, 0.4] as [number, number, number], horizon: [0.4, 0.5, 0.6] as [number, number, number], sun: [0, 1, 0] as [number, number, number], light: [1, 1, 1] as [number, number, number], day: 1 };
/** Oltre questa luce c'è solo ciò che brilla di suo: neve e riflessi si fermano prima, il bagliore parte da qui. */
export const WHITE = 1.9;
export const linear = (v: number): number => Math.max(0, v) ** 2.2;

const DEFINITIONS = `
vec4 dcC;float dcRough,dcMetal,dcAo,dcI,dcSh,dcGloss;vec3 dcThin,dcLight;
varying vec3 vDcP;
vec3 dcLin(vec3 c){return pow(max(c,vec3(0.0)),vec3(2.2));}
float dcLum(vec3 c){return dot(c,vec3(0.3,0.59,0.11));}
float dcH(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float dcVn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(dcH(i),dcH(i+vec3(1,0,0)),f.x),mix(dcH(i+vec3(0,1,0)),dcH(i+vec3(1,1,0)),f.x),f.y),mix(mix(dcH(i+vec3(0,0,1)),dcH(i+vec3(1,0,1)),f.x),mix(dcH(i+vec3(0,1,1)),dcH(i+vec3(1,1,1)),f.x),f.y),f.z);}
// rumore a quattro ottave, -0.5..0.5: ogni ottava si spegne quando diventa più fine di un pixel, così da lontano non sfarfalla
float dcFbm(vec3 p,float px){
  float s=dcVn(p)-0.5,a=0.5,q=px*2.1;
  for(int i=0;i<3;i++){float k=1.0-smoothstep(0.25,0.6,q);if(k<=0.0)break;p=p.yzx*2.13+vec3(7.1,3.3,5.7);s+=a*k*(dcVn(p)-0.5);a*=0.5;q*=2.13;}
  return s*0.62;
}
`;

class Core extends MaterialPluginBase {
  constructor(private skin: Skin) { super(skin, 'DcCore', 100, { DCCORE: false, DCMOVES: false }); this._enable(true); }
  override getClassName(): string { return 'DcCore'; }
  override prepareDefines(d: object): void { const f = d as Record<string, boolean>; f.DCCORE = true; f.DCMOVES = this.skin.moves; }
  override getUniforms() {
    const names = ['dcBase', 'dcOn', 'dcOn2', 'dcSkyZ', 'dcSkyH', 'dcSun', 'dcSunC'];
    return { ubo: names.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: names.map((n) => `uniform vec4 ${n};\n`).join('') };
  }
  override bindForSubMesh(u: UniformBuffer): void {
    const s = this.skin, h = heaven;
    u.updateFloat4('dcBase', s.roughness ?? 0.9, s.metallic ?? 0, s.rim * on.bordo, s.boost);
    u.updateFloat4('dcOn', on.rumore * s.grain, on.rugosita, on.ao, on.controluce);
    u.updateFloat4('dcOn2', on.rilievo, on.caustiche, on.nebbia * has.fog, h.day);
    u.updateFloat4('dcSkyZ', ...h.zenith, 0); u.updateFloat4('dcSkyH', ...h.horizon, 0); u.updateFloat4('dcSun', ...h.sun, 0); u.updateFloat4('dcSunC', ...h.light, 0);
  }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return {
      // un gruppo di piante rimasto vuoto ha la tinta per istanza ma nessuna istanza: senza questa riga lo shader non si compila
      CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vDcP;\n#if defined(INSTANCESCOLOR) && !defined(INSTANCES)\nconst vec4 instanceColor=vec4(1.0);\n#endif\n',
      // ciò che si muove porta la trama con sé, il resto la prende dal posto in cui sta
      CUSTOM_VERTEX_MAIN_END: '#ifdef DCMOVES\nvDcP=positionUpdated*3.0;\n#else\nvDcP=worldPos.xyz;\n#endif\n',
    };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: DEFINITIONS,
      '!surfaceAlbedo\\*=toLinearSpace\\(albedoTexture\\.rgb\\);': 'surfaceAlbedo*=albedoTexture.rgb;',
      '!finalEmissive\\*=toLinearSpace\\(emissiveColorTex\\.rgb\\);': 'finalEmissive*=emissiveColorTex.rgb;',
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
dcC=vec4(surfaceAlbedo,alpha);dcRough=dcBase.x;dcMetal=dcBase.y;dcAo=1.0;dcThin=vec3(0.0);dcI=0.0;dcSh=1.0;dcGloss=0.6;
{
  float px=length(fwidth(vDcP));
#ifdef BUMP
  // conche e fughe del rilievo: più buie e più ruvide
  float nz=texture2D(bumpSampler,vBumpUV).z;
  dcAo=mix(1.0,smoothstep(0.35,0.98,nz),0.55);dcRough+=0.12*(1.0-nz)+0.16*(0.45-dcLum(dcC.rgb));
#endif
  if(dcOn.x>0.0){float n=dcFbm(vDcP*0.9,px*0.9),m=dcFbm(vDcP*7.0+9.0,px*7.0);dcC.rgb*=1.0+dcOn.x*(0.26*n+0.16*m);dcRough+=dcOn.x*(0.3*m+0.16*n);}
}`,
      '!ambientOcclusionOutParams aoOut;': `
if(dcOn2.x<0.5)normalW=normalize(vNormalW);
if(dcOn.y<0.5){dcRough=0.9;dcMetal*=0.5;}
if(dcOn.z<0.5)dcAo=1.0;
dcRough=clamp(dcRough,0.08,1.0);
surfaceAlbedo=min(dcLin(dcC.rgb),vec3(1.1));alpha=dcC.a;
ambientOcclusionOutParams aoOut;`,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: 'metallicRoughness=vec2(dcMetal,dcRough);\n',
      // la luce del cielo non ha un punto da cui riflettersi, e nelle fessure non arriva
      '!preInfo\\.roughness=roughness;': 'preInfo.roughness=roughness;preInfo.attenuation=0.0;',
      '!info\\.diffuse=computeHemisphericDiffuseLighting\\(([^;]*);': 'info.diffuse=computeHemisphericDiffuseLighting($1*dcAo/PI;',
      '!vec4 diffuse(\\d)=light\\d\\.vLightDiffuse;': 'vec4 diffuse$1=light$1.vLightDiffuse;dcLight=diffuse$1.rgb;',
      // controluce: ciò che è sottile si accende dal lato opposto alla luce
      '!diffuseBase\\+=info\\.diffuse\\*shadow;': 'dcI+=1.0;if(dcI==2.0)dcSh=shadow;diffuseBase+=info.diffuse*shadow+dcThin*dcLight*(preInfo.attenuation*shadow/PI)*(0.3*max(-preInfo.NdotLUnclamped,0.0)+0.5*pow(max(dot(-viewDirectionW,preInfo.L),0.0),7.0));',
      '!specularBase\\+=info\\.specular\\*shadow;': 'specularBase+=info.specular*shadow*dcGloss;',
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
finalEmissive=dcLin(finalEmissive)*dcBase.w;
vec3 dcGlow=finalEmissive;
{
  // il cielo riflesso: orizzonte chiaro, zenit più scuro, terra sotto
  vec3 r=reflect(-viewDirectionW,normalW);
  vec3 e=mix(mix(dcSkyH.rgb,dcSkyZ.rgb,pow(max(r.y,0.0),0.55)),dcSkyH.rgb*vec3(0.2,0.17,0.13),smoothstep(mix(0.02,0.5,dcRough),-mix(0.06,0.6,dcRough),r.y));
  vec4 q=dcRough*vec4(-1.0,-0.0275,-0.572,0.022)+vec4(1.0,0.0425,1.04,-0.04);
  float a4=min(q.x*q.x,exp2(-9.28*NdotV))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a4+q.zw;
  finalDiffuse+=e*(specularEnvironmentR0*ab.x+ab.y)*dcAo*mix(0.55,1.5,dcMetal);
  // bordo sottile col colore del cielo: più forte dal lato della luce, quasi niente di notte e verso terra
  if(dcBase.z>0.0){
    float f=pow(1.0-clamp(dot(viewDirectionW,normalW),0.0,1.0),4.0);
    finalDiffuse+=mix(dcSkyH.rgb,dcSunC.rgb,0.3)*f*dcBase.z*dcAo*(0.25+0.75*dcOn2.w)*smoothstep(-0.7,0.6,normalW.y)*(0.35+0.65*smoothstep(-0.3,0.8,dot(normalW,dcSun.xyz)));
  }
}`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `finalColor.rgb=min(finalColor.rgb-dcGlow,vec3(${WHITE.toFixed(2)}))+dcGlow;\n`,
      // nel canale alfa della scena viaggia la distanza dalla telecamera: la leggono occlusione e nebbia
      CUSTOM_FRAGMENT_MAIN_END: '#ifndef ALPHABLEND\ngl_FragColor.a=distance(vEyePosition.xyz,vPositionW);\n#endif\n',
    };
  }
}

export class Skin extends PBRMaterial {
  /** Trama agganciata al pezzo invece che al mondo. */
  moves = false;
  /** Quanto si sente il rumore, 0..1. */
  grain = 1;
  /** Bordo luminoso. */
  rim = 0;
  /** Quanto brilla la parte che emette luce. */
  boost = 1;
  constructor(name: string, scene: Scene) {
    super(name, scene);
    this.metallic = 0; this.roughness = 0.9; this.directIntensity = Math.PI; this.usePhysicalLightFalloff = false; this.environmentBRDFTexture = null; this.enableSpecularAntiAliasing = true;
    this.albedoColor = new Color3(1, 1, 1); this.maxSimultaneousLights = 8;
    new Core(this);
  }
  // colori e immagini in valori da schermo: la conversione è nello shader
  get diffuseColor(): Color3 { return this.albedoColor; }
  set diffuseColor(c: Color3) { this.albedoColor = c; }
  get diffuseTexture(): BaseTexture | null { return this.albedoTexture; }
  set diffuseTexture(t: BaseTexture | null) { this.albedoTexture = t; }
}
