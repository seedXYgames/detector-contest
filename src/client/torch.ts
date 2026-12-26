// Torcia portata da The Dark Seed: profilo del fascio, riempimento in lontananza, alone nella nebbia.
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Effect } from '@babylonjs/core/Materials/effect';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import type { Scene } from '@babylonjs/core/scene';
import { wallTexture, WALLS_GLSL } from './shade';

// Unica geometria del fascio, condivisa da rendering e percezione.
export const TORCH_ANGLE = 2 * Math.atan(Math.tan(1.16 / 2) / 2.2);
// Portata lunga: con l'attenuazione lineare del materiale standard la luce arriva ancora a 60-80 m
// (prima si spegneva del tutto a 60 m e il fascio sembrava interrompersi a metà strada).
export const TORCH_RANGE = 200;
// Il materiale standard satura con intensità elevate: questa potenza conserva la penombra.
export const TORCH_POWER = 7.5;
export const TORCH_COLOR = [1, 0.965, 0.9] as const;

/** Punto caldo continuo e alone: nessuna corona piatta o anello netto sul bordo. */
export function torchProfile(radius: number): number {
  const r = Math.max(0, radius);
  if (r >= 1) return 0;
  const t = Math.max(0, Math.min(1, (r - 0.58) / 0.42));
  const edge = 1 - t * t * (3 - 2 * t);
  return (0.76 * Math.exp(-4.5 * r * r) + 0.24 * Math.exp(-1.2 * r * r)) * edge;
}

/** Stesso riflettore sulle superfici e nei materiali personalizzati (acqua, fauna e pioggia). */
export const TORCH_PROFILE_GLSL = `
float dcTorchMask(vec3 offset, vec3 direction) {
  float d=max(length(offset),0.001);
  float c=dot(offset/d,normalize(direction));
  if(c<=0.0) return 0.0;
  float r=sqrt(max(0.0,1.0-c*c))/max(c,0.001)/${Math.tan(TORCH_ANGLE / 2).toFixed(8)};
  float edge=1.0-smoothstep(0.58,1.0,r);
  return (0.76*exp(-4.5*r*r)+0.24*exp(-1.2*r*r))*edge;
}
`;

/** Profilo del fascio come immagine da proiettare: punto caldo al centro, alone e bordo in penombra. */
export function torchTexture(scene: Scene): RawTexture {
  const N = 256, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const b = Math.round(255 * torchProfile(Math.hypot(((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1))); data.set([b, b, b, 255], (j * N + i) * 4); }
  const t = RawTexture.CreateRGBATexture(data, N, N, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

/** Fasci accesi in questo momento, in coordinate mondo: il proprio e i tre più vicini degli altri. `p.w` = intensità. */
export const beams = Array.from({ length: 4 }, () => ({ p: new Vector4(), d: new Vector4(0, 0, 1, 0) }));

/**
 * Riempimento del fascio su ogni superficie. In fondo al fascio l'occhio si adatta: la nebbia si dirada e il suolo
 * resta leggibile dove distanza e angolo radente spegnerebbero la luce. Le torce altrui si vedono sul terreno senza costare una luce ciascuna.
 */
class TorchFill extends MaterialPluginBase {
  constructor(m: StandardMaterial) { super(m, 'TorchFill', 210, { DCTORCH: false }); this._enable(true); }
  override getClassName(): string { return 'TorchFill'; }
  override prepareDefines(d: MaterialDefines): void { (d as unknown as Record<string, boolean>).DCTORCH = true; }
  override getSamplers(samplers: string[]): void { samplers.push('dcWall'); }
  override getUniforms() {
    const names = beams.flatMap((_, i) => [`dcP${i}`, `dcD${i}`]);
    return { ubo: names.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: `#ifdef DCTORCH\n${names.map((n) => `uniform vec4 ${n};`).join('\n')}\n#endif\n` };
  }
  override bindForSubMesh(u: UniformBuffer, scene: Scene): void { u.setTexture('dcWall', wallTexture(scene)); beams.forEach(({ p, d }, i) => { u.updateFloat4(`dcP${i}`, p.x, p.y, p.z, p.w); u.updateFloat4(`dcD${i}`, d.x, d.y, d.z, 0); }); }
  override getCustomCode(shaderType: string): { [k: string]: string } | null {
    if (shaderType !== 'fragment') return null;
    const tint = `vec3(${TORCH_COLOR.map((c) => c.toFixed(3)).join(',')})`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DCTORCH\n${TORCH_PROFILE_GLSL}${WALLS_GLSL}\n#endif\n`,
      // dietro un muro non arriva né il fascio (l'unica luce con un'immagine proiettata) né il suo riflesso attorno ai piedi
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef DCTORCH
float dcOpen=1.0;
if(dcP0.w>0.0){vec3 dcV=vPositionW-dcP0.xyz;if(dot(dcV.xz,dcV.xz)<36.0||dcTorchMask(dcV,dcD0.xyz)>0.0)dcOpen=dcSee(dcP0.xyz,vPositionW,0);}
#endif`,
      '!info\\.diffuse\\*=computeProjectionTextureDiffuseLighting': `
#ifdef DCTORCH
info.diffuse*=dcOpen;
#ifdef SPECULARTERM
info.specular*=dcOpen;
#endif
#endif
info.diffuse*=computeProjectionTextureDiffuseLighting`,
      '!info=computeLighting\\(viewDirectionW,normalW,light(\\d+)\\.vLightData,([^;]*);': `info=computeLighting(viewDirectionW,normalW,light$1.vLightData,$2;
#ifdef DCTORCH
if(light$1.vLightData.w<0.5&&distance(light$1.vLightData.xz,dcP0.xz)<1.4)info.diffuse*=dcOpen;
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: '#ifdef DCTORCH\nvec3 dcClear=color.rgb;\n#endif',
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
#ifdef DCTORCH
vec3 dcBase=baseColor.rgb*diffuseColor*${tint};
if(dcP0.w>0.0){
  vec3 dcV=vPositionW-dcP0.xyz;float dcL=length(dcV);
  float dcM=dcTorchMask(dcV,dcD0.xyz)*dcP0.w*dcOpen*max(0.0,1.0-pow(dcL/${TORCH_RANGE}.0,2.0));
  color.rgb=mix(color.rgb,dcClear+dcBase*(0.18+0.6*smoothstep(4.0,30.0,dcL))*dcM,clamp(dcM*0.92,0.0,1.0));
}
${beams.slice(1).map((_, i) => `if(dcP${i + 1}.w>0.0){vec3 dcV=vPositionW-dcP${i + 1}.xyz;float dcL=length(dcV),dcM=dcL<70.0?dcTorchMask(dcV,dcD${i + 1}.xyz):0.0;
  if(dcM>0.0)color.rgb+=dcBase*dcM*dcSee(dcP${i + 1}.xyz,vPositionW,${i + 1})*dcP${i + 1}.w*(0.35+0.65*max(0.0,dot(normalW,-dcV/max(dcL,0.001))))*1.5*max(0.0,1.0-dcL/70.0);}`).join('\n')}
#endif`,
    };
  }
}
// serve a Babylon per copiare un materiale insieme alla sua torcia
RegisterClass('BABYLON.TorchFill', TorchFill);
/** Il materiale riceve i fasci delle torce. */
export function torchLit(m: StandardMaterial): StandardMaterial { new TorchFill(m); return m; }

Effect.ShadersStore['dcBeamVertexShader'] = 'precision highp float;attribute vec3 position;uniform mat4 world,view,projection;varying vec3 vP;void main(void){vec4 p=view*world*vec4(position,1.0);vP=p.xyz;gl_Position=projection*p;}';
// luce diffusa nell'aria: per ogni raggio di vista, distanza minima dall'asse del fascio (tutto nello spazio della telecamera)
Effect.ShadersStore['dcBeamFragmentShader'] = `precision highp float;varying vec3 vP;uniform vec3 uA,uD;uniform vec4 uBeam;uniform float uEnd;
void main(void){
  vec3 r=normalize(vP),w0=-uA;
  float b=dot(r,uD),d=dot(r,w0),e=dot(uD,w0),den=max(1.0-b*b,1e-4);
  float tr=max((b*e-d)/den,0.0),sa=clamp((e-b*d)/den,0.0,uEnd);
  float dist=length(r*tr-(uA+uD*sa)),rad=sa*0.18+0.015;
  float g=exp(-2.2*dist*dist/(rad*rad))*exp(-sa/9.0)*smoothstep(0.05,1.2,sa);
  g+=0.35*exp(-0.6*dist*dist/(rad*rad))*exp(-sa/5.0)*smoothstep(0.05,1.2,sa);
  float a=g*uBeam.a;gl_FragColor=vec4(uBeam.rgb*a,a);
}`;
/** Alone del fascio nell'aria: si vede solo con nebbia o precipitazioni. */
export class BeamHaze {
  private mesh: Mesh; private mat: ShaderMaterial;
  private a = new Vector3(); private d = new Vector3(); private c = new Vector4();
  constructor(scene: Scene) {
    const vd = new VertexData();
    vd.positions = [-0.6, -0.4, 0.25, 0.6, -0.4, 0.25, 0.6, 0.4, 0.25, -0.6, 0.4, 0.25]; vd.indices = [0, 1, 2, 0, 2, 3];
    this.mesh = new Mesh('haze', scene); vd.applyToMesh(this.mesh);
    this.mat = new ShaderMaterial('haze', scene, { vertex: 'dcBeam', fragment: 'dcBeam' }, { attributes: ['position'], uniforms: ['world', 'view', 'projection', 'uA', 'uD', 'uBeam', 'uEnd'], needAlphaBlending: true });
    this.mat.alphaMode = Constants.ALPHA_ONEONE; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true;
    this.mesh.material = this.mat; this.mesh.isPickable = false; this.mesh.applyFog = false; this.mesh.alwaysSelectAsActiveMesh = true; this.mesh.setEnabled(false);
  }
  update(camera: Camera, pos: Vector3, dir: Vector3, level: number, end: number): void {
    const on = level > 0.002;
    if (on !== this.mesh.isEnabled()) this.mesh.setEnabled(on);
    if (!on) return;
    this.mesh.parent = camera;
    const v = camera.getViewMatrix();
    Vector3.TransformCoordinatesToRef(pos, v, this.a); Vector3.TransformNormalToRef(dir, v, this.d); this.d.normalize();
    this.mat.setVector3('uA', this.a); this.mat.setVector3('uD', this.d); this.mat.setFloat('uEnd', end); this.mat.setVector4('uBeam', this.c.set(...TORCH_COLOR, level));
  }
}
