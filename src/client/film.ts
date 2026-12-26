// Resa finale: bagliore delle sole luci e raggi del sole a un quarto di risoluzione, curva ACES, colore e vignettatura leggera.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import '@babylonjs/core/PostProcesses/postProcessManager';
import { Vector4 } from '@babylonjs/core/Maths/math.vector';
import { on } from './effects';
import { sstep } from './envMath';
import { fog } from './fog';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';

Effect.ShadersStore.dcBrightFragmentShader = `
precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec2 uTexel;
// alfa oltre 1 = quanto brilla quel punto: chi è soltanto illuminato non conta, nemmeno la neve al sole
// alfa sotto 1 = cielo aperto vicino al sole: è ciò che i raggi si portano dietro
vec4 b(vec2 o){vec4 c=texture2D(textureSampler,vUV+o*uTexel);return vec4(min(c.rgb,vec3(2.0))*clamp(c.a-1.0,0.0,2.0),clamp(1.0-c.a,0.0,1.0));}
void main(void){gl_FragColor=(b(vec2(-1.0,-1.0))+b(vec2(1.0,-1.0))+b(vec2(-1.0,1.0))+b(vec2(1.0,1.0)))*0.25;}`;
Effect.ShadersStore.dcBlurFragmentShader = `
precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec2 uStep;uniform vec4 uRay; // sole sullo schermo, passo, calo lungo la strada
void main(void){
  vec3 c=texture2D(textureSampler,vUV).rgb*0.16;
  for(int i=1;i<=6;i++){float f=float(i),w=0.14*exp(-f*f*0.085);c+=(texture2D(textureSampler,vUV+uStep*(f*1.5-0.5)).rgb+texture2D(textureSampler,vUV-uStep*(f*1.5-0.5)).rgb)*w;}
  // raggi: ogni punto guarda verso il sole quanto cielo aperto incontra. Due passi da 8 letture valgono come 64
  float r=0.0;
  if(uRay.z>0.0){
    float n=0.0;
    for(int i=0;i<8;i++){
      float f=float(i)/8.0,w=1.0-uRay.w*f;vec2 q=vUV+(uRay.xy-vUV)*f*uRay.z,e=step(vec2(0.0),q)*step(q,vec2(1.0));
      r+=texture2D(textureSampler,q).a*w*e.x*e.y;n+=w;
    }
    r/=n;
  }
  gl_FragColor=vec4(c,r);
}`;
Effect.ShadersStore.dcFinalFragmentShader = `
precision highp float;varying vec2 vUV;uniform sampler2D textureSampler,uScene;uniform vec2 uGrade;uniform vec3 uSun;uniform vec4 uP; // tempo, bagliore, vignettatura, grana
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
void main(void){
  vec4 s=texture2D(uScene,vUV),g=texture2D(textureSampler,vUV);
  // sul cielo stesso i raggi quasi non si sommano: resta com'è
  vec3 c=max(s.rgb,vec3(0.0))+g.rgb*uP.y+uSun*g.a*(1.0-0.8*clamp(1.0-s.a,0.0,1.0));
  float light=dot(c,vec3(0.3,0.59,0.11));
  float lift=1.0-smoothstep(0.0,0.46,light);
  vec3 linearColor=pow(c,vec3(2.2))*uGrade.x;
  linearColor+=c*lift*uGrade.y;
  c=pow(aces(linearColor),vec3(1.0/2.2));
  float l=dot(c,vec3(0.3,0.59,0.11));
  c=max(mix(vec3(l),c,mix(0.86,0.93,smoothstep(0.03,0.4,l))),vec3(0.0))*mix(vec3(0.96,1.0,1.05),vec3(1.025,1.0,0.97),smoothstep(0.05,0.55,l));
  vec2 q=vUV-0.5;c*=1.0-uP.z*dot(q,q)*1.5;
  c+=(h21(vUV*917.0+fract(uP.x)*31.0)-0.5)*uP.w*(0.35+c);
  gl_FragColor=vec4(c,1.0);
}`;

/** Quanta strada verso il sole si guarda. */
const REACH = 0.85;

export class Film {
  private chain: PostProcess[] = [];
  time = 0;
  private exposure = 0.94;
  private lift = 0.08;

  adapt(dt: number, day: number, snow: number, inside: boolean): void {
    const k = 1 - Math.exp(-3 * dt), night = 1 - day;
    const exposure = inside ? 1.04 : 0.94 + 0.08 * night - 0.2 * snow * day;
    const lift = inside ? 0.115 : 0.072 + 0.058 * night;
    this.exposure += (exposure - this.exposure) * k;
    this.lift += (lift - this.lift) * k;
  }

  constructor(camera: Camera) {
    const engine = camera.getEngine(), half = engine.getCaps().textureHalfFloatRender ? 2 : 0;
    const mk = (name: string, uniforms: string[], samplers: string[] | null, ratio: number) => new PostProcess(name, name, uniforms, samplers, ratio, camera, Texture.BILINEAR_SAMPLINGMODE, engine, false, null, half);
    // la dimensione di ogni passo è quella dell'immagine in ingresso: la scena si disegna intera, i due passi di sfocatura a un quarto
    const bright = mk('dcBright', ['uTexel'], null, 1), h = mk('dcBlur', ['uStep', 'uRay'], null, 0.25), v = mk('dcBlur', ['uStep', 'uRay'], null, 0.25), final = mk('dcFinal', ['uP', 'uSun', 'uGrade'], ['uScene'], 0.25);
    bright.onApply = (e) => { this.aim(camera); e.setFloat2('uTexel', 1 / bright.width, 1 / bright.height); };
    h.onApply = (e) => { e.setFloat2('uStep', 1 / h.width, 0); e.setFloat4('uRay', this.sun.x, this.sun.y, this.sun.z > 0 ? REACH / 8 : 0, 0); };
    v.onApply = (e) => { e.setFloat2('uStep', 0, 1 / v.height); e.setFloat4('uRay', this.sun.x, this.sun.y, this.sun.z > 0 ? REACH : 0, 0.75); };
    final.onApply = (e) => { e.setFloat2('uGrade', this.exposure, this.lift); e.setTextureFromPostProcess('uScene', bright); e.setFloat4('uP', this.time, 2.3 * on.bloom, 0.26, 0.01); const k = this.sun.z; e.setFloat3('uSun', fog.rays[0] * k, fog.rays[1] * k, fog.rays[2] * k); };
    this.chain = [bright, h, v, final];
  }
  /** Dove cade il sole sullo schermo; `z` = quanto contano i raggi: calano quando esce dall'inquadratura, zero se è alle spalle. */
  private sun = new Vector4();
  private aim(camera: Camera): void {
    const [x, y, z] = fog.dir, m = camera.getTransformationMatrix().m, w = x * m[3] + y * m[7] + z * m[11];
    if (w < 0.05 || fog.rays[0] < 0.002) { this.sun.set(0, 0, 0, 0); return; }
    const u = (x * m[0] + y * m[4] + z * m[8]) / w, v = (x * m[1] + y * m[5] + z * m[9]) / w;
    this.sun.set(u * 0.5 + 0.5, v * 0.5 + 0.5, 1 - sstep(0.7, 1.7, Math.max(Math.abs(u), Math.abs(v))), 0);
  }
  set samples(n: number) { this.chain[0].samples = n; }
}
