// Suolo: colore d'insieme, peso dei materiali e shader fotografico. Usato dal terreno e dalla vegetazione.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { hash2, lerp, smoothstep, valueNoise2 } from '../shared/rng';
import { CANOPY, mineralAt, pathAt, shoreAt, DUNGEON, MUSEUM, PARKING, STATION, WAREHOUSE, WING, VILLAGE_R, type World } from '../shared/world';
import { airy, NOISE_GLSL } from './matter';
import { realAssets } from './realAssets';
import { on } from './effects';

export type C3 = [number, number, number];
const GRASS: C3 = [0.33, 0.385, 0.2], GRASS_DRY: C3 = [0.47, 0.45, 0.24], LITTER: C3 = [0.36, 0.28, 0.18], RED: C3 = [0.52, 0.33, 0.22], PATH: C3 = [0.56, 0.46, 0.33], SHORE: C3 = [0.44, 0.39, 0.28], COBBLE: C3 = [0.56, 0.53, 0.47];
export const mix3 = (a: C3, b: C3, k: number): C3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// ---------------------------------------------------------------- bosco: quanto è fitto in un punto (0..1)

const CELL = 6;
const woods = new WeakMap<World, { n: number; d: Float32Array }>();
function field(w: World): { n: number; d: Float32Array } {
  let f = woods.get(w);
  if (!f) {
    const n = Math.ceil((w.grid * 2) / CELL) + 3, raw = new Float32Array(n * n), d = new Float32Array(n * n);
    for (const t of w.trees) raw[(Math.floor((t.z + w.grid) / CELL) + 1) * n + Math.floor((t.x + w.grid) / CELL) + 1]++;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += raw[(j + b) * n + i + a] * (a || b ? 1 : 2); d[j * n + i] = Math.min(1, s / 13); }
    woods.set(w, (f = { n, d }));
  }
  return f;
}
export function woodAt(w: World, x: number, z: number): number {
  const { n, d } = field(w), fx = Math.max(0, Math.min(n - 1.001, (x + w.grid) / CELL + 0.5)), fz = Math.max(0, Math.min(n - 1.001, (z + w.grid) / CELL + 0.5));
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * n + i;
  return lerp(lerp(d[k], d[k + 1], tx), lerp(d[k + n], d[k + n + 1], tx), tz);
}

// ---------------------------------------------------------------- pittura

/** Distanza dal cuore del villaggio o, nelle arene, dalle zone di partenza. */
const hub = (w: World, x: number, z: number): number => (w.arena ? Math.min(Math.hypot(x, z - w.half + 9), Math.hypot(x, z + w.half - 9)) + 7 : Math.hypot(x, z));
const plaza = (w: World, x: number, z: number, n: number): number => {
  if (w.arena) return 0;
  // selciato in piazza e davanti alla stazione
  const front = Math.max(Math.abs(x) - STATION.x1 - 0.5, STATION.z0 - 5 - z, z - STATION.z1 - 0.8);
  // e i piazzali degli altri edifici
  const yard = (x0: number, x1: number, z0: number, z1: number) => smoothstep(0.9, 0, Math.max(x0 - x, x - x1, z0 - z, z - z1) + 0.8 * n);
  return Math.max(smoothstep(12.2, 10.6, Math.hypot(x, z) + 1.6 * n), smoothstep(0.9, 0, front + 0.8 * n),
    yard(MUSEUM.x0 - 0.8, MUSEUM.x1 + 0.8, MUSEUM.z0 - 0.6, -5), yard(WING.x0, WING.x1 + 0.6, WING.z0 - 0.4, -4.5), yard(WAREHOUSE.x0 - 0.6, WAREHOUSE.x1 + 0.6, WAREHOUSE.z0 - 0.4, -8), yard(STATION.x1, PARKING.x + 2.7, CANOPY.z0 + 0.2, PARKING.rows[PARKING.rows.length - 1] + 2), yard(DUNGEON.x0 - 0.6, -8, DUNGEON.z0 - 1, DUNGEON.z1 + 1));
};
/** Colore e pesi (r, g, b, prato aperto, terra battuta, selciato) in un punto della griglia da 1 m. */
export function paintAt(w: World, x: number, z: number): [number, number, number, number, number, number] {
  const n = valueNoise2(x / 7, z / 7, 41), g = hash2(x, z, 3), wood = woodAt(w, x, z);
  const open = 1 - smoothstep(0.22, 0.6, wood + (n - 0.5) * 0.3);
  let c = mix3(mix3(GRASS, GRASS_DRY, smoothstep(0.4, 0.9, n)), LITTER, (1 - open) * 0.75), dirt = 0;
  const lay = (to: C3, k: number, d: number) => { c = mix3(c, to, k); dirt = Math.max(dirt, d); };
  // la terra rossa si riconosce sempre: dice che terreno si sta cercando
  const red = smoothstep(0.2, 0.7, mineralAt(w, x, z)) * (0.55 + 0.3 * n);
  lay(RED, red, red * 0.8);
  let k = smoothstep(2, 0.9, pathAt(w, x, z)); lay(PATH, k * 0.9, k);
  k = smoothstep(1.9, 0.1, shoreAt(w, x, z)); lay(SHORE, k, k);
  for (const o of w.sites) if (Math.abs(o.x - x) < 9 && Math.abs(o.z - z) < 9) { k = smoothstep(7.5, 3.5, Math.hypot(o.x - x, o.z - z) + 2 * n) * 0.75; lay(PATH, k, k); }
  const v = hub(w, x, z);
  k = smoothstep(15, 9, v + 4 * n) * 0.85; lay(PATH, k, k);
  if (!w.arena && v < VILLAGE_R) c = mix3(c, GRASS, smoothstep(12, 17, v) * 0.3);
  const cobble = plaza(w, x, z, n);
  c = mix3(c, COBBLE, cobble);
  const q = 0.94 + 0.12 * g;
  return [c[0] * q, c[1] * q, c[2] * q, open, dirt, cobble];
}

// ---------------------------------------------------------------- materiale

/**
 * Cinque materiali fotografici con normale e quota propria, mescolati secondo i pesi della mappa. Dove due si incontrano vince
 * il più alto. Ogni strato è letto due volte a scala e rotazione diverse: la ripetizione non si riconosce.
 * Attributi per vertice: `gp` = coordinate del suolo in metri (sulle pareti delle buche non si stirano), `gw` = prato, terra battuta, terra scavata, selciato.
 */
class GroundPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcGround', 205, { DCGROUND: false }); this._enable(true); }
  override getClassName(): string { return 'DcGround'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCGROUND = true; }
  override getSamplers(s: string[]): void { s.push('gAlb', 'gNor'); }
  override getAttributes(a: string[], _s: Scene, _m: AbstractMesh): void { a.push('gp', 'gw'); }
  override isReadyForSubMesh(): boolean { return realAssets().ground.isReady() && realAssets().groundN.isReady(); }
  override getUniforms() { return { ubo: [{ name: 'dcCrease', size: 1, type: 'float' }], fragment: '#ifdef DCGROUND\nuniform float dcCrease;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat('dcCrease', on.contact); u.setTexture('gAlb', realAssets().ground); u.setTexture('gNor', realAssets().groundN); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'attribute vec2 gp;\nattribute vec4 gw;\nvarying vec2 vGp;\nvarying vec4 vGw;\n', CUSTOM_VERTEX_MAIN_END: 'vGp=gp;vGw=gw;\n' };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
varying vec2 vGp;
varying vec4 vGw;
uniform highp sampler2DArray gAlb;
uniform highp sampler2DArray gNor;
${NOISE_GLSL.replace(/aH\(/g, 'gH(').replace(/aVn\(/g, 'gVn(')}
void gLayer(float k,vec2 p,vec2 dx,vec2 dy,float s,float alt,out vec3 c,out vec3 n){
  c=textureGrad(gAlb,vec3(p*s,k),dx*s,dy*s).rgb;n=textureGrad(gNor,vec3(p*s,k),dx*s,dy*s).rgb;
  if(alt>0.01){
    mat2 R=mat2(0.8,0.6,-0.6,0.8);vec2 q=R*p*s*0.61+0.37,qx=R*dx*s*0.61,qy=R*dy*s*0.61;
    vec3 c2=textureGrad(gAlb,vec3(q,k),qx,qy).rgb,n2=textureGrad(gNor,vec3(q,k),qx,qy).rgb;
    n2.xy=(n2.xy*2.0-1.0)*R*0.5+0.5;c=mix(c,c2,alt);n=mix(n,n2,alt);
  }
}
vec3 gNw;float gWetK,gSnow;vec3 gSnowColor;`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
{
  vec2 gx=dFdx(vGp),gy=dFdy(vGp);
  // ogni scala del rumore si spegne quando diventa più fine di un pixel: da lontano non sfarfalla e non si calcola
  float gpx=max(length(gx),length(gy)),fA=1.0-smoothstep(0.25,0.6,gpx*0.9),fB=1.0-smoothstep(0.25,0.6,gpx*3.7);
  float alt=smoothstep(0.35,0.65,gVn(vGp*0.23)),br=fA>0.0?(gVn(vGp*0.9)-0.5)*fA:0.0,fineN=fB>0.0?(gVn(vGp*3.7)-0.5)*fB:0.0;
  float earth=smoothstep(0.3,0.7,vGw.z),dirt=max(smoothstep(0.25,0.75,vGw.y+br*0.5+fineN*0.25),earth);
  float wr=smoothstep(0.86,0.74,normalW.y+br*0.08)*(1.0-earth),wc=smoothstep(0.3,0.7,vGw.w+br*0.3)*(1.0-earth),wg=smoothstep(0.2,0.8,vGw.x+br*0.6);
  float w[5];
  w[4]=wc;w[2]=wr*(1.0-wc);float rest=max(0.0,1.0-w[4]-w[2]);w[3]=rest*dirt;rest-=w[3];w[1]=rest*wg;w[0]=rest-w[1];
  vec3 acc=vec3(0.0),nac=vec3(0.0);float tot=0.0;
  float sc[5];sc[0]=0.42;sc[1]=0.38;sc[2]=0.21;sc[3]=0.45;sc[4]=0.36;
  for(int k=0;k<5;k++){
    if(w[k]<0.02)continue;
    vec3 c,n;gLayer(float(k),vGp,gx,gy,sc[k],k==4?0.0:alt,c,n);
    float q=w[k]*pow(0.25+n.z,4.0)+w[k]*w[k]*w[k]*0.4;
    acc+=c*q;nac+=n*q;tot+=q;
  }
  acc/=tot;nac/=tot;
  float far=smoothstep(35.0,160.0,distance(vEyePosition.xyz,vPositionW));
  // la mappa dipinta dà la tinta della zona, la fotografia la materia
  vec3 macro=baseColor.rgb,grey=vec3(dot(acc,vec3(0.3,0.59,0.11)));
  vec3 det=mix(grey,acc,0.45)*4.0*macro*(0.86+0.28*gVn(vGp*0.045+3.0));
  float moss=smoothstep(0.35,0.72,alt*0.4+gVn(vGp*0.065+7.0)*0.6+br*0.24);
  float cover=(1.0-earth)*(1.0-wc)*(1.0-dirt)*smoothstep(16.0,26.0,length(vPositionW.xz));
  vec3 turf=mix(vec3(0.69,0.74,0.71),vec3(0.86,1.03,0.93),moss);
  baseColor.rgb=mix(det,macro,far*0.32)*mix(vec3(1.0),turf,cover);
  // tra i sassi e nelle conche entra meno luce; il selciato resta com'è
  if(dcCrease>0.5)baseColor.rgb*=1.0-0.34*smoothstep(0.5,0.14,nac.z)*(1.0-far)*(1.0-wc);
  vec2 gn=(nac.xy*2.0-1.0)*mix(1.25,0.35,far)*(1.0-0.6*earth);
  gSnow=0.0;gSnowColor=vec3(0.0);
  if(airA.x>0.002){
    float drift=(gVn(vGp*vec2(.26,.13)+4.)-.5)*.49+br*.29+fineN*.16;
    float fill=airA.x+drift+(.5-nac.z)*.12;
    float patches=smoothstep(.31,.87,fill);
    gSnow=mix(airA.x*.48,.66+.34*smoothstep(.52,.92,airA.x),patches)*smoothstep(0.,.16,airA.x)*smoothstep(airA.w,airA.w+.3,normalW.y);
    vec3 c5,n5;gLayer(5.0,vGp,gx,gy,0.3,alt,c5,n5);
    gSnowColor=vec3(.81,.87,.96)*(.78+.27*c5.r+.11*drift+.08*fineN);
    gn=mix(gn,(n5.xy*2.-1.)*.82,gSnow*(1.-earth));
  }
  float sn=gSnow*(1.-earth);
  gNw=normalize(normalW+vec3(gn.x,0.0,gn.y)*0.95);
  // pozze: con la pioggia l'acqua riempie le conche
  gWetK=airA.y*(1.0-sn)*(1.0-earth)*(0.35+0.65*smoothstep(0.55,0.2,nac.z)*smoothstep(0.35,0.7,gVn(vGp*0.35))*smoothstep(0.93,0.99,normalW.y));
  gNw=normalize(mix(gNw,normalW,gWetK*0.7));
}`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: 'normalW=gNw;\n',
      // il cielo si specchia nel bagnato, di più a sguardo radente
      CUSTOM_FRAGMENT_BEFORE_FOG: 'color.rgb+=vFogColor*(0.06+0.9*pow(1.0-max(dot(viewDirectionW,normalW),0.0),4.0))*gWetK*airOut*0.6;\n',
    };
  }
}
export function groundMaterial(scene: Scene): StandardMaterial { const m = airy('ground', scene, 0.2); new GroundPlugin(m); return m; }
