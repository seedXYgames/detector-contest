// Bordo di cielo: un filo di luce, del colore che ha il cielo in quel momento, su ciò che guarda in alto. Stacca personaggi, animali
// e ritrovamenti dallo sfondo. Non gira tutto intorno, quindi non diventa un contorno; di notte e al chiuso quasi sparisce.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { on } from './effects';
import { mix, type SkyPalette } from './envMath';

const rim = { rgb: [0, 0, 0] as [number, number, number], indoors: 0 };
/** `day`: 0 notte, 1 giorno. `indoors`: chi gioca ha un tetto sopra la testa. */
export function aimRim(p: SkyPalette, day: number, cloud: number, indoors: boolean, dt: number): void {
  rim.indoors = mix(rim.indoors, indoors ? 1 : 0, 1 - Math.exp(-dt * 4));
  const c = [0, 1, 2].map((k) => p.horizon[k] * 0.5 + p.zenith[k] * 0.5 + p.sunGlow[k] * p.sunGlowAmount * 0.5), top = Math.max(0.001, ...c);
  // conta la tinta, non quanto è chiaro il cielo: la forza la danno l'ora, le nuvole e il tetto
  const force = mix(0.06, 1, day) * (1 - 0.35 * cloud) * (1 - 0.9 * rim.indoors);
  for (let k = 0; k < 3; k++) rim.rgb[k] = mix(c[k] / top, 1, 0.2) * force;
}

export const RIM_UBO = { name: 'dcRim', size: 4, type: 'vec4' };
export const RIM_UNIFORM = 'uniform vec4 dcRim;\n';
export function bindRim(u: UniformBuffer): void { u.updateFloat4('dcRim', ...rim.rgb, on.rim); }
/** Somma il bordo a `color`: `force` = quanto, `own` = quanto prende il colore della superficie, `plain` = quanto resta puro cielo. */
export const rimGlsl = (force: string, own: number, plain: number): string =>
  `color.rgb+=(baseColor.rgb*${own.toFixed(3)}+${plain.toFixed(3)})*dcRim.rgb*(pow(1.0-clamp(dot(viewDirectionW,normalW),0.0,1.0),3.0)*smoothstep(-0.1,0.7,normalW.y)*(${force}));`;

/** Animali. */
export class RimPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcRim', 213, { DCRIM: false }); this._enable(true); }
  override getClassName(): string { return 'DcRim'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCRIM = true; }
  override getUniforms() { return { ubo: [RIM_UBO], fragment: `#ifdef DCRIM\n${RIM_UNIFORM}#endif\n` }; }
  override bindForSubMesh(u: UniformBuffer): void { bindRim(u); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef DCRIM\nif(dcRim.w>0.5)${rimGlsl('0.6', 0.6, 0.1)}\n#endif\n` };
  }
}
