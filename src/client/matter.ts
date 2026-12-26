// Materia condivisa da terreno, piante ed edifici: neve e bagnato, vento, foschia bassa, acqua, erba e foglie vicine alla telecamera.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { Skin } from './skin';
import { pool } from './mirror';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import { MUSEUM, STATION, WAREHOUSE } from '../shared/world';
import { torchLit } from './torch';

/** Stato dell'aria, aggiornato una volta per fotogramma. `mist`: intensità, quota del suolo, deriva dei banchi. */
export const air = { snow: 0, wet: 0, village: 0, windX: 0, windZ: 0, time: 0, mist: [0, 0, 0, 0] as [number, number, number, number], sky: [0.3, 0.4, 0.6] as [number, number, number] };
type Flags = Record<string, boolean>;

export const NOISE_GLSL = `
float aH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float aVn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(aH(i),aH(i+vec2(1.0,0.0)),f.x),mix(aH(i+vec2(0.0,1.0)),aH(i+vec2(1.0,1.0)),f.x),f.y);}
`;
/** Sotto i tetti non nevica e non piove: stazione, magazzino, Hall of Fame con il suo portico. Lati, quota del tetto. */
const ROOFS: [number, number, number, number, number][] = [
  [STATION.x0 - 0.5, STATION.x1 + 0.5, STATION.z0 - 1, STATION.z1 + 1, 3.25], [WAREHOUSE.x0 - 0.5, WAREHOUSE.x1 + 0.5, WAREHOUSE.z0 - 0.5, WAREHOUSE.z1 + 0.5, 3.3], [MUSEUM.x0 - 0.5, MUSEUM.x1 + 0.5, MUSEUM.z0 - 0.5, MUSEUM.z1 + 2, 4.3],
];
/** Fascia in cui la neve si dirada verso i muri: da dentro a fuori dal filo del tetto, in metri. */
const EDGE = [-0.42, 0.8] as const;
const num = (v: number): string => v.toFixed(2);
const UNDER_ROOF = `airA.z*max(max(${roof(ROOFS[0])},${roof(ROOFS[1])}),${roof(ROOFS[2])})`;
function roof([x0, x1, z0, z1, y]: [number, number, number, number, number]): string { return `roofIn(${[x0, x1, z0, z1, y].map(num).join(',')})`; }
/** Bordo mosso: grandi lingue di neve portate dal vento e grana fine. */
const ROOF_GLSL = `
float roofIn(float x0,float x1,float z0,float z1,float y){
  vec2 p=vPositionW.xz;float d=length(max(vec2(max(x0-p.x,p.x-x1),max(z0-p.y,p.y-z1)),0.0))+min(max(max(x0-p.x,p.x-x1),max(z0-p.y,p.y-z1)),0.0);
  if(d>1.8||vPositionW.y>y)return 0.0;
  d+=(aVn(p*0.8)-0.5)*0.85+(aVn(p*2.6+4.0)-0.5)*0.4+(aVn(p*11.0)-0.5)*0.18;
  return 1.0-smoothstep(${num(EDGE[0])},${num(EDGE[1])},d);
}
`;
/** Vicino ai muri di un edificio, dove la neve non si posa: niente orme. */
export const sheltered = (x: number, z: number): boolean => ROOFS.some(([x0, x1, z0, z1]) => x > x0 - 0.25 && x < x1 + 0.25 && z > z0 - 0.25 && z < z1 + 0.25);

class AirPlugin extends MaterialPluginBase {
  constructor(m: Skin, private threshold: number, private sway: number) { super(m, 'DcAir', 211, { DCAIR: false }); this._enable(true); }
  override getClassName(): string { return 'DcAir'; }
  override prepareDefines(d: object): void { (d as Flags).DCAIR = true; }
  override getUniforms() {
    return { ubo: ['airA', 'airW', 'airM'].map((name) => ({ name, size: 4, type: 'vec4' })), vertex: '#ifdef DCAIR\nuniform vec4 airW;\n#endif\n', fragment: '#ifdef DCAIR\nuniform vec4 airA;\nuniform vec4 airM;\n#endif\n' };
  }
  override bindForSubMesh(u: UniformBuffer): void {
    u.updateFloat4('airA', air.snow, air.wet, air.village, this.threshold);
    u.updateFloat4('airW', air.windX, air.windZ, air.time, this.sway);
    u.updateFloat4('airM', air.mist[0], air.mist[1], air.mist[2], air.mist[3]);
  }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return {
      // vento: oscillazione lenta più un tremolio rapido, sfasati per posizione
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef DCAIR
if(airW.w>0.0){
  float aY=max(positionUpdated.y,0.0),aK=airW.w*aY*sqrt(aY),aP=dot(worldPos.xz,vec2(0.113,0.071));
  float aG=0.55+sin(airW.z*1.15+aP)+0.45*sin(airW.z*2.7+aP*2.3),aF=sin(airW.z*6.3+worldPos.x*2.1+worldPos.z*1.7+worldPos.y*1.3);
  worldPos.xz+=airW.xy*aG*aK+vec2(-airW.y,airW.x)*aF*aK*0.22;
  worldPos.y-=length(airW.xy)*abs(aG)*aK*0.12;
}
#endif`,
    };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCAIR\n${NOISE_GLSL}${ROOF_GLSL}float airOut;\n#endif\n`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef DCAIR
airOut=1.0-${UNDER_ROOF};
#ifdef DCGROUND
airOut*=1.0-vGw.z;
#endif
float airSn=airA.x*airOut*smoothstep(airA.w,airA.w+0.3,normalW.y);
dcC.rgb=mix(dcC.rgb*(1.0-0.26*airA.y*airOut),vec3(0.80,0.86,0.95)*(0.86+0.2*aVn(vPositionW.xz*0.55)*aVn(vPositionW.xz*0.13+7.0)+0.06*aVn(vPositionW.xz*9.0)),airSn*0.92);
// il bagnato lucida ciò che guarda in su, la neve spegne il metallo
dcRough=mix(dcRough*(1.0-0.55*airA.y*airOut*smoothstep(-0.3,0.6,normalW.y)),0.7,airSn);dcMetal*=1.0-airSn;dcAo=mix(dcAo,1.0,airSn*0.7);
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
#ifdef DCAIR
// foschia che ristagna nelle conche e tra i tronchi: banchi lenti, più fitti in basso
if(airM.x>0.001){
  float md=distance(vEyePosition.xyz,vPositionW),mb=aVn(vPositionW.xz*0.021+airM.zw)*0.65+aVn(vPositionW.xz*0.063-airM.zw*1.7)*0.35;
  float mk=airM.x*smoothstep(0.24,0.77,mb)*exp(-max(vPositionW.y-airM.y-1.5,0.0)*0.19)*smoothstep(6.0,48.0,md)*(1.0-0.6*smoothstep(200.0,600.0,md));
  finalColor.rgb=mix(finalColor.rgb,vFogColor*1.15,clamp(mk*(1.0-dcOn2.z),0.0,0.75));
}
#endif`,
    };
  }
}

/** Materiale dell'ambiente: riceve torce, meteo e foschia. `sway` = quanto il vento lo piega. */
export function airy(name: string, scene: Scene, threshold = 0.35, sway = 0): Skin {
  const m = new Skin(name, scene);
  torchLit(m); new AirPlugin(m, threshold, sway);
  return m;
}

/** Fascia in cui l'albero vero e il suo quadro si danno il cambio punto per punto: centro, raggio, larghezza. */
export const swap = { x: 0, z: 0, r: 0, band: 1, eyeX: 0, eyeZ: 0 };
/** Rimpicciolendo, le foglie ritagliate perdono opacità e la chioma si svuota: si compensa con il livello della mipmap. */
export const KEEP_LEAVES: { [k: string]: string } = {
  '!if\\s*\\(alpha<ALPHATESTVALUE\\)': `vec2 kX=dFdx(vAlbedoUV)*vec2(textureSize(albedoSampler,0)),kY=dFdy(vAlbedoUV)*vec2(textureSize(albedoSampler,0));
if(alpha*(1.0+0.25*max(0.0,0.5*log2(max(1e-8,max(dot(kX,kX),dot(kY,kY))))))<ALPHATESTVALUE)`,
};
/** Ciò che sta fra telecamera e personaggio si dirada, il sottobosco sfuma in lontananza, le foglie lasciano passare un po' di luce. */
export class FoliagePlugin extends MaterialPluginBase {
  /** Distanza oltre cui sfuma (0 = mai). */
  end = 0;
  constructor(m: Skin, private near: number, private leaves: boolean, private soft: boolean, private tree = false, private thin = false) { super(m, 'DcFoliage', 200, { DCFOL: false, DCFOLLEAF: false, DCFOLSOFT: false, DCFOLTREE: false, DCFOLTHIN: false }); this._enable(true); }
  override getClassName(): string { return 'DcFoliage'; }
  override prepareDefines(d: object): void { const f = d as Flags; f.DCFOL = true; f.DCFOLLEAF = this.leaves; f.DCFOLSOFT = this.soft; f.DCFOLTREE = this.tree; f.DCFOLTHIN = this.thin; }
  override getUniforms() { return { ubo: [{ name: 'dcFade', size: 4, type: 'vec4' }, { name: 'dcTree', size: 4, type: 'vec4' }], fragment: '#ifdef DCFOL\nuniform vec4 dcFade;\nuniform vec4 dcTree;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat4('dcFade', this.end > 0 ? this.end : 1e6, this.near, 0, 0); u.updateFloat4('dcTree', swap.x, swap.z, swap.r, swap.band); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    return type !== 'fragment' ? null : {
      ...(this.leaves ? KEEP_LEAVES : {}),
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
#ifdef DCFOL
float fD=distance(vEyePosition.xyz,vPositionW),fH=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
if(fD>dcFade.x*(0.72+0.28*fH)||fD<dcFade.y+0.5*fH)discard;
#ifdef DCFOLTREE
if((distance(vPositionW.xz,dcTree.xy)-dcTree.z)/dcTree.w+1.0>fH)discard;
#endif
#endif`,
      // foglie e steli lasciano passare la luce; chi sta di taglio si gira appena verso chi guarda, così non diventa nero
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#if defined(DCFOLSOFT) || defined(DCFOLTHIN)
{
#ifdef DCFOLLEAF
  if(vAlbedoUV.x>0.5)
#endif
  {
    vec3 tl=normalize(vEyePosition.xyz-vPositionW);
    normalW=normalize(normalW+tl*max(0.0,0.2-dot(normalW,tl)));
    dcThin=vec3(0.95,1.15,0.35)*dcOn.w;dcGloss=0.1;
  }
}
#endif`,
    };
  }
}

/** Acqua viva: increspature, cielo riflesso di taglio, fondo che traspare guardando in basso. */
export class WaterPlugin extends MaterialPluginBase {
  constructor(m: Skin) { super(m, 'DcWater', 205, { DCWATER: false }); this._enable(true); }
  override getClassName(): string { return 'DcWater'; }
  override prepareDefines(d: object): void { (d as Flags).DCWATER = true; }
  override getSamplers(s: string[]): void { s.push('dcMirror'); }
  override getUniforms() { const u = '#ifdef DCWATER\nuniform vec4 dcWat;\nuniform vec4 dcPool;\n#endif\n'; return { ubo: ['dcWat', 'dcPool'].map((name) => ({ name, size: 4, type: 'vec4' })), vertex: u, fragment: u }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat4('dcWat', air.sky[0], air.sky[1], air.sky[2], air.time); u.updateFloat4('dcPool', pool.px, pool.py, pool.level, pool.on); u.setTexture('dcMirror', pool.image); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    // `color.a` del vertice = profondità in metri: vicino alla riva l'onda si spegne e l'acqua si fa sottile
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'varying float vWDep;\n', CUSTOM_VERTEX_MAIN_END: '#ifdef VERTEXCOLOR\nvWDep=color.a;\n#else\nvWDep=9.0;\n#endif\n', CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef DCWATER
#ifdef VERTEXCOLOR
{float t=dcWat.w;vec2 p=worldPos.xz;worldPos.y+=clamp(color.a*1.6,0.0,1.0)*(0.026*sin(dot(p,vec2(0.92,0.55))*1.5+t*1.5)+0.018*sin(dot(p,vec2(-0.4,1.1))*2.3+t*2.1)+0.012*sin(dot(p,vec2(1.3,-0.7))*3.4-t*2.9));}
#endif
#endif` };
    return type !== 'fragment' ? null : {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCWATER\n${NOISE_GLSL.replace(/aH\(/g, 'wH(').replace(/aVn\(/g, 'wVn(')}\nuniform sampler2D dcMirror;\nvarying float vWDep;\nfloat wFres,wDep,wFoam;\n// rete di luce sul fondo: due trame che scorrono in versi opposti, chiare dove si toccano\nfloat wNet(vec2 p,float t){float a=abs(wVn(p*1.9+vec2(t*0.23,-t*0.17))-wVn(p*1.9+vec2(7.3-t*0.19,t*0.21))),b=abs(wVn(p*3.7+vec2(-t*0.31,t*0.13))-wVn(p*3.7+vec2(t*0.27,5.1+t*0.22)));return pow(1.0-min(a*2.6,1.0),7.0)+0.6*pow(1.0-min(b*2.6,1.0),7.0);}\n#endif\n`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef DCWATER
{
  vec2 p=vPositionW.xz;float t=dcWat.w;
  vec2 g=(vec2(wVn(p*0.8+vec2(t*0.21,t*0.12)),wVn(p*0.8+vec2(17.0-t*0.16,t*0.19)))-0.5)*0.22+(vec2(wVn(p*2.9-vec2(t*0.42,t*0.1)),wVn(p*2.9+vec2(31.0,-t*0.37)))-0.5)*0.13;
  vec2 flow=vec2(0.78,-0.63);
  vec2 q=vec2(dot(p,flow),dot(p,vec2(-flow.y,flow.x)));
  float swell=wVn(q*vec2(0.42,0.83)-vec2(t*0.24,0.0));
  q+=vec2(swell*0.9,0.35*sin(q.x*0.8+t*0.42));
  float fine=1.0-smoothstep(12.0,65.0,distance(vPositionW,vEyePosition.xyz));
  float crest=wVn(q*vec2(3.2,9.0)-vec2(t*1.3,0.0));
  g+=flow*(swell-0.5)*0.17+fine*vec2(crest-0.5,wVn(q*vec2(11.0,4.0)+t*0.83)-0.5)*0.19;
  dcC.rgb*=mix(vec3(0.42,0.78,0.98),vec3(1.02,1.45,1.34),swell);
  dcC.rgb+=vec3(0.25,0.37,0.34)*smoothstep(0.69,0.94,crest)*smoothstep(0.45,0.8,swell)*fine;
  wDep=1.0;wFoam=0.0;
#ifdef VERTEXCOLOR
  wDep=vWDep;
  // tre treni d'onda che si incrociano, con creste più chiare
  float calm=clamp(wDep*2.2,0.0,1.0);
  vec2 d1=vec2(0.86,0.51),d2=vec2(-0.34,0.94),d3=vec2(0.88,-0.47);
  float a1=dot(p,d1)*2.4+t*1.7+wVn(p*0.5)*3.0,a2=dot(p,d2)*3.9+t*2.3+wVn(p*0.7+9.0)*2.6,a3=dot(p,d3)*6.7-t*3.1+wVn(p*1.1+4.0)*2.2;
  g+=calm*(d1*cos(a1)*0.2+d2*cos(a2)*0.15+d3*cos(a3)*0.1);
  float top=sin(a1)*0.45+sin(a2)*0.33+sin(a3)*0.22;
  dcC.rgb*=1.0+0.22*top*calm;
  // risacca: l'orlo avanza e si ritira, lasciando righe di schiuma
  float lap=0.045*sin(t*0.85+wVn(p*0.6)*6.3),lace=wVn(p*7.0+vec2(t*0.35,-t*0.2))*0.6+wVn(p*17.0-t*0.3)*0.4,dw=wDep+lap;
  wFoam=smoothstep(0.075,0.0,abs(dw-0.06))*smoothstep(0.34,0.6,lace)+0.55*smoothstep(0.045,0.0,abs(dw-0.2-0.03*sin(t*0.6+p.x)))*smoothstep(0.48,0.72,lace)+0.35*smoothstep(0.72,0.98,top)*smoothstep(0.52,0.75,lace)*calm*fine;
  dcC.rgb=mix(dcC.rgb*vec3(1.5,1.42,1.12),dcC.rgb,smoothstep(0.0,0.55,wDep));
  wDep=dw;
#endif
  normalW=normalize(vec3(g.x,1.0,g.y));
  wFres=0.03+0.97*pow(1.0-max(dot(viewDirectionW,normalW),0.0),4.0);dcRough=0.16;dcAo=1.0;dcC.a=1.0;
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef DCWATER
{
  vec3 wR=reflect(-viewDirectionW,normalW);wR.y=abs(wR.y);
  vec3 sky=mix(dcSkyH.rgb,dcSkyZ.rgb,pow(wR.y,0.5));
  // rive e boschi scuri che si specchiano dove manca il riflesso vero
  float banks=wVn(wR.xz*4.0+vPositionW.xz*0.055);
  sky=mix(sky,dcSkyZ.rgb*vec3(0.06,0.1,0.07),smoothstep(0.4,0.0,wR.y)*banks*0.75);
  // lo specchio più vicino riflette la scena vera, piegata dalle onde: di più lontano dalla riva
  if(dcPool.w>0.5&&abs(vPositionW.y-dcPool.z)<0.14){
    float wd=distance(vPositionW,vEyePosition.xyz);
    vec4 wm=texture2D(dcMirror,clamp(gl_FragCoord.xy*dcPool.xy+normalW.xz*vec2(0.16,0.3)*clamp(wDep*2.0,0.15,1.0)/(1.0+wd*0.05),vec2(0.002),vec2(0.998)));
    sky=mix(sky,wm.rgb,clamp(wm.a,0.0,1.0));
  }
  finalColor.a=mix(0.72,0.98,clamp(wFres*1.6,0.0,1.0));
#ifdef VERTEXCOLOR
  if(dcOn2.y>0.0&&wDep<1.7){
    // si disegnano dove lo sguardo tocca il fondo; svaniscono in profondità, all'ombra, di notte e col cielo coperto
    vec2 wb=vPositionW.xz-viewDirectionW.xz/max(viewDirectionW.y,0.25)*wDep*0.7;
    finalColor.rgb+=dcSunC.rgb*vec3(0.75,1.0,0.9)*wNet(wb,dcWat.w)*0.5*smoothstep(0.03,0.2,wDep)*exp(-wDep*1.9)*dcSh*dcOn2.w*(1.0-smoothstep(14.0,40.0,distance(vPositionW,vEyePosition.xyz)));
  }
#endif
  finalColor.rgb=mix(finalColor.rgb,sky,clamp(wFres,0.0,1.0));
#ifdef VERTEXCOLOR
  finalColor.a*=mix(0.35,1.0,smoothstep(0.02,0.5,wDep));
  finalColor.rgb=mix(finalColor.rgb,dcSkyH.rgb*0.75+vec3(0.12)*dcOn2.w,clamp(wFoam,0.0,0.85));finalColor.a=max(finalColor.a,wFoam*0.8);
  finalColor.a*=smoothstep(0.0,0.13,wDep);
#endif
}
#endif`,
    };
  }
}
