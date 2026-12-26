// Lucentezza degli oggetti di scena: ogni materiale ha la sua, le parti lisce rimandano la luce e fughe e crepe no. Bagnati, si specchiano nel cielo.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { on } from './effects';

/** Il cielo visto nel bagnato, di più a sguardo radente. `k` = quanto quel materiale trattiene l'acqua in superficie. Chiede `AirPlugin`. */
export const wetGlsl = (k: string): string => `if(airA.y>0.01)color.rgb+=vFogColor*(0.05+0.8*pow(1.0-max(dot(viewDirectionW,normalW),0.0),4.0))*airA.y*airOut*(${k});\n`;
/** Metallo: chiaro dove riflette il cielo, scuro dove riflette il suolo. Moltiplica, così la tinta resta quella e di notte non brilla. */
export const metalGlsl = (k: string): string => `{float mR=reflect(-viewDirectionW,normalW).y;color.rgb*=mix(1.0,mix(0.45,1.5,smoothstep(-0.3,0.75,mR))+0.9*pow(max(0.0,1.0-abs(mR-0.3)*2.4),3.0),${k});}\n`;

/** [lucentezza, acqua che resta in superficie, metallo] secondo il nome del modello; il resto è legno o cuoio. */
const KINDS: [RegExp, [number, number, number]][] = [
  [/pillow|hat$|glove|jacket|cover|paper|artwork|canvas|basket|cardboard|dartboard|plant$|gazania|ursinia|fern|nettle|shrub|board_01_board|notebook|clipboard|dirty|candles$/, [0.12, 0.15, 0]],
  [/brass|bronze|wrench|vice|hammer|jerrycan|toolbox|thermos|compass|spade|trowel|manhole|steel|truck|Register|spectacles|binocular|flashlight|detector|street_lamp|oil_lamp|desk_lamp|chandelier/, [1.7, 0.6, 0.6]],
  [/marble|pot_enamel|tea_set|potted|rubber_boots|mirror|magnifying/, [1.6, 0.8, 0]],
  [/fire_pit|horse_statue/, [0.7, 0.8, 0]],
];
export class LustrePlugin extends MaterialPluginBase {
  private kind: [number, number, number];
  constructor(m: StandardMaterial, name: string) { super(m, 'DcLustre', 207, { DCLUSTRE: false }); this.kind = KINDS.find(([r]) => r.test(name))?.[1] ?? [1, 0.45, 0]; this._enable(true); }
  override getClassName(): string { return 'DcLustre'; }
  override prepareDefines(d: object): void { (d as Record<string, boolean>).DCLUSTRE = true; }
  override getUniforms() { return { ubo: [{ name: 'dcLustre', size: 4, type: 'vec4' }, { name: 'dcCrease', size: 1, type: 'float' }], fragment: '#ifdef DCLUSTRE\nuniform vec4 dcLustre;\nuniform float dcCrease;\n#endif\n' }; }
  override bindForSubMesh(u: UniformBuffer): void { u.updateFloat4('dcLustre', ...this.kind, on.gloss); u.updateFloat('dcCrease', on.contact); }
  override getCustomCode(type: string): { [k: string]: string } | null {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef DCLUSTRE\nfloat lS;\n#endif\n',
      // dove il rilievo non si stacca dalla superficie, il pezzo è liscio
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: '#ifdef DCLUSTRE\nlS=smoothstep(0.86,0.995,dot(normalW,normalize(vNormalW)))*mix(0.5,1.0,smoothstep(0.04,0.35,dot(baseColor.rgb,vec3(0.3,0.59,0.11))));\nif(dcCrease>0.5)baseColor.rgb*=mix(0.72,1.0,smoothstep(0.7,0.96,dot(normalW,normalize(vNormalW))));\n#endif\n',
      '!vec3 specularColor\\s*=\\s*vSpecularColor\\.rgb;': `vec3 specularColor=vSpecularColor.rgb;
#ifdef DCLUSTRE
if(dcLustre.w>0.5){specularColor*=dcLustre.x*mix(0.3,5.0,lS*lS);glossiness=mix(9.0,50.0,lS);}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef DCLUSTRE
if(dcLustre.w>0.5){
  ${metalGlsl('dcLustre.z*lS')}color.rgb+=min(diffuseBase,vec3(1.2))*(0.1*dcLustre.x*lS*pow(1.0-clamp(dot(viewDirectionW,normalW),0.0,1.0),3.0));
  ${wetGlsl('dcLustre.y*(0.35+0.65*lS)')}}
#endif
`,
    };
  }
}
