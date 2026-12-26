// Regole comuni a tutto ciò che finisce nella scena HDR: il canale alfa porta la distanza e chi emette luce supera il bianco.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';

const power = new WeakMap<Material, number>();
/** Fiamme, scintille e lampadine: `k` volte più luminose del bianco, così il bagliore nasce solo da loro. */
export function glow<M extends Material>(m: M, k: number): M { power.set(m, k); return m; }

/** I materiali senza luci (fiamme, scie, segnali) restano quelli standard: qui prendono distanza e intensità. */
class Out extends MaterialPluginBase {
  constructor(m: Material) { super(m, 'DcOut', 90, { DCOUT: false }, true, true); }
  override getClassName(): string { return 'DcOut'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCOUT = true; }
  override getUniforms() { return { ubo: [{ name: 'dcPow', size: 1, type: 'float' }], fragment: '#ifdef DCOUT\nuniform float dcPow;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat('dcPow', power.get(this._material) ?? 1); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_MAIN_END: '#ifdef DCOUT\ngl_FragColor.rgb*=dcPow;\n#ifndef ALPHABLEND\ngl_FragColor.a=distance(vEyePosition.xyz,vPositionW);\n#endif\n#endif\n' };
  }
}

export function openHdr(engine: AbstractEngine, scene: Scene): void {
  RegisterMaterialPlugin('DcOut', (m) => (m instanceof StandardMaterial ? new Out(m) : null));
  // i materiali scrivono in lineare: la curva arriva una volta sola, nel passo finale
  scene.imageProcessingConfiguration.applyByPostProcess = true;
  // chi è trasparente non deve cambiare la distanza scritta da ciò che ha dietro
  const st = (engine as unknown as { alphaState: { setAlphaBlendFunctionParameters: (a: number, b: number, c: number, d: number, i?: number) => void } }).alphaState, set = st.setAlphaBlendFunctionParameters.bind(st);
  st.setAlphaBlendFunctionParameters = (a, b, c, d, i) => (a === 770 && b === 771 ? set(a, b, 0, 1, i) : set(a, b, c, d, i));
}
