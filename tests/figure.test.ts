import { expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Figure } from '../src/client/figure';
import { DEFAULT_OUTFIT, DIGGERS, PINPOINTERS } from '../src/shared/catalog';

vi.mock('../src/client/surface', () => ({ encodeSkin: () => 1 }));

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
          expect(item.parent).toBe(tool === slot ? null : scene.getMeshByName('body'));
        }
      }
      f.dress({ ...body, sex: 'female' }, { ...DEFAULT_OUTFIT, hat: { key: 'cap', color: 2 } }, 'grillo', shovel.key, pin.key);
      f.pose(0.1,0,0,0,0,0,'detector',new Vector3(0,0,1));
      expect(scene.getMeshByName('spade')!.parent).toBe(scene.getMeshByName('body'));
      expect(scene.getMeshByName('pin')!.parent).toBe(scene.getMeshByName('body'));
    }
  } finally { f.dispose(); engine.dispose(); }
});
