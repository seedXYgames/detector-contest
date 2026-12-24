// Lavora in disparte: scolpisce i personaggi senza far saltare fotogrammi al gioco.
import { carve, type Job } from './shapes';

addEventListener('message', (e: MessageEvent<{ key: string; job: Job }>) => {
  const s = carve(e.data.job);
  const list = [s.pos.buffer, s.nor.buffer, s.col.buffer, s.idx.buffer]; if (s.bone) list.push(s.bone.buffer);
  (postMessage as (m: unknown, t: Transferable[]) => void)({ key: e.data.key, ...s }, list as Transferable[]);
});
