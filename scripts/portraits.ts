import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { model } from '../src/client/metalwork';
import { FINDS } from '../src/shared/catalog';
const canvas=document.createElement('canvas');
canvas.width=canvas.height=768;
document.body.append(canvas);
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,alpha:true});
const scene=new Scene(engine);
scene.clearColor.set(0,0,0,0);
const cam=new FreeCamera('studio',new Vector3(0,0,8),scene);
cam.setTarget(Vector3.Zero());cam.mode=1;
cam.orthoLeft=cam.orthoBottom=-2;cam.orthoRight=cam.orthoTop=2;
new HemisphericLight('sky',new Vector3(0,1,1),scene).intensity=0.63;
new DirectionalLight('sun',new Vector3(-0.49,-0.65,-1),scene).intensity=0.79;
new DirectionalLight('edge',new Vector3(1,-0.3,0.2),scene).intensity=0.62;
const materials=[0.02,0.16,0.45,0.98].map(v=>{const m=new StandardMaterial('metal',scene);m.backFaceCulling=false;m.specularPower=24;m.specularColor.setAll(v);return m;});
Object.assign(window,{keys:FINDS.map(f=>f.key),portrait:async(key:string)=>{
  for(const m of [...scene.meshes])m.dispose();
  for(let i=0;i<16;i++){
    const m=model(key,i%4,i>>2).build(key,scene,materials[i>>2]);
    m.position.set(1.5-i%4,1.5-(i>>2),0);m.rotation.set(0.24,-0.285,0.092);
  }
  await scene.whenReadyAsync();
  scene.render();scene.render();
  return canvas.toDataURL('image/webp',0.95);
}});
import {detectorParts} from '../src/client/detectors';
import {DETECTORS} from '../src/shared/catalog';
import {Figure} from '../src/client/figure';
import {DEFAULT_OUTFIT} from '../src/shared/catalog';
Object.assign(window,{gear:DETECTORS.map(d=>d.key),tool:async(key:string)=>{
  for(const m of [...scene.meshes])m.dispose();
  const {shaft,coil}=detectorParts(key);
  const a=shaft.build('shaft',scene,materials[2]),b=coil.build('plate',scene,materials[2]);
  a.rotation.set(0.86,-0.98,0.12);
  const delta=Vector3.TransformNormal(new Vector3(0,0,1),a.computeWorldMatrix(true));
  a.position.copyFrom(delta.scale(-0.49));b.position.copyFrom(delta.scale(0.51));
  b.rotation.set(-0.64,-0.4,0.35);
  cam.orthoLeft=cam.orthoBottom=-0.59;cam.orthoRight=cam.orthoTop=0.59;
  await scene.whenReadyAsync();scene.render();scene.render();
  return canvas.toDataURL('image/webp',0.95);
},lineup:async()=>{
  for(const m of [...scene.meshes])m.dispose();
  engine.setSize(1380,540);
  cam.position.set(0,3.8,8);cam.setTarget(new Vector3(0,0.64,0.2));
  cam.orthoLeft=-2.3;cam.orthoBottom=-0.9;cam.orthoRight=2.3;cam.orthoTop=0.9;
  for(let i=0;i<3;i++){
    const f=new Figure(scene,materials[0],()=>{});
    const outfit=structuredClone(DEFAULT_OUTFIT);
    ['hat','top','legs','boots','patch'].forEach((slot,k)=>outfit[slot]={key:'wear-'+[['miner','rescue','sideband','mud','medic'],['pilot','fisher','hunter','steel','leaf'],['royal','knight','armour','polar','crystal']][i][k],color:[[0,1,7,4,0],[7,4,3,7,6],[12,5,5,9,12]][i][k]});
    f.dress({hair:i,skin:i,build:i,sex:i===1?'female':'male'},outfit,DETECTORS[i].key,'vanga','pungiglione');
    f.levels={detector:i+7};
    const x=(1-i)*1.45;
    for(let n=0;n<6;n++)f.pose(0.1,x,0,0,-0.38,0,'detector',new Vector3(x-0.459,0,0.704));
  }
  await scene.whenReadyAsync();scene.render();scene.render();
  return canvas.toDataURL('image/png');
}});
