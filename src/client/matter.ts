// Materia condivisa da terreno, piante ed edifici: neve e bagnato, vento, foschia bassa, acqua, erba e foglie vicine alla telecamera.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import { CANOPY, MUSEUM, STATION, WAREHOUSE, WING } from '../shared/world';
import { on } from './effects';
import { fog, FOG_FRAGMENT, fogMap, FOG_VERTEX, FOG_VERTEX_END } from './fog';
import { mirror, mirrorMap, UPSTREAM } from './reflection';
import { torchLit } from './torch';

/** Stato dell'aria, aggiornato una volta per fotogramma. `drift`: deriva dei banchi di nebbia. */
export const air = { snow: 0, wet: 0, village: 0, windX: 0, windZ: 0, time: 0, drift: [0, 0] as [number, number], sky: [0.3, 0.4, 0.6] as [number, number, number] };
/** Luce del sole che arriva sul fondo dell'acqua, per canale: zero di notte e col cielo coperto. */
export const caustics: [number, number, number] = [0, 0, 0];
type Flags = Record<string, boolean>;

export const NOISE_GLSL = `
float aH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float aVn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(aH(i),aH(i+vec2(1.0,0.0)),f.x),mix(aH(i+vec2(0.0,1.0)),aH(i+vec2(1.0,1.0)),f.x),f.y);}
`;
/** Sotto i tetti non nevica e non piove: stazione, magazzino, Hall of Fame con il suo portico, tettoia dei caddy. Lati, quota del tetto. */
const ROOFS: [number, number, number, number, number][] = [
  [STATION.x0 - 0.5, STATION.x1 + 0.5, STATION.z0 - 1, STATION.z1 + 1, 3.25], [CANOPY.x0 - 0.5, CANOPY.x1, CANOPY.z0, CANOPY.z1, 2.9], [WAREHOUSE.x0 - 0.5, WAREHOUSE.x1 + 0.5, WAREHOUSE.z0 - 0.5, WAREHOUSE.z1 + 0.5, 3.3], [MUSEUM.x0 - 0.5, MUSEUM.x1 + 0.5, MUSEUM.z0 - 0.5, MUSEUM.z1 + 2, 4.3], [WING.x0, WING.x1 + 0.3, WING.z0 - 0.3, WING.z1 + 0.3, 4.3],
];
/** Fascia in cui la neve si dirada verso i muri: da dentro a fuori dal filo del tetto, in metri. */
const EDGE = [-0.42, 0.8] as const;
const num = (v: number): string => v.toFixed(2);
const UNDER_ROOF = `airA.z*${ROOFS.map(roof).reduce((a, b) => `max(${a},${b})`)}`;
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
  constructor(m: StandardMaterial, private threshold: number, private sway: number, private vehicle: boolean) { super(m, 'DcAir', 211, { DCAIR: false, DCVEHICLE: false }); this._enable(true); }
  override getClassName(): string { return 'DcAir'; }
  override prepareDefines(d: object): void { (d as Flags).DCAIR = true; (d as Flags).DCVEHICLE = this.vehicle; }
  override getUniforms() {
    return { ubo: ['airA', 'airW', 'airM', 'airG', 'airEye', 'airS', 'airC'].map((name) => ({ name, size: 4, type: 'vec4' })), vertex: '#ifdef DCAIR\nuniform vec4 airW;\nuniform vec4 airG;\nuniform vec4 airEye;\n#endif\n', fragment: '#ifdef DCAIR\nuniform vec4 airA;\nuniform vec4 airM;\nuniform vec4 airS;\nuniform vec4 airC;\n#endif\n' };
  }
  override getSamplers(samplers: string[]): void { samplers.push('airMap'); }
  override bindForSubMesh(u: UniformBuffer, scene: Scene): void {
    u.updateFloat4('airA', air.snow, air.wet, air.village, this.threshold);
    u.updateFloat4('airW', air.windX, air.windZ, air.time, this.sway);
    u.updateFloat4('airM', fog.strength, fog.floor, air.drift[0], air.drift[1]);
    const eye = scene.activeCamera?.globalPosition;
    u.updateFloat4('airEye', eye?.x ?? 0, eye?.z ?? 0, 0, 0);
    u.updateFloat4('airG', fog.scale, fog.low, fog.span, 0);
    u.updateFloat4('airS', fog.dir[0], fog.dir[1], fog.dir[2], 0); u.updateFloat4('airC', fog.rgb[0], fog.rgb[1], fog.rgb[2], 0);
    u.setTexture('airMap', fogMap(scene));
  }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef DCAIR\n${FOG_VERTEX}#endif
#ifdef DCVEHICLE
varying vec3 vBody;
#endif
`, CUSTOM_VERTEX_MAIN_END: FOG_VERTEX_END + `
#ifdef DCVEHICLE
vBody=position;
#endif
`,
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
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCAIR\n${NOISE_GLSL}${ROOF_GLSL}varying vec4 vAirF;\nfloat airOut;
#endif
#ifdef DCVEHICLE
varying vec3 vBody;
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef DCAIR
airOut=1.0-${UNDER_ROOF};
#ifdef DCGROUND
airOut*=1.0-vGw.z;
#endif
#ifdef DCVEHICLE
airOut*=max(step(1.76,vBody.y),max(smoothstep(.53,.69,vBody.z),smoothstep(.72,.86,-vBody.z)));
#endif
float airSn=airA.x*airOut*smoothstep(airA.w,airA.w+0.3,normalW.y);
baseColor.rgb*=1.0-0.32*airA.y*airOut;
#ifdef DCGROUND
baseColor.rgb=mix(baseColor.rgb,gSnowColor,gSnow*airOut);
#elif defined(DCVEHICLE)
if(airSn>0.){
  float bank=.58*aVn(vBody.xz*4.5)+.28*aVn(vBody.xz*14.)+.14*aVn(vBody.xz*48.);
  float cover=smoothstep(.08,.84,airSn+(bank-.5)*.8)*smoothstep(0.,.16,airSn);
  baseColor.rgb=mix(baseColor.rgb,vec3(.81,.88,.97)*(.9+.16*bank),cover);
}
#else
if(airSn>0.0)baseColor.rgb=mix(baseColor.rgb,vec3(0.80,0.86,0.95)*(0.86+0.2*aVn(vPositionW.xz*0.55)*aVn(vPositionW.xz*0.13+7.0)+0.06*aVn(vPositionW.xz*9.0)),airSn*0.92);
#endif
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: FOG_FRAGMENT,
    };
  }
}

/** Materiale dell'ambiente: riceve torce, meteo e foschia. `sway` = quanto il vento lo piega. */
export function airy(name: string, scene: Scene, threshold = 0.35, sway = 0, vehicle = false): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.specularColor.set(0.02, 0.02, 0.02); m.specularPower = 24; m.maxSimultaneousLights = 8;
  torchLit(m); new AirPlugin(m, threshold, sway, vehicle);
  return m;
}

/** Massi: chiazze larghe di muschio, dove l'acqua si ferma, e pietra scura. Nascono dal posto in cui sta il masso: non ce ne sono due uguali. */
export class RockPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcRock', 206, { DCROCK: false }); this._enable(true); }
  override getClassName(): string { return 'DcRock'; }
  override prepareDefines(d: object): void { (d as Flags).DCROCK = true; }
  override getUniforms() { return { ubo: [{ name: 'dcRock', size: 1, type: 'float' }], fragment: '#ifdef DCROCK\nuniform float dcRock;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat('dcRock', on.noise); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef DCROCK
if(dcRock>0.5){
  // le pareti prendono la quota dentro la trama: niente strisce verticali
  vec2 rp=vPositionW.xz+vPositionW.y*vec2(0.73,-0.58);
  float ra=aVn(rp*0.42),rb=aVn(rp*1.7+5.0),rl=dot(baseColor.rgb,vec3(0.3,0.59,0.11));
  float moss=smoothstep(0.5,0.74,ra*0.6+rb*0.4+0.2*(normalW.y-0.3)),dark=smoothstep(0.52,0.2,ra*0.7+rb*0.3);
  baseColor.rgb=mix(baseColor.rgb*mix(vec3(1.0),vec3(0.74,0.74,0.79),dark),vec3(0.66,0.82,0.3)*(0.07+0.92*rl),moss*0.74);
}
#endif` };
  }
}

/** Fascia in cui l'albero vero e il suo quadro si danno il cambio punto per punto: centro, raggio, larghezza. */
export const swap = { x: 0, z: 0, r: 0, band: 1, eyeX: 0, eyeZ: 0 };
/** Rimpicciolendo, le foglie ritagliate perdono opacità e la chioma si svuota: si compensa con il livello della mipmap. */
export const KEEP_LEAVES: { [k: string]: string } = {
  '!if\\s*\\(\\s*baseColor\\.a\\s*<\\s*alphaCutOff\\s*\\)': `vec2 kX=dFdx(vDiffuseUV)*vec2(textureSize(diffuseSampler,0)),kY=dFdy(vDiffuseUV)*vec2(textureSize(diffuseSampler,0));
if(baseColor.a*(1.0+0.25*max(0.0,0.5*log2(max(1e-8,max(dot(kX,kX),dot(kY,kY))))))<alphaCutOff)`,
};
/** Ciò che sta fra telecamera e personaggio si dirada, il sottobosco sfuma in lontananza, le foglie lasciano passare un po' di luce. */
export class FoliagePlugin extends MaterialPluginBase {
  /** Distanza oltre cui sfuma (0 = mai). */
  end = 0;
  constructor(m: StandardMaterial, private near: number, private leaves: boolean, private soft: boolean, private tree = false) { super(m, 'DcFoliage', 200, { DCFOL: false, DCFOLLEAF: false, DCFOLSOFT: false, DCFOLTREE: false }); this._enable(true); }
  override getClassName(): string { return 'DcFoliage'; }
  override prepareDefines(d: object): void { const f = d as Flags; f.DCFOL = true; f.DCFOLLEAF = this.leaves; f.DCFOLSOFT = this.soft; f.DCFOLTREE = this.tree; }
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
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef DCFOLSOFT
{
  vec3 tl=normalize(vEyePosition.xyz-vPositionW);
#ifdef DCFOLLEAF
  if(vDiffuseUV.x>0.5)
#endif
  normalW=normalize(normalW+tl*max(0.0,0.35-dot(normalW,tl)));
}
#endif`,
    };
  }
}

/** Attorno al giocatore il prato lontano cede il posto, ciuffo per ciuffo, allo stesso prato disegnato da vicino. */
export const tufts = { x: 0, z: 0, r: 0 };
export class MeadowPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcMeadow', 208, { DCMEADOW: false }); this._enable(true); }
  override getClassName(): string { return 'DcMeadow'; }
  override prepareDefines(d: object): void { (d as Flags).DCMEADOW = true; }
  override getUniforms() { return { ubo: [{ name: 'dcTuft', size: 4, type: 'vec4' }], vertex: '#ifdef DCMEADOW\nuniform vec4 dcTuft;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat4('dcTuft', tufts.x, tufts.z, tufts.r, 0); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    return type !== 'vertex' ? null : { CUSTOM_VERTEX_UPDATE_WORLDPOS: '#ifdef DCMEADOW\nif(distance(finalWorld[3].xz,dcTuft.xy)<dcTuft.z)worldPos=vec4(0.0,-1.0e6,0.0,1.0);\n#endif\n' };
  }
}

/** Acqua viva: increspature, cielo riflesso di taglio, fondo che traspare guardando in basso. */
export class WaterPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcWater', 205, { DCWATER: false }); this._enable(true); }
  override getClassName(): string { return 'DcWater'; }
  override prepareDefines(d: object): void { (d as Flags).DCWATER = true; }
  override getSamplers(samplers: string[]): void { samplers.push('dcMirror'); }
  override getUniforms() { return { ubo: [{ name: 'dcWat', size: 4, type: 'vec4' }, { name: 'dcMir', size: 4, type: 'vec4' }, { name: 'dcNet', size: 4, type: 'vec4' }], vertex: '#ifdef DCWATER\nuniform vec4 dcWat;\n#endif\n', fragment: '#ifdef DCWATER\nuniform vec4 dcWat;\nuniform vec4 dcMir;\nuniform vec4 dcNet;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer, scene: Scene): void {
    u.updateFloat4('dcWat', air.sky[0], air.sky[1], air.sky[2], air.time);
    u.updateFloat4('dcMir', mirror.x, mirror.z, mirror.r, mirror.power); u.setTexture('dcMirror', mirrorMap(scene));
    u.updateFloat4('dcNet', caustics[0] * on.caustics, caustics[1] * on.caustics, caustics[2] * on.caustics, mirror.level);
  }
  override getCustomCode(type: string): { [k: string]: string } | null {
    // `color.r` = quanto si vede, `color.gb` = corrente; `color.a` = profondità in metri: vicino alla riva l'onda si spegne e l'acqua si fa sottile
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'varying float vWDep;\nvarying vec3 vWRun;\n', CUSTOM_VERTEX_MAIN_END: '#ifdef VERTEXCOLOR\nvWDep=color.a;vWRun=vec3(color.r,color.gb*2.0-1.0);vColor=vec4(1.0);\n#else\nvWDep=9.0;vWRun=vec3(1.0,0.0,0.0);\n#endif\n', CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef DCWATER
#ifdef VERTEXCOLOR
{float t=dcWat.w;vec2 p=worldPos.xz;worldPos.y+=clamp(color.a*1.6,0.0,1.0)*(0.026*sin(dot(p,vec2(0.92,0.55))*1.5+t*1.5)+0.018*sin(dot(p,vec2(-0.4,1.1))*2.3+t*2.1)+0.012*sin(dot(p,vec2(1.3,-0.7))*3.4-t*2.9));}
#endif
#endif` };
    return type !== 'fragment' ? null : {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCWATER\n${NOISE_GLSL.replace(/aH\(/g, 'wH(').replace(/aVn\(/g, 'wVn(')}\nuniform sampler2D dcMirror;\nvarying float vWDep;\nvarying vec3 vWRun;\nfloat wFres,wDep,wFoam,dcSh=1.0;\n#endif\n`,
      // le luci arrivano in ordine, prima il cielo e poi il sole: di quello si tiene da parte l'ombra
      '!aggShadow\\+=shadow;numLights\\+=1\\.0;': `aggShadow+=shadow;numLights+=1.0;
#ifdef DCWATER
if(numLights>1.5&&numLights<2.5)dcSh=shadow;
#endif`,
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
  diffuseColor.rgb*=mix(vec3(0.42,0.78,0.98),vec3(1.02,1.45,1.34),swell);
  diffuseColor.rgb+=vec3(0.25,0.37,0.34)*smoothstep(0.69,0.94,crest)*smoothstep(0.45,0.8,swell)*fine;
  wDep=1.0;wFoam=0.0;
#ifdef VERTEXCOLOR
  wDep=vWDep;
  // tre treni d'onda che si incrociano, con creste più chiare
  float calm=clamp(wDep*2.2,0.0,1.0);
  vec2 d1=vec2(0.86,0.51),d2=vec2(-0.34,0.94),d3=vec2(0.88,-0.47);
  float a1=dot(p,d1)*2.4+t*1.7+wVn(p*0.5)*3.0,a2=dot(p,d2)*3.9+t*2.3+wVn(p*0.7+9.0)*2.6,a3=dot(p,d3)*6.7-t*3.1+wVn(p*1.1+4.0)*2.2;
  g+=calm*(d1*cos(a1)*0.2+d2*cos(a2)*0.15+d3*cos(a3)*0.1);
  float top=sin(a1)*0.45+sin(a2)*0.33+sin(a3)*0.22;
  diffuseColor.rgb*=1.0+0.22*top*calm;
  // risacca: l'orlo avanza e si ritira, lasciando righe di schiuma
  float lap=0.045*sin(t*0.85+wVn(p*0.6)*6.3),lace=wVn(p*7.0+vec2(t*0.35,-t*0.2))*0.6+wVn(p*17.0-t*0.3)*0.4,dw=wDep+lap;
  wFoam=smoothstep(0.075,0.0,abs(dw-0.06))*smoothstep(0.34,0.6,lace)+0.55*smoothstep(0.045,0.0,abs(dw-0.2-0.03*sin(t*0.6+p.x)))*smoothstep(0.48,0.72,lace)+0.35*smoothstep(0.72,0.98,top)*smoothstep(0.52,0.75,lace)*calm*fine;
  diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.5,1.42,1.12),diffuseColor.rgb,smoothstep(0.0,0.55,wDep));
  // corrente: due copie dello stesso disegno scivolano a valle e si danno il cambio, così non si stira mai
  float run=length(vWRun.yz);
  if(run>0.02){
    float f0=fract(t*0.45),f1=fract(t*0.45+0.5),turn=abs(1.0-2.0*f0);vec2 u0=p-vWRun.yz*f0*3.2,u1=p-vWRun.yz*f1*3.2+13.7;
    float r1=mix(wVn(u0*3.3),wVn(u1*3.3),turn),r2=mix(wVn(u0*6.1+5.0),wVn(u1*6.1+5.0),turn);
    g+=run*(vec2(r1,r2)-0.5)*0.75;
    diffuseColor.rgb*=1.0+run*(r1-0.5)*0.5;
    diffuseColor.rgb+=vec3(0.2,0.3,0.29)*run*fine*smoothstep(0.56,0.8,r1*0.6+r2*0.4);
    wFoam=max(wFoam,0.85*smoothstep(0.55,0.95,run)*smoothstep(0.42,0.68,r1*0.45+r2*0.55));
  }
  wDep=dw;
#endif
  normalW=normalize(vec3(g.x,1.0,g.y));
  // di taglio il cielo si specchia forte, dall'alto debole: il fondo resta visibile
  wFres=0.1+0.88*pow(1.0-max(dot(viewDirectionW,normalW),0.0),2.6);
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef DCWATER
{
  vec3 wR=reflect(-viewDirectionW,normalW);
  vec3 wSky=mix(vFogColor*1.1,dcWat.rgb,pow(max(wR.y,0.0),0.5));
  // riflesso vero: un punto a pelo d'acqua sta nello stesso posto sullo schermo e nello specchio, le onde lo spostano
  // risalendo il torrente sfuma piano: l'immagine vale solo vicino alla quota dello stagno
  float wM=dcMir.w*(1.0-smoothstep(dcMir.z,dcMir.z+${num(UPSTREAM)},distance(vPositionW.xz,dcMir.xy)))*(1.0-smoothstep(0.4,1.6,abs(vPositionW.y-dcNet.w)));
  if(wM>0.003){
    vec2 ahead=normalize(-viewDirectionW.xz+vec2(1e-5,0.0)),push=vec2(dot(normalW.xz,vec2(ahead.y,-ahead.x)),dot(normalW.xz,ahead));
    vec2 at=gl_FragCoord.xy*0.5/vec2(textureSize(dcMirror,0))+push*vec2(0.055,0.1)/(1.0+0.05*distance(vPositionW,vEyePosition.xyz));
    wSky=mix(wSky,texture2D(dcMirror,clamp(at,vec2(0.002),vec2(0.998))).rgb,wM);
  }
#ifdef VERTEXCOLOR
  // caustiche: il sole piegato dalle onde disegna reti di luce sul fondo basso, nitide fra 10 e 40 cm e sparite a un metro
  float net=smoothstep(0.03,0.12,wDep)*(1.0-smoothstep(0.4,1.0,wDep))*clamp((dcSh-0.25)/0.75,0.0,1.0)*(1.0-smoothstep(28.0,55.0,distance(vPositionW,vEyePosition.xyz)));
  if(net>0.004&&dcNet.r>0.004){
    // il punto del fondo che si vede attraverso la superficie, poi mosso dalle onde
    vec2 b=vPositionW.xz-viewDirectionW.xz*wDep*0.75/sqrt(1.0-0.565*(1.0-viewDirectionW.y*viewDirectionW.y))+normalW.xz*0.22;float t=dcWat.w;
    b+=(vec2(wVn(b*1.7+t*0.3),wVn(b*1.7+vec2(23.0,-t*0.26)))-0.5)*0.5;
    float n1=1.0-abs(2.0*wVn(b*2.7+vec2(t*0.34,t*0.21))-1.0),n2=1.0-abs(2.0*wVn(b*3.5+vec2(11.0-t*0.27,t*0.31))-1.0);
    float lo=mix(0.74,0.4,smoothstep(0.4,1.0,wDep)),line=smoothstep(lo,1.0,n1)*0.6+smoothstep(lo,1.0,n2)*0.6;
    color.rgb+=dcNet.rgb*vec3(0.5,0.6,0.52)*line*line*net/mix(0.45,1.0,smoothstep(0.02,0.5,wDep));
  }
#endif
  color.rgb=mix(color.rgb,wSky,clamp(wFres,0.0,1.0));
  float banks=wVn(wR.xz*4.0+vPositionW.xz*0.055);
  color.rgb=mix(color.rgb,dcWat.rgb*vec3(0.16,0.29,0.26),smoothstep(0.12,0.65,wFres)*banks*0.3*(1.0-0.57*wM));
  color.a=mix(0.72,0.98,clamp(wFres*1.6,0.0,1.0));
#ifdef VERTEXCOLOR
  color.a*=mix(0.35,1.0,smoothstep(0.02,0.5,wDep));
  color.rgb=mix(color.rgb,vFogColor*0.55+vec3(0.42)*clamp(dot(vFogColor,vec3(0.5)),0.12,1.0),clamp(wFoam,0.0,0.85));color.a=max(color.a,wFoam*0.8);
  color.a*=smoothstep(0.0,0.13,wDep)*clamp(vWRun.x,0.0,1.0);
#endif
}
#endif`,
    };
  }
}
