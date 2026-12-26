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

// ---- nebbia: banchi bassi in valle e sull'acqua. Il sole la accende dove le ombre lo lasciano passare
Effect.ShadersStore.dcFogFragmentShader = `${HEAD}precision highp sampler2DArrayShadow;
uniform sampler2D uScene;uniform vec4 uEye,uFog,uTint,uSun,uGlow,uCas;uniform vec4 uPonds[4];
#ifdef SHAFTS
uniform highp sampler2DArrayShadow uShadow;uniform mat4 uTo[4];
float lit(vec3 p,float z){
  int k=z<uCas.x?0:z<uCas.y?1:z<uCas.z?2:3;if(z>uCas.w)return 1.0;
  vec3 c=(uTo[k]*vec4(p,1.0)).xyz*0.5+0.5;
  return texture(uShadow,vec4(c.xy,float(k),clamp(c.z,0.0,0.999)));
}
#else
float lit(vec3 p,float z){return 1.0;}
#endif
${RAY}${DITHER}
float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float dens(vec3 p){
  // sopra la quota di valle si dirada in pochi metri; sull'acqua ristagna
  float d=exp(-max(p.y-uFog.y,0.0)*uFog.z);
  for(int i=0;i<4;i++){vec4 o=uPonds[i];if(o.z<=0.0)continue;float r=length(p.xz-o.xy)/o.z;d+=1.5*smoothstep(1.35,0.6,r)*exp(-max(p.y-o.w,0.0)*0.9)*step(o.w-1.0,p.y);}
  return d*(0.35+1.3*vn(vec3(p.x*0.09+uFog.w,p.y*0.22,p.z*0.09)));
}
void main(void){
  float d=texture2D(uScene,vUV).a;vec3 v=ray(vUV);
  float far=min(d,uCas.w>0.0?max(uCas.w,75.0):75.0);
  if(d<1.2||uFog.x<=0.001){gl_FragColor=vec4(0.0,0.0,0.0,1.0);return;}
  float n=float(STEPS),j=ign(gl_FragCoord.xy),T=1.0,cz=dot(v,uGlow.xyz);vec3 L=vec3(0.0);
  float g=0.72,mu=dot(v,uSun.xyz),ph=(1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5)*0.16+0.22,a=0.0;
  for(int i=0;i<STEPS;i++){
    float t=far*pow((float(i)+j)/n,1.7),b=far*pow((float(i)+1.0)/n,1.7),s=b-a;a=b;
    vec3 p=uEye.xyz+v*t;
    // attorno a chi gioca l'aria resta limpida: terreno, buche e segnali si leggono sempre
    float k=dens(p)*uFog.x*smoothstep(2.5,17.0,t);if(k<0.0002)continue;
    float e=exp(-k*s);L+=T*(1.0-e)*(uTint.rgb+uSun.w*uGlowC*ph*lit(p,t*cz));T*=e;
  }
  // non chiude mai la vista del tutto
  float o=max(T,uTint.w);L*=(1.0-o)/max(1.0-T,1e-4);
  gl_FragColor=vec4(L,o);
}`.replace('uniform vec4 uPonds[4];', 'uniform vec4 uPonds[4];uniform vec3 uGlowC;');
Effect.ShadersStore.dcFogBlurFragmentShader = `${HEAD}uniform sampler2D uScene;uniform vec2 uTexel;
void main(void){
  float d=texture2D(uScene,vUV).a,w=0.0;vec4 s=vec4(0.0);
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 q=vUV+vec2(float(i),float(j))*uTexel;float e=texture2D(uScene,q).a,k=1.0/(0.08+abs(d-e)/max(min(d,e),0.1));s+=texture2D(textureSampler,q)*k;w+=k;}
  gl_FragColor=s/w;
}`;

// ---- bagliore: tutto ciò che è solo illuminato si ferma sotto la soglia, resta chi emette luce
Effect.ShadersStore.dcBrightFragmentShader = `${HEAD}uniform sampler2D uScene;uniform vec2 uTexel;
vec3 b(vec2 o){vec3 c=min(texture2D(uScene,vUV+o*uTexel).rgb,vec3(12.0));float l=max(c.r,max(c.g,c.b));return c*max(0.0,l-${WHITE.toFixed(2)})/max(l,1e-3);}
void main(void){gl_FragColor=vec4((b(vec2(-1.0,-1.0))+b(vec2(1.0,-1.0))+b(vec2(-1.0,1.0))+b(vec2(1.0,1.0)))*0.25,1.0);}`;
Effect.ShadersStore.dcBlurFragmentShader = `${HEAD}uniform vec2 uStep;
void main(void){
  vec3 c=texture2D(textureSampler,vUV).rgb*0.16;
  for(int i=1;i<=6;i++){float f=float(i),w=0.14*exp(-f*f*0.085);c+=(texture2D(textureSampler,vUV+uStep*(f*1.5-0.5)).rgb+texture2D(textureSampler,vUV-uStep*(f*1.5-0.5)).rgb)*w;}
  gl_FragColor=vec4(c,1.0);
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
  get fog(): boolean { return this.able && this.look.fog > 0 && on.nebbia > 0; }
  setLook(l: Look): void { this.look = l; this.built = ''; this.tune(); }

  /** Una volta per fotogramma, prima di disegnare. La catena si ricostruisce solo quando cambia ciò che è acceso. */
  tune(): void {
    const { camera: cam } = this, w = cam.getWorldMatrix().m, engine = cam.getEngine(), ty = Math.tan(cam.fov / 2), tx = ty * engine.getAspectRatio(cam);
    this.right.set(w[0] * tx, w[1] * tx, w[2] * tx); this.up.set(w[4] * ty, w[5] * ty, w[6] * ty); this.fwd.set(w[8], w[9], w[10]);
    this.tx = tx; this.ty = ty;
    const shafts = this.fog && !!this.env.shadows && on.ombre > 0 && this.env.sun.shadowEnabled;
    const key = [this.ao, this.fog, shafts, on.bloom > 0, this.look.samples, this.look.fog].join();
    if (key !== this.built) { this.built = key; this.build(this.ao, this.fog, shafts, on.bloom > 0); }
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
    if (fog) {
      const casc = g.shadows?.numCascades ?? 0, to = Array.from({ length: 4 }, () => Matrix.Identity()), flat = new Float32Array(64);
      add({ name: 'dcFog', out: L.fogSize, uniforms: ['uEye', 'uFog', 'uTint', 'uSun', 'uGlow', 'uGlowC', 'uCas', 'uPonds', 'uRight', 'uUp', 'uFwd', 'uTo'], samplers: shafts ? ['uScene', 'uShadow'] : ['uScene'], defines: `#define STEPS ${L.fog}\n${shafts ? '#define SHAFTS\n' : ''}`, apply: (e) => {
        scene(e); v4(e, 'uRight', this.right); v4(e, 'uUp', this.up); v4(e, 'uFwd', this.fwd); v4(e, 'uEye', this.camera.globalPosition);
        const m = g.mist, h = heaven;
        e.setFloat4('uFog', m.amount, m.level, m.fall, m.drift); e.setFloat4('uTint', m.tint[0], m.tint[1], m.tint[2], m.clear); e.setFloat4('uSun', h.sun[0], h.sun[1], h.sun[2], m.sun);
        v4(e, 'uGlow', this.fwd); e.setFloat3('uGlowC', h.light[0], h.light[1], h.light[2]); e.setArray4('uPonds', m.ponds as unknown as number[]);
        const s = shafts ? g.shadows : null, end = [0, 0, 0, 0];
        if (s) {
          for (let i = 0; i < 4; i++) { const k = Math.min(i, casc - 1); const t = s.getCascadeTransformMatrix(k); if (t) to[i].copyFrom(t); to[i].copyToArray(flat, i * 16); end[i] = this.edge(k, casc); }
          e.setMatrices('uTo', flat); e.setDepthStencilTexture('uShadow', s.getShadowMap());
        }
        e.setFloat4('uCas', end[0], end[1], end[2], end[3]);
      } });
      add({ name: 'dcFogBlur', out: L.fogSize, uniforms: ['uTexel'], samplers: ['uScene'], apply: (e) => { scene(e); texel(e, L.fogSize); } });
    }
    if (bloom) {
      add({ name: 'dcBright', out: 0.25, uniforms: ['uTexel'], samplers: ['uScene'], apply: (e) => { scene(e); texel(e, 1); } });
      add({ name: 'dcBlur', out: 0.25, uniforms: ['uStep'], samplers: [], apply: (e, p) => e.setFloat2('uStep', 1 / p.width, 0) }, 'h');
      add({ name: 'dcBlur', out: 0.25, uniforms: ['uStep'], samplers: [], apply: (e, p) => e.setFloat2('uStep', 0, 1 / p.height) }, 'v');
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
