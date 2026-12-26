// Cupola del cielo procedurale: gradienti, bagliore del sole, stelle, luna con fase, nuvole fbm.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { fog } from './fog';
import { clamp01, dirFromAzEl, sstep, type RGB, type SkyPalette, type SkyState, type WeatherState } from './envMath';

Effect.ShadersStore['dcSkyVertexShader'] = `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 uCam;
varying vec3 vDir;
void main(void){
  vDir=position;
  vec4 p=viewProjection*vec4(position*50.0+uCam,1.0);
  gl_Position=vec4(p.xy,p.w*0.99995,p.w);
}`;

Effect.ShadersStore['dcSkyFragmentShader'] = `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith,uHorizon,uFog,uCloud,uCloudLit,uSunGlow,uSunDir,uMoonDir;
uniform vec4 uA; // sunGlowAmount, starVis, cloud, time
uniform vec4 uB; // moonPhase, moonVis, starSeed, fogSky
uniform vec4 uC; // cloudOffset.xy
uniform vec4 uBolt;
uniform vec4 uShaft; // verso il sole, raggi accesi
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=0.5;}return s;}
float bend(float y,float seed){
  vec2 p=vec2(y,seed);
  return (vn(p*9.)-.5)*.136+(vn(p*34.)-.5)*.057+(vn(p*105.)-.5)*.023+(vn(p*280.)-.5)*.009;
}
float arcLight(float r){
  return 3.2*exp(-abs(r)*620.)+.64*exp(-abs(r)*93.);
}
float stars(vec3 d,float scale,float thr,float seed){
  vec3 p=d*scale;vec3 c=floor(p);vec3 f=fract(p)-0.5;
  float h=h31(c+seed);
  vec3 o=(vec3(h31(c+seed+7.1),h31(c+seed+13.7),h31(c+seed+23.3))-0.5)*0.6;
  float m=smoothstep(0.17,0.02,length(f-o));
  float tw=0.8+0.2*sin(uA.w*(1.5+h*3.0)+h*40.0);
  return m*step(thr,h)*tw*(0.45+0.55*fract(h*91.7));
}
void main(void){
  vec3 d=normalize(vDir);
  float y=max(d.y,0.0);
  vec3 col=mix(uHorizon,uZenith,pow(y,0.42));
  // bagliore del sole al crepuscolo
  float sd=max(dot(normalize(vec3(d.x,0.0,d.z)+1e-5),normalize(vec3(uSunDir.x,0.0,uSunDir.z)+1e-5)),0.0);
  float hb=exp(-y*5.5);
  col+=uSunGlow*uA.x*(pow(sd,3.0)*0.55*hb+pow(sd,24.0)*0.5*exp(-y*10.0));
  float s3=max(dot(d,uSunDir),0.0);
  col+=uSunGlow*uA.x*pow(s3,180.0)*1.2*step(0.0,uSunDir.y+0.02);
  // nuvole
  vec2 cuv=d.xz/(y+0.16)*0.75+uC.xy;
  float n=fbm(cuv)+0.35*fbm(cuv*2.7-uC.xy*0.4)-0.175;
  float cov=uA.z;
  float ca=smoothstep(1.0-cov*1.15,1.22-cov*0.95,n+0.08);
  ca*=smoothstep(-0.02,0.10,d.y);
  float thick=smoothstep(1.0-cov*1.15,1.6-cov*0.9,n);
  // stelle
  // la copertura è già nella maschera delle nuvole: tra uno squarcio e l'altro le stelle restano nitide
  float sv=sqrt(uA.y)*(1.0-ca)*smoothstep(0.0,0.2,d.y+0.04);
  if(sv>0.003){
    // fascia lattiginosa: più densa di stelle minute e con un chiarore diffuso
    vec3 ax=normalize(vec3(sin(uB.z),0.45,cos(uB.z)));
    float band=exp(-abs(dot(d,ax))*5.0);
    float st=stars(d,90.0,0.66,uB.z)+0.7*stars(d,190.0,0.7-0.25*band,uB.z+31.0)+2.2*stars(d,32.0,0.9,uB.z+77.0);
    vec3 sc=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.9,0.75),h31(floor(d*90.0)));
    col+=sc*st*sv*1.35;
    col+=vec3(0.035,0.052,0.072)*band*sv*(0.35+fbm(d.xz*6.0+d.y*3.0));
  }
  // luna
  float mv=uB.y;
  if(mv>0.001){
    vec3 md=uMoonDir;
    vec3 mr=normalize(cross(vec3(0.0,1.0,0.0),md));vec3 mu=cross(md,mr);
    vec3 rel=d-md*dot(d,md);
    vec2 q=vec2(dot(rel,mr),dot(rel,mu))/0.034;
    float r2=dot(q,q);
    float ang=acos(clamp(dot(d,md),-1.0,1.0));
    float veil=1.0-0.93*ca;
    float lit=0.5-0.5*cos(uB.x*6.2831853);
    col+=vec3(0.55,0.68,1.0)*mv*lit*(0.16*exp(-ang*9.0)+0.05*exp(-ang*2.6))*(0.35+0.65*veil+0.5*ca*(1.0-thick));
    if(r2<1.0&&dot(d,md)>0.0){
      vec3 nrm=vec3(q,sqrt(1.0-r2));
      float a=uB.x*6.2831853;
      vec3 L=vec3(sin(a),0.0,-cos(a));
      float l=smoothstep(-0.03,0.12,dot(nrm,L));
      float mar=0.78+0.22*vn(q*2.3+3.0)-0.18*smoothstep(0.55,0.75,vn(q*1.4+9.0));
      vec3 mc=vec3(0.96,0.94,0.86)*mar*(l+0.018);
      float edge=smoothstep(1.0,0.92,r2);
      col=mix(col,max(col,mc*mv),edge*veil*clamp(l+0.25,0.0,1.0));
    }
  }
  // composizione nuvole: scure e pesanti da coperto, orlate di luce verso sole/luna
  float lite=pow(sd,2.0)*hb*uA.x+0.35*pow(max(dot(d,uMoonDir),0.0),6.0)*uB.y;
  vec3 cc=mix(uCloud,uCloudLit,clamp(lite*(1.0-0.6*thick)+0.12*(1.0-thick),0.0,1.0));
  col=mix(col,cc,ca*0.97);
  // foschia all'orizzonte e sotto: stesso colore della nebbia di scena
  float hz=exp(-max(d.y,0.0)*mix(22.0,1.6,uB.w));
  col=mix(col,uFog,clamp(hz*(0.55+0.45*uB.w)+uB.w*0.6,0.0,1.0));
  if(d.y<0.0)col=mix(col,uFog,smoothstep(0.0,-0.05,d.y));
  // cielo aperto attorno al sole: resta scritto nell'alfa, da lì partono i raggi fra gli alberi
  float open=uShaft.w*smoothstep(0.8,0.99,dot(d,uShaft.xyz))*(1.0-0.8*ca)*smoothstep(-0.03,0.02,d.y);
  if(uBolt.w>0.001){
    float front=dot(d.xz,uBolt.xy), side=dot(d.xz,vec2(uBolt.y,-uBolt.x));
    float glow=pow(max(0.,dot(d,normalize(vec3(uBolt.x,.42,uBolt.y)))),9.);
    float energy=.19+glow*(.54+.8*thick);
    if(front>.48 && abs(side)<.43 && d.y>0.){
      float h=d.y/front, x=side/front, seed=uBolt.z;
      float core=arcLight(x-bend(h,seed));
      for(int i=0;i<4;i++){
        float k=float(i), top=.28+.105*k+.045*h21(vec2(k,seed)), t=top-h;
        if(t>0. && t<.24){
          float fork=bend(top,seed)+(.44+.26*h21(vec2(seed,k)))*t*(mod(k,2.)*2.-1.);
          fork+=.63*(bend(h,seed+k+3.)-bend(top,seed+k+3.));
          core+=arcLight(x-fork)*.42*(1.-smoothstep(.06,.24,t));
        }
      }
      energy+=core*(1.-smoothstep(.52,.79,h));
    }
    col+=vec3(.69,.81,1.)*energy*uBolt.w;
  }
  if(d.y<0.42 && d.y> -0.22){
    vec2 az=normalize(d.xz);
    float angle=atan(az.y,az.x)*0.15915494;
    float night=uC.z;
    for(int layer=0;layer<3;layer++){
      float k=float(layer),rise=d.y+uC.w*(0.00032+0.00023*k);
      vec2 uv=az*(4.4+k*1.7)+k*18.6;
      float crest=(0.24-0.073*k)*(0.31+1.22*fbm(uv))+0.018*(vn(uv*16.0)-0.5);
      float cell=angle*(2200.0-250.0*k)+1.4*vn(uv*28.0);
      float pine=(1.0-abs(fract(cell)*2.0-1.0))*(0.35+0.65*h21(vec2(floor(cell),k)));
      float treeline=crest+pine*k*0.0045;
      float depth=treeline-rise;
      float shade=vn(uv*5.0+vec2(rise*13.0,rise*2.0));
      vec3 rock=mix(vec3(0.39,0.52,0.63),vec3(0.13,0.27,0.34),night);
      rock*=1.0-0.19*k+0.27*(shade-0.5);
      float veil=clamp(0.59-0.11*k+0.66*smoothstep(0.0,0.12,crest-rise)+uB.w*0.64,0.0,1.0);
      col=mix(col,mix(uFog*rock,uFog,veil),smoothstep(-0.001,0.001,depth));open*=1.0-0.9*smoothstep(-0.001,0.001,depth);
    }
    col=mix(col,uFog,1.0-smoothstep(-0.02,0.095,d.y+uC.w*0.00055));
  }
  gl_FragColor=vec4(col,1.0-clamp(open,0.0,1.0));
}`;

/** Uniform vettoriali persistenti: registrati una volta e poi mutati (nessuna allocazione per frame). */
export function u3(mat: ShaderMaterial, name: string): Vector3 { const v = new Vector3(); mat.setVector3(name, v); return v; }
export function u4(mat: ShaderMaterial, name: string): Vector4 { const v = new Vector4(); mat.setVector4(name, v); return v; }
export const set3 = (v: Vector3, c: RGB) => v.set(c[0], c[1], c[2]);

export class SkyRenderer {
  readonly mesh: Mesh;
  private mat: ShaderMaterial;
  private offX = 0; private offZ = 0;
  private tmp: RGB = [0, 0, 0];
  private u: Record<string, Vector3> = {};
  readonly bolt: Vector4;
  private uA: Vector4; private uB: Vector4; private uC: Vector4; private uShaft: Vector4;

  constructor(scene: Scene) {
    const m = new Mesh('dc.sky', scene);
    const vd = new VertexData();
    vd.positions = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
    vd.indices = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2];
    vd.applyToMesh(m, false);
    const names = ['uCam', 'uZenith', 'uHorizon', 'uFog', 'uCloud', 'uCloudLit', 'uSunGlow', 'uSunDir', 'uMoonDir'];
    this.mat = new ShaderMaterial('dc.sky', scene, { vertex: 'dcSky', fragment: 'dcSky' }, {
      attributes: ['position'], uniforms: ['viewProjection', ...names, 'uA', 'uB', 'uC', 'uShaft', 'uBolt'],
    });
    for (const n of names) this.u[n] = u3(this.mat, n);
    this.bolt = u4(this.mat, 'uBolt');
    this.uA = u4(this.mat, 'uA'); this.uB = u4(this.mat, 'uB'); this.uC = u4(this.mat, 'uC'); this.uShaft = u4(this.mat, 'uShaft');
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    this.mat.fogEnabled = false;
    m.material = this.mat;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    m.applyFog = false;
    this.mesh = m;
  }

  update(dt: number, time: number, cam: { x: number; y: number; z: number }, sky: SkyState, weather: WeatherState, pal: SkyPalette): void {
    const w = 0.004 + 0.03 * weather.wind;
    this.offX += Math.sin(weather.windDir) * w * dt; this.offZ += Math.cos(weather.windDir) * w * dt;
    if (Math.abs(this.offX) > 512) this.offX = 0;
    if (Math.abs(this.offZ) > 512) this.offZ = 0;
    const u = this.u;
    u.uCam.set(cam.x, cam.y, cam.z);
    set3(u.uZenith, pal.zenith); set3(u.uHorizon, pal.horizon); set3(u.uFog, pal.fog); set3(u.uCloud, pal.cloud);
    set3(u.uCloudLit, pal.cloudLit); set3(u.uSunGlow, pal.sunGlow);
    set3(u.uSunDir, dirFromAzEl(sky.sunAzimuth, sky.sunElevation, this.tmp));
    set3(u.uMoonDir, dirFromAzEl(sky.moonAzimuth, sky.moonElevation, this.tmp));
    const precip = weather.precipType === 'none' ? 0 : weather.precip;
    this.uA.set(pal.sunGlowAmount, clamp01(sky.starVisibility), clamp01(weather.cloud), time % 3600);
    this.uB.set(sky.moonPhase, sstep(-0.06, 0.03, sky.moonElevation), (sky.starSeed % 997) * 0.37, clamp01(Math.pow(clamp01(weather.fog), 0.8) + precip * 0.35));
    this.uC.set(this.offX, this.offZ, pal.night, cam.y);
    this.uShaft.set(fog.dir[0], fog.dir[1], fog.dir[2], fog.rays[0] > 0.002 ? 1 : 0);
  }

  /** Il punto da cui si guarda: chi disegna un riflesso lo sposta. */
  get eye(): Vector3 { return this.u.uCam; }
  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}
