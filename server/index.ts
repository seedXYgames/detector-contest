// Avvio: serve il gioco compilato e il mondo condiviso sulla stessa porta.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage } from '../src/shared/protocol';
import { Accounts } from './account';
import { Db } from './db';
import { Game, type Session } from './game';

const PORT = Number(process.env.PORT ?? 8080);
const DATA = process.env.DATA_DIR ?? './data';
const DIST = resolve(process.env.DIST_DIR ?? './dist');
/** Siti da cui si può giocare, separati da virgola. Vuoto = solo l'indirizzo del server stesso. */
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean);

const db = new Db(join(DATA, 'world.db'));
/** Durata delle gare del Dungeon: Ranked e guerre tra Club. */
const minutes = (key: string, usual: number): number => {
  const n = Number(process.env[key] ?? usual);
  if (!(n > 0 && n <= 60)) throw new Error(`${key} deve essere un numero di minuti fra 1 e 60`);
  return n;
};
const game = new Game(db, { timeZone: process.env.WORLD_TZ ?? 'Europe/Rome', rankedMinutes: minutes('RANKED_MINUTES', 8), warMinutes: minutes('WAR_MINUTES', 15), gods: (process.env.GOD_PLAYERS ?? '').split(',').map((n) => n.trim()).filter(Boolean) });
const accounts = new Accounts();

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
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
/** Modalità god senza elenco di nomi solo per chi gioca sullo stesso computer del server, non attraverso un proxy. */
const isLocal = (req: IncomingMessage): boolean => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') && !req.headers['x-forwarded-for'] && !req.headers.forwarded && /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(req.headers.host ?? '');
wss.on('connection', (ws, req) => {
  const local = isLocal(req);
  let session: Session | null = null;
  let budget = 120, last = Date.now();
  let alive = true, greeting = false;
  const greet = async (m: Extract<ClientMessage, { t: 'hello' | 'slots' | 'erase' }>) => {
    greeting = true;
    const send = (o: ServerMessage) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(o)); };
    try {
      // se la verifica dell'account non risponde si gioca comunque con il personaggio del browser
      const account = m.account ? await accounts.check(m.account.token, m.account.username).catch((e) => { console.error('account:', e); return null; }) : null;
      if (ws.readyState !== ws.OPEN) return;
      const link = { send, close: () => ws.close() };
      if (m.t === 'slots') game.slots(m, link, account); else if (m.t === 'erase') game.erase(m, link, account); else session = game.hello(m, link, account, local);
    } catch (e) { console.error('accesso non riuscito:', e); } finally { greeting = false; }
  };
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
      if (m.t === 'lobby') { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ t: 'lobby', lobby: game.lobby() } satisfies ServerMessage)); }
      else if (session) game.handle(session, m);
      else if ((m.t === 'hello' || m.t === 'slots' || m.t === 'erase') && !greeting) void greet(m);
    } catch (e) {
      console.error('messaggio non gestito:', e);
    }
  });
  ws.on('close', () => { clearInterval(ping); if (session) game.leave(session); });
  ws.on('error', () => ws.terminate());
});

setInterval(() => { try { game.tick(); } catch (e) { console.error('tick:', e); } }, 1000);
setInterval(() => { game.sendPlayers(); }, 100);
setInterval(() => { try { game.bots.step(); } catch (e) { console.error('prova:', e); } }, 50);
const backup = () => { try { db.backup(new Date().toISOString().slice(0, 10)); } catch (e) { console.error('copia di sicurezza:', e); } };
backup();
setInterval(backup, 3600_000);

const stop = () => { for (const s of [...game.sessions]) { game.leave(s); s.close(); } db.close(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
/** `npm start` apre la pagina nel browser; nel container il server parte senza `--open`. */
const openPage = (url: string): void => {
  const [cmd, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => console.log(`Apri ${url} nel browser.`)).unref();
};
http.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Detector Contest: ${url} · mondo ${game.month}`);
  if (process.argv.includes('--open')) openPage(url);
});
