// Accesso con l'account SeedXY: il browser porta un gettone Firebase, il server ne controlla firma, progetto e scadenza.
import { createPublicKey, verify, type KeyObject } from 'node:crypto';

/** `name` = nome utente permanente dell'account; null finché non è stato scelto. */
export interface Account { uid: string; name: string | null }
export interface AccountOptions { project?: string; fetch?: typeof fetch; now?: () => number }

const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const NAME = /^[A-Za-z0-9_]{3,16}$/;

export class Accounts {
  private keys = new Map<string, KeyObject>();
  private keysUntil = 0;
  private readonly project: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  constructor(o: AccountOptions = {}) { this.project = o.project ?? 'seedxy-games'; this.fetch = o.fetch ?? fetch; this.now = o.now ?? Date.now; }

  private async key(kid: string): Promise<KeyObject | undefined> {
    if (this.now() > this.keysUntil || !this.keys.has(kid)) {
      const r = await this.fetch(KEYS, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`chiavi di accesso: ${r.status}`);
      const { keys } = (await r.json()) as { keys: ({ kty: string; n: string; e: string; kid: string })[] };
      this.keys = new Map(keys.map((k) => [k.kid, createPublicKey({ key: { kty: k.kty, n: k.n, e: k.e }, format: 'jwk' })]));
      const age = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1] ?? 3600);
      this.keysUntil = this.now() + age * 1000;
    }
    return this.keys.get(kid);
  }

  /** Restituisce l'account solo se il gettone è autentico; altrimenti null. */
  async check(token: unknown, username: unknown): Promise<Account | null> {
    if (typeof token !== 'string' || token.length > 4096) return null;
    const [h, p, s, extra] = token.split('.');
    if (!h || !p || !s || extra !== undefined) return null;
    let head: any, body: any;
    try { head = JSON.parse(Buffer.from(h, 'base64url').toString()); body = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch { return null; }
    if (head?.alg !== 'RS256' || typeof head.kid !== 'string') return null;
    const key = await this.key(head.kid), t = this.now() / 1000;
    if (!key || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))) return null;
    if (body.aud !== this.project || body.iss !== `https://securetoken.google.com/${this.project}` || !(body.exp > t) || !(body.iat <= t + 300)) return null;
    const uid = body.sub;
    if (typeof uid !== 'string' || !uid || uid.length > 128) return null;
    return { uid, name: await this.nameOf(uid, username) };
  }

  /** Il nome vale solo se il registro pubblico dei nomi lo assegna a questo account. */
  private async nameOf(uid: string, username: unknown): Promise<string | null> {
    if (typeof username !== 'string' || !NAME.test(username)) return null;
    try {
      const r = await this.fetch(`https://firestore.googleapis.com/v1/projects/${this.project}/databases/(default)/documents/usernames/${username.toLowerCase()}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return null;
      const { fields } = (await r.json()) as { fields?: { uid?: { stringValue?: string }; name?: { stringValue?: string } } };
      const name = fields?.name?.stringValue;
      return fields?.uid?.stringValue === uid && name && NAME.test(name) ? name : null;
    } catch { return null; }
  }
}
