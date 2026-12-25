// Account SeedXY: lo stesso accesso del sito e degli altri giochi. Se il sito non risponde si gioca con il personaggio del browser.
interface SeedXY { getUser(): { uid: string; name: string; username?: string | null } | null; getIdToken?(): Promise<string | null>; togglePanel(open?: boolean): void }
declare global { interface Window { SeedXY?: SeedXY } }

const SCRIPT = (import.meta.env.VITE_ACCOUNT_URL as string | undefined) ?? 'https://seedxygames.github.io/seedxy-auth.js';

export class AccountLink {
  /** Pronto quando si sa se il giocatore è collegato; dopo l'attesa massima si procede comunque. */
  private ready: Promise<void>;
  private who = '';
  /** `same` = stesso account, è cambiato solo il nome utente. */
  constructor(changed: (same: boolean) => void) {
    // lo script del sito riconosce i giochi dall'indirizzo: qui va detto esplicitamente, o il suo pulsante coprirebbe la partita
    const inGame = () => document.body.classList.add('sx-in-game');
    inGame();
    this.ready = new Promise((done) => {
      const s = document.createElement('script');
      s.type = 'module'; s.src = SCRIPT; s.onerror = () => done(); s.onload = inGame;
      let known = false;
      addEventListener('seedxy:state-changed', () => {
        inGame();
        const u = window.SeedXY?.getUser(), key = u ? `${u.uid}/${u.username ?? ''}` : '';
        if (known && key !== this.who) { const same = !!key && key.split('/')[0] === this.who.split('/')[0]; this.who = key; changed(same); }
        this.who = key; known = true; done();
      });
      setTimeout(done, 4000);
      document.head.append(s);
    });
  }
  get available(): boolean { return !!window.SeedXY?.getIdToken; }
  get user(): string | null { const u = window.SeedXY?.getUser(); return u ? u.username || u.name : null; }
  open(): void { window.SeedXY?.togglePanel(true); }
  /** Gettone da mostrare al server di gioco; undefined per chi gioca senza account. */
  async proof(): Promise<{ token: string; username: string | null } | undefined> {
    await this.ready;
    const u = window.SeedXY?.getUser();
    if (!u) return undefined;
    try { const token = await window.SeedXY!.getIdToken?.(); return token ? { token, username: u.username ?? null } : undefined; } catch { return undefined; }
  }
}
