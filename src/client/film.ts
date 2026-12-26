// Resa finale: bagliore delle sole luci a un quarto di risoluzione, curva ACES, colore e vignettatura leggera.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import '@babylonjs/core/PostProcesses/postProcessManager';
import { on } from './effects';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';

Effect.ShadersStore.dcBrightFragmentShader = `
precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec2 uTexel;
// alfa oltre 1 = quanto brilla quel punto: chi è soltanto illuminato non conta, nemmeno la neve al sole
vec3 b(vec2 o){vec4 c=texture2D(textureSampler,vUV+o*uTexel);return min(c.rgb,vec3(2.0))*clamp(c.a-1.0,0.0,2.0);}
void main(void){gl_FragColor=vec4((b(vec2(-1.0,-1.0))+b(vec2(1.0,-1.0))+b(vec2(-1.0,1.0))+b(vec2(1.0,1.0)))*0.25,1.0);}`;
Effect.ShadersStore.dcBlurFragmentShader = `
precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec2 uStep;
void main(void){
  vec3 c=texture2D(textureSampler,vUV).rgb*0.16;
  for(int i=1;i<=6;i++){float f=float(i),w=0.14*exp(-f*f*0.085);c+=(texture2D(textureSampler,vUV+uStep*(f*1.5-0.5)).rgb+texture2D(textureSampler,vUV-uStep*(f*1.5-0.5)).rgb)*w;}
  gl_FragColor=vec4(c,1.0);
}`;
Effect.ShadersStore.dcFinalFragmentShader = `
precision highp float;varying vec2 vUV;uniform sampler2D textureSampler,uScene;uniform vec4 uP; // tempo, bagliore, vignettatura, grana
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
void main(void){
  vec3 c=max(texture2D(uScene,vUV).rgb,vec3(0.0))+texture2D(textureSampler,vUV).rgb*uP.y;
  // penombra leggibile: pioggia, sera e notte non si chiudono nel nero
  c*=1.0+0.42*(1.0-smoothstep(0.0,0.42,dot(c,vec3(0.3,0.59,0.11))));
  // le alte luci si piegano invece di tagliarsi; sotto una soglia vince l'originale, così la notte resta leggibile
  vec3 t=pow(aces(pow(c,vec3(2.2))*0.95),vec3(1.0/2.2));
  float l=dot(c,vec3(0.3,0.59,0.11));
  c=mix(c,t,0.3+0.5*smoothstep(0.02,0.3,l));
  l=dot(c,vec3(0.3,0.59,0.11));
  c=max(mix(vec3(l),c,mix(0.86,0.93,smoothstep(0.03,0.4,l))),vec3(0.0))*mix(vec3(0.96,1.0,1.05),vec3(1.025,1.0,0.97),smoothstep(0.05,0.55,l));
  vec2 q=vUV-0.5;c*=1.0-uP.z*dot(q,q)*1.5;
  c+=(h21(vUV*917.0+fract(uP.x)*31.0)-0.5)*uP.w*(0.35+c);
  gl_FragColor=vec4(c,1.0);
}`;

export class Film {
  private chain: PostProcess[] = [];
  time = 0;
  constructor(camera: Camera) {
    const engine = camera.getEngine(), half = engine.getCaps().textureHalfFloatRender ? 2 : 0;
    const mk = (name: string, uniforms: string[], samplers: string[] | null, ratio: number) => new PostProcess(name, name, uniforms, samplers, ratio, camera, Texture.BILINEAR_SAMPLINGMODE, engine, false, null, half);
    // la dimensione di ogni passo è quella dell'immagine in ingresso: la scena si disegna intera, i due passi di sfocatura a un quarto
    const bright = mk('dcBright', ['uTexel'], null, 1), h = mk('dcBlur', ['uStep'], null, 0.25), v = mk('dcBlur', ['uStep'], null, 0.25), final = mk('dcFinal', ['uP'], ['uScene'], 0.25);
    bright.onApply = (e) => { e.setFloat2('uTexel', 1 / bright.width, 1 / bright.height); };
    h.onApply = (e) => { e.setFloat2('uStep', 1 / h.width, 0); };
    v.onApply = (e) => { e.setFloat2('uStep', 0, 1 / v.height); };
    final.onApply = (e) => { e.setTextureFromPostProcess('uScene', bright); e.setFloat4('uP', this.time, 2.3 * on.bloom, 0.26, 0.01); };
    this.chain = [bright, h, v, final];
  }
  set samples(n: number) { this.chain[0].samples = n; }
}
