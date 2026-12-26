// Luce di magazzino e Hall of Fame, accesa giorno e notte anche per chi guarda da fuori. Le luci vere della scena sono contate:
// quella prestata alla sala in cui si entra e questa, calcolata nel materiale, sono la stessa lampada, così entrando non cambia nulla.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { HALLS, WAREHOUSE, WING } from '../shared/world';

export const HALL_TINT = [1, 0.84, 0.62] as const;
/** Una lampada per sala, nell'ordine di `HALLS`. */
export const HALL_LIGHTS = HALLS.map((b) => ({ x: (b.x0 + b.x1) / 2, y: b === WAREHOUSE ? 2.6 : 3.4, z: (b.z0 + b.z1) / 2 + 0.6, range: b === WAREHOUSE ? 16 : 20 }));
/** `lent` = sala illuminata dalla luce vera; `power` = intensità. */
export const indoors = { lent: -1, power: 0.75 };

const f = (v: number): string => v.toFixed(3);
const GLSL = HALLS.map((b, i) => {
  const l = HALL_LIGHTS[i], x0 = b === WING ? b.x0 + 0.005 : b.x0 + 0.1;
  return `if(dcHall.x!=${f(i)}&&hp.x>${f(x0)}&&hp.x<${f(b.x1 - 0.1)}&&hp.z>${f(b.z0 + 0.1)}&&hp.z<${f(b.z1 - 0.1)}){vec3 hd=vec3(${f(l.x)},${f(l.y)},${f(l.z)})-hp;float hl=length(hd);diffuseBase+=dcHall.y*max(0.0,dot(normalW,hd/hl))*max(0.0,1.0-hl/${f(l.range)})*vec3(${HALL_TINT.map(f).join(',')});}`;
}).join('\n');
const TOP = 4.4, X0 = Math.min(...HALLS.map((b) => b.x0)), X1 = Math.max(...HALLS.map((b) => b.x1)), Z1 = Math.max(...HALLS.map((b) => b.z1));

class IndoorPlugin extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'DcIndoor', 212, { DCINDOOR: false }); this._enable(true); }
  override getClassName(): string { return 'DcIndoor'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCINDOOR = true; }
  override getUniforms() { return { ubo: [{ name: 'dcHall', size: 2, type: 'vec2' }], fragment: '#ifdef DCINDOOR\nuniform vec2 dcHall;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat2('dcHall', indoors.lent, indoors.power); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    return type !== 'fragment' ? null : { '!lightingInfo\\s+info;': `lightingInfo info;
#ifdef DCINDOOR
{vec3 hp=vPositionW;if(hp.z<${f(Z1)}&&hp.y<${f(TOP)}&&hp.x>${f(X0)}&&hp.x<${f(X1)}){
${GLSL}
}}
#endif
` };
  }
}
/** Il materiale riceve la luce delle sale. */
export function homely(m: StandardMaterial): StandardMaterial { new IndoorPlugin(m); return m; }
