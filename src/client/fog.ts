// Nebbia bassa: ristagna dove il terreno è più basso di ciò che ha intorno e sull'acqua, più fitta all'alba, con i raggi del sole fra gli alberi.
// La mappa delle conche si calcola una volta al mese; il resto è una formula nei materiali: nessun disegno in più della scena.
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { Scene } from '@babylonjs/core/scene';
import { heightAt, VILLAGE_R, type World } from '../shared/world';
import { on } from './effects';
import { sstep, type SkyPalette, type WeatherState } from './envMath';

/** Lato della mappa: una casella ogni 7 m circa. */
const N = 256;
/** `strength`: densità di adesso. `floor`: quanta ce n'è anche fuori dalle conche. `dir`, `rgb`: sole. `rays`: forza dei raggi, per canale. */
export const fog = {
  strength: 0, floor: 0, scale: 0, low: 0, span: 1,
  dir: [0, 1, 0] as [number, number, number], rgb: [0, 0, 0] as [number, number, number], rays: [0, 0, 0] as [number, number, number],
};
let map: RawTexture | null = null;
const blanks = new WeakMap<Scene, BaseTexture>();
const image = (scene: Scene, side: number, data: Uint8Array): RawTexture => {
  const t = RawTexture.CreateRGBATexture(data, side, side, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE; return t;
};
export function fogMap(scene: Scene): BaseTexture {
  if (map && map.getScene() === scene) return map;
  let b = blanks.get(scene); if (!b) blanks.set(scene, (b = image(scene, 1, new Uint8Array(4))));
  return b;
}

/** Media mobile lungo righe e colonne, `r` caselle per parte. */
function blur(a: Float32Array, r: number): Float32Array {
  let from = a;
  for (const [along, across] of [[1, N], [N, 1]]) {
    const to = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {
      const at = (i: number) => from[j * across + Math.min(N - 1, Math.max(0, i)) * along];
      let sum = 0; for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < N; i++) { to[j * across + i * along] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    from = to;
  }
  return from;
}

/** Dove ristagna la nebbia nel mondo del mese, e a che quota. */
export function layFog(world: World, scene: Scene): void {
  const G = world.grid, cell = (2 * G) / N, h = new Float32Array(N * N), wet = new Float32Array(N * N), at = (i: number) => (i + 0.5) * cell - G;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = heightAt(world, at(i), at(j));
  const pool = (x: number, z: number, near: number, far: number, much: number, level: number) => {
    const a = (v: number) => Math.min(N - 1, Math.max(0, Math.floor((v + G) / cell)));
    for (let j = a(z - far); j <= a(z + far); j++) for (let i = a(x - far); i <= a(x + far); i++) {
      const k = j * N + i, v = much * (1 - sstep(near, far, Math.hypot(at(i) - x, at(j) - z)));
      if (v > wet[k]) wet[k] = v;
      if (v > 0.5 * much) h[k] = Math.min(h[k], level);
    }
  };
  for (const p of world.ponds) pool(p.x, p.z, p.r + 4, p.r + 34, 1, p.level);
  for (const s of world.streams) for (const p of s.pts) pool(p.x, p.z, 5, 24, 0.7, p.level);
  const wide = blur(blur(h, Math.round(70 / cell)), Math.round(40 / cell)), base = blur(h, 2), much = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, town = world.arena ? 0.5 : 0.2 + 0.8 * sstep(VILLAGE_R - 8, VILLAGE_R + 40, Math.hypot(at(i), at(j)));
    much[k] = Math.max(0.85 * sstep(0.6, 5, wide[k] - base[k]), wet[k]) * town;
  }
  const soft = blur(much, 1), data = new Uint8Array(N * N * 4);
  let low = Infinity, top = -Infinity; for (const v of base) { low = Math.min(low, v); top = Math.max(top, v); }
  const span = Math.max(1, top - low);
  for (let k = 0; k < N * N; k++) { data[k * 4] = Math.round(soft[k] * 255); data[k * 4 + 1] = Math.round(((base[k] - low) / span) * 255); data[k * 4 + 3] = 255; }
  map?.dispose(); map = image(scene, N, data);
  fog.scale = 1 / (2 * G); fog.low = low; fog.span = span;
}

/** Una volta per fotogramma. In qualità bassa resta solo la nebbia del meteo e i raggi sono spenti. */
export function driftFog(hour: number, p: SkyPalette, w: WeatherState, wet: number, low: boolean): void {
  const dawn = sstep(4.3, 5.6, hour) * (1 - sstep(7.5, 10, hour)), dusk = sstep(17, 18.3, hour) * (1 - sstep(20, 22, hour));
  const clock = low ? 0 : 0.1 + 0.9 * dawn + 0.3 * dusk + 0.35 * p.night * (1 - dawn);
  fog.strength = on.fog * Math.min(1.2, (clock + 0.7 * w.fog + 0.2 * wet) * (1 - 0.45 * w.wind)); fog.floor = Math.min(0.6, w.fog);
  const beam = p.lightIsSun ? Math.max(0, p.lightIntensity - 0.12) / 0.7 : 0, rays = low ? 0 : on.rays * (0.12 + 0.28 * dawn + 0.18 * dusk + 0.1 * w.fog) * Math.min(1, beam * 1.6);
  for (let k = 0; k < 3; k++) { fog.dir[k] = p.lightDir[k]; fog.rgb[k] = p.lightColor[k] * beam; fog.rays[k] = p.lightColor[k] * rays; }
}

/** Nel vertice si legge la mappa sotto il punto e a metà strada: così non si toglie posto alle trame dei materiali. */
export const FOG_VERTEX = 'uniform sampler2D airMap;\nvarying vec4 vAirF;\n';
export const FOG_VERTEX_END = `
#ifdef DCAIR
{
  vec2 fA=texture2D(airMap,worldPos.xz*airG.x+0.5).rg,fB=texture2D(airMap,mix(airEye.xy,worldPos.xz,0.45)*airG.x+0.5).rg;
  vAirF=vec4(fA.r,fA.g*airG.z+airG.y,fB.r,fB.g*airG.z+airG.y);
}
#endif
`;
/** Nebbia attraversata dallo sguardo, sommata su tre punti del tragitto. I primi 10 metri restano sempre puliti: lì si cerca e si scava. */
export const FOG_FRAGMENT = `
#if defined(DCAIR) && defined(FOG)
if(airM.x>0.001){
  vec3 fV=vPositionW-vEyePosition.xyz;float fL=length(fV);
  if(fL>10.0){
    float f1=max(vAirF.x,airM.y),f0=max(vAirF.z,airM.y);
    vec3 fH=exp(-0.24*max(vec3(vEyePosition.y+fV.y*10.0/fL-vAirF.w,vEyePosition.y+fV.y*0.55-vAirF.w,vPositionW.y-vAirF.y)-0.8,vec3(0.0)));
    float fD=airM.x*0.021*min(fL-10.0,130.0)*(f0*(fH.x*0.22+fH.y*0.38)+f1*fH.z*0.4);
    if(fD>0.004){
      // banchi lenti portati dal vento
      float fB=aVn(vPositionW.xz*0.021+airM.zw)*0.65+aVn(vPositionW.xz*0.063-airM.zw*1.7)*0.35;
      float fS=pow(max(dot(fV/fL,airS.xyz),0.0),5.0);
      color.rgb=mix(color.rgb,vFogColor*1.15+airC.rgb*(0.05+0.3*fS),min(1.0-exp(-fD*(0.35+1.3*fB)),0.72));
    }
  }
}
#endif`;
