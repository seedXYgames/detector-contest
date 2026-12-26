import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { Rng } from '../shared/rng';

type Point = [number, number];

export class Lightning {
  readonly texture: DynamicTexture;
  private seed = -1;

  constructor(scene: Scene) {
    this.texture = new DynamicTexture('storm.channels', 1024, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
    this.texture.wrapU = this.texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.texture.update(false);
  }

  draw(seed: number): void {
    if (this.seed === seed) return;
    this.seed = seed;
    const r = new Rng('channels.' + seed), ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1024, 1024);
    ctx.lineJoin = ctx.lineCap = 'round';
    const paths: { line: Path2D; width: number; opacity: number }[] = [];
    const channel = (from: Point, to: Point, depth: number, strength: number) => {
      let points = [from, to];
      for (let i = 0; i < 7 - depth; i++) {
        const refined = [from];
        for (let j = 1; j < points.length; j++) {
          const [x, y] = points[j - 1], [u, v] = points[j];
          const offset = r.range(-1, 1) * (i === 0 ? .09 : .21);
          refined.push([(x + u) / 2 + (v - y) * offset, (y + v) / 2 - (u - x) * offset], points[j]);
        }
        points = refined;
      }
      const line = new Path2D();
      line.moveTo(...from);
      for (const point of points) line.lineTo(...point);
      paths.push({ line, width: [2.4, 1.35, .85][depth], opacity: strength });
      if (depth === 2) return;
      const count = depth ? 2 : 8;
      for (let i = 0; i < count; i++) {
        const at = points[Math.floor((i + r.range(.3,.9)) * .82 / count * points.length)];
        const length = r.range(.12,.34) * (to[1] - from[1]);
        const side = (i % 2 ? 1 : -1) * r.range(.32,1.05);
        channel(at, [at[0] + side * length, at[1] + length], depth + 1, strength * r.range(.36,.75));
      }
    };
    channel([r.range(390,634), 0], [512, 1024], 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fff';
    for (const [scale, opacity] of [[21,.008],[16,.01],[12,.014],[9,.018],[7,.026],[5,.04],[3.6,.062],[2.5,.1],[1.6,.18],[1,1]]) {
      for (const path of paths) {
        ctx.globalAlpha = opacity * path.opacity;
        ctx.lineWidth = scale * path.width;
        ctx.stroke(path.line);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    this.texture.update(false);
  }
}
