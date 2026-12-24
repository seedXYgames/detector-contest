// Lavora in disparte: un ritratto alla volta, senza far saltare fotogrammi al gioco.
import { snap, type SnapJob } from './snap';

addEventListener('message', (e: MessageEvent<{ key: string; job: SnapJob }>) => {
  const s = snap(e.data.job);
  (postMessage as (m: unknown, t: Transferable[]) => void)({ key: e.data.key, ...s }, [s.data.buffer]);
});
