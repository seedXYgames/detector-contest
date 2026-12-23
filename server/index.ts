// Avvio: serve il gioco compilato e il mondo condiviso sulla stessa porta.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import type { ClientMessage } from '../src/shared/protocol';
import { Db } from './db';
import { Game, type Session } from './game';

const PORT = Number(process.env.PORT ?? 8080);
const DATA = process.env.DATA_DIR ?? './data';
const DIST = resolve(process.env.DIST_DIR ?? './dist');
/** Siti da cui si può giocare, separati da virgola. Vuoto = solo l'indirizzo del server stesso. */
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean);

const db = new Db(join(DATA, 'world.db'));
const game = new Game(db, { timeZone: process.env.WORLD_TZ ?? 'Europe/Rome' });

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const http = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') { res.end(JSON.stringify({ month: game.month, players: game.sessions.size })); return; }
  let file: string;
  try { file = normalize(join(DIST, decodeURIComponent(url.pathname))); } catch { res.writeHead(400).end(); return; }
  if (file.endsWith(sep)) file = join(file, 'index.html');
  if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
  createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({
  server: http, path: '/ws', maxPayload: 16 * 1024,
  verifyClient: ({ origin, req }: { origin: string; req: { headers: { host?: string } } }) => {
    if (!origin) return true;
    try { return new URL(origin).host === req.headers.host || ORIGINS.includes(origin); } catch { return false; }
  },
});
wss.on('connection', (ws) => {
  let session: Session | null = null;
  let budget = 120, last = Date.now();
  let alive = true;
  ws.on('pong', () => { alive = true; });
  const ping = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 20000);
  ws.on('message', (raw) => {
    // al massimo 80 messaggi al secondo per giocatore
    const t = Date.now();
    budget = Math.min(120, budget + ((t - last) / 1000) * 80); last = t;
    if (--budget < 0) return;
    let m: ClientMessage;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (session) game.handle(session, m);
      else if (m.t === 'hello') session = game.hello(m, { send: (o) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(o)); }, close: () => ws.close() });
    } catch (e) {
      console.error('messaggio non gestito:', e);
    }
  });
  ws.on('close', () => { clearInterval(ping); if (session) game.leave(session); });
  ws.on('error', () => ws.terminate());
});

setInterval(() => { try { game.tick(); } catch (e) { console.error('tick:', e); } }, 1000);
setInterval(() => { if (game.sessions.size) game.broadcast(game.playersMessage()); }, 100);
const backup = () => { try { db.backup(new Date().toISOString().slice(0, 10)); } catch (e) { console.error('copia di sicurezza:', e); } };
backup();
setInterval(backup, 3600_000);

const stop = () => { for (const s of [...game.sessions]) { game.leave(s); s.close(); } db.close(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
http.listen(PORT, () => console.log(`Detector Contest: http://localhost:${PORT} · mondo ${game.month}`));
