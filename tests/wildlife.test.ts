import { expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Wildlife } from '../src/client/wildlife';
import { generateWorld, TreeIndex, solidGap } from '../src/shared/world';
import { Rng } from '../src/shared/rng';

// i corpi veri arrivano da file: qui basta sapere dove stanno
vi.mock('../src/client/rig', () => ({
  named: () => ({}),
  RigPack: class { data() { return Promise.resolve(new ArrayBuffer(0)); } },
  Rig: class { meshes = []; body = {}; frames() { return 8; } sample() {} apply() {} },
}));

it('la fauna resta al riparo in vista e si rimuove solo lontano e fuori campo', async () => {
  const engine = new NullEngine(), scene = new Scene(engine);
  const camera = new FreeCamera('c', Vector3.Zero(), scene);
  const world = generateWorld(47), trees = new TreeIndex(world);
  const rng = new Rng('wildlife');
  const random = vi.spyOn(Math, 'random').mockImplementation(() => rng.next());
  try {
    for (const roll of [0.4, 0.8, 0.95, 0.99]) {
      const animals = new Wildlife(scene, () => {});
      await Promise.resolve();
      camera.isInFrustum = () => true;
      let x = 100;
      const tick = (n: number) => {
        for (let i=0;i<n;i++) animals.update(world, trees, x, 160, 0, 0.05);
      };
      tick(1);
      const active = () => scene.transformNodes.find(m => m.name === 'wildlife' && m.isEnabled());
      for (let i=0; i<30 && !active(); i++) {
        x+=10;
        random.mockReturnValueOnce(0.5).mockReturnValueOnce(roll);
        animals.update(world, trees, x, 160, 0, 121);
      }
      const body = active()!;
      expect(body).toBeDefined();
      for (let i=0;i<350;i++) {
        tick(1);
        expect(solidGap(world, trees, body.position.x, body.position.z)).toBeGreaterThan(0);
      }
      x-=150;
      tick(140);
      expect(body.isEnabled()).toBe(true);
      camera.isInFrustum = () => false;
      tick(110);
      expect(body.isEnabled()).toBe(false);
    }
  } finally { random.mockRestore(); engine.dispose(); }
});
