import { expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { GRIP_UP } from '../src/client/detectors';
import { RIG } from '../src/client/people';
import { Figure } from '../src/client/figure';
import { DEFAULT_OUTFIT, DIGGERS, PINPOINTERS } from '../src/shared/catalog';

it('gli strumenti passano dalla cintura alla mano e restano disponibili dopo il cambio di abito', () => {
  const engine = new NullEngine(), scene = new Scene(engine);
  const f = new Figure(scene, new StandardMaterial('gear',scene), () => {});
  const body = { skin: 1, hair: 2, build: 1 };
  try {
    for (const shovel of DIGGERS) for (const pin of PINPOINTERS) {
      f.dress(body, DEFAULT_OUTFIT, 'grillo', shovel.key, pin.key);
      for (const tool of ['detector', 'digger', 'pinpointer', 'detector'] as const) {
        f.pose(0.1, 0, 0, 0, 0, 0, tool, new Vector3(0,0,1));
        for (const [mesh,slot] of [['spade','digger'],['pin','pinpointer']]) {
          const item = scene.getMeshByName(mesh)!;
          expect(item.isEnabled()).toBe(true);
          expect(item.parent).toBe(tool === slot ? null : scene.getTransformNodeByName('figure')!);
        }
      }
      f.dress({ ...body, sex: 'female' }, { ...DEFAULT_OUTFIT, hat: { key: 'cap', color: 2 } }, 'grillo', shovel.key, pin.key);
      f.pose(0.1,0,0,0,0,0,'detector',new Vector3(0,0,1));
      expect(scene.getMeshByName('spade')!.parent).toBe(scene.getTransformNodeByName('figure')!);
      expect(scene.getMeshByName('pin')!.parent).toBe(scene.getTransformNodeByName('figure')!);
    }
  } finally { f.dispose(); engine.dispose(); }
});

it('il gomito segue la piastra mantenendo le lunghezze e la presa',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const f=new Figure(scene,new StandardMaterial('gear',scene),()=>{});
  try {
    f.dress({skin:1,hair:1,build:1},DEFAULT_OUTFIT,'gufo','vanga','pungiglione');
    let last:Vector3|undefined;
    for(const x of [-0.5,0.5]){
      f.pose(0.05,0,0,0,0,0,'detector',new Vector3(x,-0.05,0.7));
      const shoulder=scene.getMeshByName('armR')!.position, elbow=scene.getMeshByName('wristR')!.position;
      const stem=scene.getMeshByName('shaft')!.position;
      const tip=new Vector3(x,-.015,.7);
      const hand=elbow.add(new Vector3(0,0,RIG.arm).applyRotationQuaternion(scene.getMeshByName('wristR')!.rotationQuaternion!));
      const lie=tip.subtract(hand).normalize();
      const grip=stem.add(Vector3.Up().subtract(lie.scale(lie.y)).normalize().scale(GRIP_UP));
      expect(Vector3.Distance(grip,hand)).toBeCloseTo(0,5);
      expect(Vector3.Distance(shoulder,elbow)).toBeCloseTo(RIG.arm,5);
      expect(Vector3.Distance(grip,elbow)).toBeCloseTo(RIG.arm,5);
      if(last)expect(Vector3.Distance(last,elbow)).toBeGreaterThan(0.02);
      last=elbow.clone();
    }
  } finally {scene.dispose();engine.dispose();}
});
