// Chi emette luce lo dichiara qui. Nel canale alfa della scena resta scritto quanto brilla: il bagliore nasce solo da lì,
// così neve, cielo e muri chiari non si accendono. Nessun passo in più da disegnare.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';

class GlowPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial, public power: number) { super(m, 'DcGlow', 220, { DCGLOW: false }); this._enable(true); }
  override getClassName(): string { return 'DcGlow'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCGLOW = true; }
  override getUniforms() { return { ubo: [{ name: 'dcGlow', size: 1, type: 'float' }], fragment: '#ifdef DCGLOW\nuniform float dcGlow;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat('dcGlow', this.power); }
  override getCustomCode(type: string): { [k: string]: string } | null { return type === 'fragment' ? { CUSTOM_FRAGMENT_MAIN_END: '#ifdef DCGLOW\ngl_FragColor.a=1.0+dcGlow;\n#endif\n' } : null; }
}
const plugins = new WeakMap<StandardMaterial, GlowPlugin>();
/** `power`: 0 = niente bagliore, 1 = lampada. Solo per materiali opachi: le fiamme, che si sommano, contano da sole. */
export function glows(m: StandardMaterial, power: number): StandardMaterial {
  const p = plugins.get(m); if (p) p.power = power; else plugins.set(m, new GlowPlugin(m, power));
  return m;
}

/** Chi è trasparente non tocca il canale; fiamme, scintille e lampi, che si sommano alla scena, vi aggiungono la loro luce. */
export function keepGlow(engine: AbstractEngine): void {
  const st = (engine as unknown as { alphaState: { setAlphaBlendFunctionParameters: (a: number, b: number, c: number, d: number, i?: number) => void } }).alphaState, set = st.setAlphaBlendFunctionParameters.bind(st);
  st.setAlphaBlendFunctionParameters = (a, b, c, d, i) => (a === 770 && b === 771 ? set(a, b, 0, 1, i) : a === 770 && b === 1 ? set(a, b, 1, 1, i) : set(a, b, c, d, i));
}
