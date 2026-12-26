// Collegamento al server del mondo. Le richieste portano un codice unico: se la connessione cade si ripetono
// identiche e il server restituisce l'esito originale.
import { remember } from './engraving';
import type { Body } from '../shared/catalog';
import type { ClientMessage, ServerMessage } from '../shared/protocol';

export interface Reply { ok: boolean; err?: string; data?: any }

const TOKEN_KEY = 'dc.player.v1';
const url = (): string => {
  const custom = import.meta.env.VITE_SERVER_URL as string | undefined;
  return custom || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
};
/** Chiave segreta di questo browser: identifica il personaggio. */
function token(): string {
  let t = localStorage.getItem(TOKEN_KEY);
  if (!t) {
    t = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(TOKEN_KEY, t);
  }
  return t;
}

export class Net {
  private ws: WebSocket | null = null;
  private pending = new Map<string, { m: ClientMessage; done: (r: Reply) => void }>();
  private ready = false;
  private stopped = false;
  private delay = 500;
  /** Personaggio scelto; null finché si sta scegliendo. Se la connessione cade si rientra con lo stesso. */
  slot: number | null = null;
  constructor(private on: (m: ServerMessage) => void, private status: () => void, private proof: () => Promise<{ token: string; username: string | null } | undefined>) {}

  connect(): void {
    const ws = (this.ws = new WebSocket(url()));
    ws.onopen = () => { this.delay = 500; this.lobby(); void (this.slot === null ? this.slots() : this.hello()); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data) as ServerMessage;
      if (m.t === 'res') { const p = this.pending.get(m.id); this.pending.delete(m.id); if(m.ok)remember(m.data);p?.done(m); return; }
      if (m.t === 'bye') this.stopped = true;
      const again = m.t === 'welcome' && !this.ready;
      if (again) this.ready = true;
      this.on(m);
      if (again) for (const p of this.pending.values()) this.raw(p.m);
    };
    ws.onclose = () => {
      this.ready = false;
      if (this.stopped) return;
      this.status();
      setTimeout(() => this.connect(), this.delay);
      this.delay = Math.min(8000, this.delay * 1.7);
    };
  }
  /** Entra con il personaggio scelto; con nome e aspetto lo crea se il posto è libero. */
  async hello(name?: string, body?: Body): Promise<void> {
    const ws = this.ws, slot = this.slot ?? 0, account = await this.proof();
    if (ws === this.ws) this.raw({ t: 'hello', token: token(), slot, name, body, account });
  }
  async slots(): Promise<void> {
    this.slot = null;
    const ws = this.ws, account = await this.proof();
    if (ws === this.ws) this.raw({ t: 'slots', token: token(), account });
  }
  async erase(slot: number, name: string): Promise<void> {
    const ws = this.ws, account = await this.proof();
    if (ws === this.ws) this.raw({ t: 'erase', token: token(), slot, name, account });
  }
  /** Il giocatore è entrato o uscito dal suo account: ci si ripresenta al server. */
  restart(): void { this.stopped = false; if (this.ws && this.ws.readyState <= WebSocket.OPEN) this.ws.close(); }
  /** Ricomincia con un personaggio nuovo, lasciando intatto quello legato all'account. */
  newGuest(): void { this.slot = null; localStorage.removeItem(TOKEN_KEY); this.restart(); }
  private raw(m: ClientMessage): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  /** Notizie per la schermata d'ingresso: si possono chiedere anche prima di avere un personaggio. */
  lobby(): void { this.raw({ t: 'lobby' }); }
  send(m: ClientMessage): void { if (this.ready) this.raw(m); }
  request(op: string, args: Record<string, unknown> = {}): Promise<Reply> {
    const m: ClientMessage = { t: 'req', id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, op, args };
    return new Promise((done) => { this.pending.set(m.id, { m, done }); this.send(m); });
  }
}
