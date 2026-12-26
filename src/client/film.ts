// Resa finale. La scena arriva in HDR lineare, con la distanza dalla telecamera nel canale alfa; da lì, a risoluzione ridotta:
// occlusione nelle fessure, nebbia volumetrica con i raggi di sole, bagliore delle sole luci. ACES una volta, in fondo.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import '@babylonjs/core/PostProcesses/postProcessManager';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';
import { on } from './effects';
import type { Environment } from './environment';
import { LOOKS, type Look } from './quality';
import { heaven, WHITE } from './skin';

const HEAD = 'precision highp float;precision highp int;varying vec2 vUV;uniform sampler2D textureSampler;\n';
const RAY = 'uniform vec4 uRight,uUp,uFwd;\nvec3 ray(vec2 uv){vec2 p=uv*2.0-1.0;return normalize(uFwd.xyz+uRight.xyz*p.x+uUp.xyz*p.y);}\n';
const DITHER = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))));}\n';
/** Un'immagine ridotta si ingrandisce guardando la distanza: niente aloni attorno a ciò che sta davanti. */
const RAISE = `
vec4 raise(sampler2D t,vec2 uv,float d){
  vec2 s=vec2(textureSize(t,0)),p=uv*s-0.5,f=fract(p),b=(floor(p)+0.5)/s;vec4 c=vec4(0.0);float w=0.0;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec2 o=vec2(float(i),float(j)),q=b+o/s;float e=texture2D(uScene,q).a,k=(i==0?1.0-f.x:f.x)*(j==0?1.0-f.y:f.y)+0.02;
    k/=0.02+abs(d-e)/max(min(d,e),0.1);c+=texture2D(t,q)*k;w+=k;}
  return c/w;
}
`;

// ---- occlusione: punti vicini nello spazio, a spirale. Conta solo ciò che è davvero accostato, così non nascono aloni scuri
Effect.ShadersStore.dcAoFragmentShader = `${HEAD}uniform sampler2D uScene;uniform vec4 uAo;uniform vec2 uTexel; // campioni, raggio (m), tangenti del campo visivo
${DITHER}
vec3 at(vec2 uv){vec2 p=(uv*2.0-1.0)*uAo.zw;return normalize(vec3(p,1.0))*texture2D(uScene,uv).a;}
void main(void){
  vec3 P=at(vUV);float d=length(P);
  if(d<0.35||d>70.0){gl_FragColor=vec4(1.0);return;}
  vec3 a=at(vUV+vec2(uTexel.x,0.0))-P,b=P-at(vUV-vec2(uTexel.x,0.0)),c=at(vUV+vec2(0.0,uTexel.y))-P,e=P-at(vUV-vec2(0.0,uTexel.y));
  vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));if(dot(N,P)>0.0)N=-N;
  float R=uAo.y*(1.0+0.03*d),turn=ign(gl_FragCoord.xy)*6.2832,s=0.0;
  vec2 k=min(R/(P.z*uAo.zw),vec2(0.12))*0.5;
  int n=int(uAo.x);
  for(int i=0;i<n;i++){
    float t=(float(i)+0.5)/uAo.x,g=turn+t*14.6;vec3 v=at(vUV+vec2(cos(g),sin(g))*k*t)-P;float l=dot(v,v);
    s+=max(0.0,dot(v,N)-0.012*d*0.35-0.012)/(l+0.02)*max(0.0,1.0-l/(R*R));
  }
  float o=clamp(1.0-s*uAo.y*2.6/uAo.x,0.0,1.0);
  gl_FragColor=vec4(mix(o,1.0,smoothstep(35.0,70.0,d)));
}`;
Effect.ShadersStore.dcAoBlurFragmentShader = `${HEAD}uniform sampler2D uScene;uniform vec2 uTexel;
void main(void){
  float d=texture2D(uScene,vUV).a,s=0.0,w=0.0;
  for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){vec2 q=vUV+(vec2(float(i),float(j))-0.5)*uTexel;float k=1.0/(0.03+abs(d-texture2D(uScene,q).a)/max(d,0.1));s+=texture2D(textureSampler,q).r*k;w+=k;}
  gl_FragColor=vec4(s/w);
}`;

Effect.ShadersStore.dcFinalFragmentShader = `${HEAD}
#ifndef FIRST
uniform sampler2D uScene;
#else
#define uScene textureSampler
#endif
#ifdef AO
uniform sampler2D uAoTex;
#endif
#ifdef FOG
uniform sampler2D uFogTex;
#endif
#ifdef BLOOM
uniform sampler2D uBloomTex;
#endif
uniform vec4 uP,uQ; // tempo, esposizione, vignettatura, grana | ACES, bagliore, occlusione
${RAISE}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// ACES (Stephen Hill): matrice d'ingresso, curva RRT+ODT, matrice d'uscita
vec3 aces(vec3 c){
  c=mat3(0.59719,0.076,0.0284,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*c;
  c=(c*(c+0.0245786)-0.000090537)/(c*(0.983729*c+0.4329510)+0.238081);
  return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*c,0.0,1.0);
}
void main(void){
  vec4 s=texture2D(uScene,vUV);vec3 c=max(s.rgb,vec3(0.0));float d=s.a;
#ifdef AO
  float o=mix(1.0,raise(uAoTex,vUV,d).r,uQ.z);
  // chi brilla o prende luce piena non si sporca
  c*=mix(o,1.0,smoothstep(0.7,${WHITE.toFixed(2)},max(c.r,max(c.g,c.b))));
#endif
#ifdef FOG
  vec4 f=raise(uFogTex,vUV,d);c=c*f.a+f.rgb;
#endif
#ifdef BLOOM
  c+=texture2D(uBloomTex,vUV).rgb*uQ.y;
#endif
  // ACES accende i colori più dello stile del gioco: un filo di saturazione in meno, prima della curva
  c*=uP.y;c=mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,mix(1.0,0.88,uQ.x));
  c=pow(uQ.x>0.5?aces(c*1.55):clamp(c,0.0,1.0),vec3(1.0/2.2));
  vec2 q=vUV-0.5;c*=1.0-uP.z*dot(q,q)*1.5;
  c+=(h21(vUV*917.0+fract(uP.x)*31.0)-0.5)*uP.w*(0.35+c);
  gl_FragColor=vec4(c,1.0);
}`;

interface Step { name: string; out: number; uniforms: string[]; samplers: string[]; defines?: string; apply: (e: Effect, p: PostProcess) => void }

export class Film {
  private chain: PostProcess[] = []; private built = ''; private look: Look = LOOKS.high;
  private right = new Vector3(); private up = new Vector3(); private fwd = new Vector3();
  time = 0;
  /** Senza immagini a virgola mobile non c'è HDR: restano curva e colori, niente distanza da leggere. */
  readonly able: boolean;
  constructor(private camera: TargetCamera, private env: Environment) { this.able = camera.getEngine().getCaps().textureHalfFloatRender; }

  /** Cosa gira davvero adesso: qualità scelta e interruttori di \grafica. */
  get ao(): boolean { return this.able && this.look.ssao > 0 && on.ao > 0; }
  get fog(): boolean { return false && this.able && this.look.fog > 0 && on.nebbia > 0; }
  setLook(l: Look): void { this.look = l; this.built = ''; this.tune(); }

  /** Una volta per fotogramma, prima di disegnare. La catena si ricostruisce solo quando cambia ciò che è acceso. */
  tune(): void {
    const { camera: cam } = this, w = cam.getWorldMatrix().m, engine = cam.getEngine(), ty = Math.tan(cam.fov / 2), tx = ty * engine.getAspectRatio(cam);
    this.right.set(w[0] * tx, w[1] * tx, w[2] * tx); this.up.set(w[4] * ty, w[5] * ty, w[6] * ty); this.fwd.set(w[8], w[9], w[10]);
    this.tx = tx; this.ty = ty;
    const shafts = this.fog && !!this.env.shadows && on.ombre > 0 && this.env.sun.shadowEnabled;
    const key = [this.ao, this.fog, shafts, false, this.look.samples, this.look.fog].join();
    if (key !== this.built) { this.built = key; this.build(this.ao, this.fog, shafts, false); }
  }
  private tx = 1; private ty = 1;

  private build(ao: boolean, fog: boolean, shafts: boolean, bloom: boolean): void {
    for (const p of this.chain) p.dispose(this.camera);
    const L = this.look, engine = this.camera.getEngine(), steps: Step[] = [], at: Record<string, number> = {}, g = this.env;
    const add = (s: Step, tag = s.name) => { at[tag] = steps.length + 1; steps.push(s); };
    const scene = (e: Effect) => e.setTextureFromPostProcess('uScene', this.chain[0]), v4 = (e: Effect, n: string, v: Vector3, k = 0) => e.setFloat4(n, v.x, v.y, v.z, k);
    const texel = (e: Effect, n: number) => e.setFloat2('uTexel', 1 / (engine.getRenderWidth() * n), 1 / (engine.getRenderHeight() * n));
    if (ao) {
      add({ name: 'dcAo', out: 0.5, uniforms: ['uAo', 'uTexel'], samplers: ['uScene'], apply: (e) => { scene(e); texel(e, 0.5); e.setFloat4('uAo', L.ssao, 0.55, this.tx, this.ty); } });
      add({ name: 'dcAoBlur', out: 0.5, uniforms: ['uTexel'], samplers: ['uScene'], apply: (e) => { scene(e); texel(e, 0.5); } });
    }
    const from = (e: Effect, name: string, tag: string) => e.setTextureFromPostProcess(name, this.chain[at[tag]]);
    add({ name: 'dcFinal', out: 1, uniforms: ['uP', 'uQ'], samplers: ['uScene', 'uAoTex', 'uFogTex', 'uBloomTex'], defines: `${steps.length ? '' : '#define FIRST\n'}${ao ? '#define AO\n' : ''}${fog ? '#define FOG\n' : ''}${bloom ? '#define BLOOM\n' : ''}`, apply: (e) => {
      if (steps.length > 1) scene(e);
      if (ao) from(e, 'uAoTex', 'dcAoBlur');
      if (fog) from(e, 'uFogTex', 'dcFogBlur');
      if (bloom) from(e, 'uBloomTex', 'v');
      e.setFloat4('uP', this.time, g.exposure, 0.2, 0.01); e.setFloat4('uQ', on.aces, 0.55, 0.65, 0);
    } });
    // ogni passo legge un'immagine grande quanto ciò che ha scritto quello prima; il primo legge la scena, intera
    const type = this.able ? 2 : 0;
    this.chain = steps.map((s, i) => { const p = new PostProcess(s.name, s.name, s.uniforms, s.samplers, i ? steps[i - 1].out : 1, this.camera, Texture.BILINEAR_SAMPLINGMODE, engine, false, s.defines ?? null, type); p.onApply = (e) => s.apply(e, p); return p; });
    this.chain[0].samples = L.samples;
  }
  /** Fin dove arriva una cascata, in metri davanti alla telecamera. */
  private edge(k: number, n: number): number {
    const s = this.env.shadows!, a = this.camera.minZ, b = Math.min(s.shadowMaxZ, this.camera.maxZ), p = (k + 1) / n, log = a * (b / a) ** p, uni = a + (b - a) * p;
    return s.lambda * (log - uni) + uni;
  }
}
