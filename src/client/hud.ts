// Ciò che resta sullo schermo durante la ricerca: strumento attivo, ora, meteo, torcia, registro.
import { ACHIEVEMENT } from '../shared/achievements';
import { findType, isCelebrated, isNotable, type Rarity } from '../shared/catalog';
import type { ToolSlot } from '../shared/catalog';
import { levelOf, xpForLevel } from '../shared/clock';
import type { LogEntry, Profile, Tool, TestView } from '../shared/protocol';
import { IRON_MAX, type Weather } from '../shared/signal';
import { findArt, ICONS, MEDAL, weatherIcon } from './art';
import { el, icon } from './dom';
import { hue } from './bits';
import { name, num, t } from './i18n';
import { idColor } from './sweep';

export interface Prompt { key: string; label: string; icon?: string; run?: () => void }

/** Promemoria sotto la barra in alto: direzione (radianti, 0 = davanti) e testo. */
export interface Goal { text: string; turn: number | null }

export class Hud {
  readonly root = el('div', { class: 'hud', hidden: true });
  private clock = el('b'); private sky = icon(''); private coins = el('span'); private torchBar = el('div', { class: 'fill' }); private torch = el('div', { class: 'chip torch' }); private spare = el('span');
  private tools = {} as Record<Tool, HTMLElement>;
  private idEl = el('div', { class: 'id' }, '--'); private kind = el('div', { class: 'kind' }); private bars = Array.from({ length: 12 }, () => el('i')); private trace = el('canvas', { width: 280, height: 70 });
  private meter = el('div', { class: 'meter' }); private pinEl = el('div', { class: 'pinm', hidden: true }); private pinFill = el('div', { class: 'fill' });
  /** esperienza verso il prossimo livello, sopra il quadrante */
  private lvNum = el('b'); private xpFill = el('div', { class: 'fill' }); private xpText = el('span'); private lv = 0;
  private xpBar = el('div', { class: 'xpbar' }, el('div', { class: 'track' }, this.xpFill, this.xpText), el('div', { class: 'crest' }, this.lvNum));
  private pinName = el('b', {}, 'PIN');
  private prompts = el('div', { class: 'prompts' });
  readonly log = el('ul', { class: 'log', 'aria-live': 'polite' });
  readonly chat = el('form', { class: 'chat', hidden: true }); readonly chatInput = el('input', { maxlength: 200, autocomplete: 'off' });
  private toasts = el('div', { class: 'toasts', role: 'status' }); private banner = el('div', { class: 'banner', hidden: true });
  private net = el('div', { class: 'net', hidden: true });
  private speed = el('b', { class: 'speed' });
  private left = el('div', { class: 'chip remain' });
  private goals = el('div', { class: 'goals' }); private goalText: { arrow: HTMLElement; text: HTMLElement; box: HTMLElement }[] = [];
  private test = el('div', { class: 'testbar', hidden: true });
  private samples: { id: number; s: number }[] = [];
  private promptKey = ''; private bannerTimer = 0; private pulse = 0;

  /** caddy comprato: si chiama e si ripone */
  private cart: HTMLButtonElement;

  constructor(onChat: (text: string | null) => void, onTool: (k: Tool) => void, onCart: () => void) {
    this.meter.append(el('div', { class: 'screen' }, this.idEl, this.kind, el('div', { class: 'bars' }, ...this.bars)), this.trace);
    this.pinEl.append(this.pinName, el('div', { class: 'track' }, this.pinFill));
    this.torch.append(icon(ICONS.torch), el('div', { class: 'track' }, this.torchBar), this.spare);
    const slots = el('div', { class: 'tools' }, ...(['detector', 'digger', 'pinpointer', 'magnet'] as Tool[]).map((k, i) => (this.tools[k] = el('div', { class: 'tool', on: { click: () => onTool(k) } }, el('kbd', {}, i + 1), icon(ICONS[k as ToolSlot])))));
    this.cart = el('button', { type: 'button', class: 'tool cart', tabindex: -1, on: { click: onCart } }, el('kbd', {}, 'C'), icon(ICONS.caddy)); this.setCart(0, false);
    slots.insertBefore(this.cart, this.tools.magnet);
    this.chat.append(this.chatInput);
    this.chat.addEventListener('submit', (e) => { e.preventDefault(); onChat(this.chatInput.value); });
    this.chatInput.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') onChat(null); });
    this.root.append(el('div', { class: 'top' }, el('div', { class: 'chip' }, this.sky, this.clock), this.left, el('div', { class: 'chip' }, icon(ICONS.coin), this.coins), this.torch), this.goals,
      el('div', { class: 'cross' }), el('div', { class: 'left' }, this.log, this.chat), el('div', { class: 'bottom' }, this.prompts, el('div', { class: 'deck' }, slots, el('div', { class: 'mainframe' }, this.xpBar, this.meter, this.pinEl)), this.speed), this.toasts, this.banner, this.net, this.test);
  }

  setClock(hour: number, w: Weather, day: boolean): void {
    const m = Math.floor((hour % 1) * 6) * 10, s = `${String(Math.floor(hour)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    if (this.clock.textContent !== s) this.clock.textContent = s;
    const k = `${w}${day}`;
    if (this.sky.dataset.k !== k) { this.sky.dataset.k = k; this.sky.innerHTML = weatherIcon(w, day); this.sky.title = t(`w_${w}`); this.sky.setAttribute('aria-label', t(`w_${w}`)); }
  }
  setProfile(p: Profile): void {
    this.coins.textContent = num(p.money);
    const lv = levelOf(p.xp), from = xpForLevel(lv), span = xpForLevel(lv + 1) - from, got = Math.floor(p.xp - from);
    this.lvNum.textContent = String(lv); this.xpFill.style.width = `${Math.min(100, (got / span) * 100)}%`; this.xpText.textContent = `${num(got)} / ${num(span)}`; this.xpBar.title = `${t('level')} ${lv}`;
    if (this.lv && lv > this.lv) { this.xpBar.classList.remove('up'); void this.xpBar.offsetWidth; this.xpBar.classList.add('up'); }
    this.lv = lv;
    this.torchBar.style.width = `${p.charge * 100}%`; this.torch.classList.toggle('on', p.torch); this.torch.classList.toggle('low', p.charge < 0.15); this.spare.textContent = `+${p.batteries}`;
  }
  /** Pezzi ancora da trovare: quanti, non dove. */
  setLeft(n: number): void { this.left.replaceChildren(icon(ICONS.left), num(n), el('small', {}, t('leftToFind'))); this.left.title = t('leftTitle'); }
  /** Mappe da seguire: una freccia che gira con lo sguardo e la distanza. */
  setGoals(list: Goal[]): void {
    while (this.goalText.length < list.length) { const arrow = icon(ICONS.arrow, 'way'), text = el('span'), box = el('div', { class: 'chip goalchip' }, arrow, text); this.goals.append(box); this.goalText.push({ arrow, text, box }); }
    this.goalText.forEach((e, i) => {
      const v = list[i];
      e.box.hidden = !v;
      if (!v) return;
      e.arrow.hidden = v.turn === null;
      if (v.turn !== null) e.arrow.style.transform = `rotate(${v.turn.toFixed(2)}rad)`;
      if (e.text.textContent !== v.text) e.text.textContent = v.text;
    });
  }
  /** Avviso con figura: missioni, mappe e scambi. */
  note(pic: string, head: string, text: string, foot = '', ms = 6500): void { this.push(el('div', { class: 'toast find medal' }, icon(pic, 'pic s'), el('div', {}, el('small', {}, head), el('b', {}, text), foot && el('small', {}, foot))), ms); }
  /** Andamento della prova con giocatori simulati. */
  setTest(v: TestView | null): void {
    this.test.hidden = !v;
    if (v) this.test.textContent = t('testBar', { p: v.players, o: v.of, l: v.level.toFixed(1), x: v.top, f: num(v.finds), c: v.clubs, r: v.ranked, w: v.wars, q: v.quests, t: v.maps, a: v.auctions, h: v.trades, m: v.minutes, s: v.ms.toFixed(1), k: Math.round(v.late) });
  }
  setTool(k: Tool): void {
    for (const [n, e] of Object.entries(this.tools)) e.classList.toggle('on', n === k);
    this.meter.hidden = k !== 'detector'; this.pinEl.hidden = k !== 'pinpointer' && k !== 'magnet'; this.pin(0, false); this.gauge(k === 'magnet' ? 'MAG' : 'PIN', false);
    this.samples = [];
  }
  /** Attesa prima della prossima scavata. */
  cool(ms: number): void { this.tools.digger.append(el('i', { class: 'cool', style: `animation-duration:${ms}ms`, on: { animationend: (e: Event) => (e.target as HTMLElement).remove() } })); }
  /** Senza un caddy nello zaino, e in città, il pulsante è spento e barrato; acceso = il caddy è fuori. */
  setCart(n: number, out: boolean, town = false): void {
    const k = `${n > 0}${out}${town}`, off = !out && (!n || town); if (this.cart.dataset.k === k) return;
    this.cart.dataset.k = k; this.cart.disabled = off; this.cart.classList.toggle('none', off); this.cart.classList.toggle('on', out);
    const label = t(out ? 'cartAway' : !n ? 'e_noCaddy' : town ? 'e_caddyTown' : 'cartCall'); this.cart.title = label; this.cart.setAttribute('aria-label', label);
  }
  /** Alla guida gli strumenti si ripongono: resta la velocità, con il tempo di noleggio. */
  ride(kmh: number | null, left = ''): void {
    this.root.classList.toggle('riding', kmh !== null);
    const s = kmh === null ? '' : `${kmh} km/h${left && ` · ${left}`}`;
    if (this.speed.textContent !== s) this.speed.textContent = s;
  }
  signal(id: number, s: number, good: number): void {
    this.samples.push({ id, s });
    if (this.samples.length > 140) this.samples.shift();
    this.idEl.textContent = id ? String(id) : '--';
    this.idEl.style.color = idColor(id);
    this.kind.textContent = !id ? '' : good < 0.5 || id <= IRON_MAX ? t('iron') : '●'.repeat(1 + Math.floor((id - IRON_MAX) / 17));
    this.bars.forEach((b, i) => b.classList.toggle('on', i / 12 < s));
  }
  drawTrace(): void {
    const c = this.trace.getContext('2d')!, W = 280, H = 70;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#b0563c26'; const y0 = H - (IRON_MAX / 99) * H; c.fillRect(0, y0, W, H - y0);
    this.samples.forEach((q, i) => { if (!q.id) return; c.fillStyle = idColor(q.id); c.globalAlpha = 0.4 + 0.6 * Math.min(1, q.s * 1.7); c.beginPath(); c.arc(W - (this.samples.length - i) * 2, H - (q.id / 99) * H, 2 + 3 * q.s, 0, 7); c.fill(); });
    c.globalAlpha = 1;
  }
  /** Che cosa misura la barra: ferro vicino, oppure sforzo della corda. */
  gauge(label: string, warn: boolean): void { if (this.pinName.textContent !== label) this.pinName.textContent = label; this.pinEl.classList.toggle('taut', warn); }
  pin(v: number, beat: boolean): void { this.pinFill.style.width = `${v * 100}%`; if (beat) { this.pulse++; this.pinEl.classList.toggle('a', this.pulse % 2 === 0); this.pinEl.classList.toggle('b', this.pulse % 2 === 1); } }
  setPrompts(list: Prompt[]): void {
    const k = list.map((p) => p.key + p.label).join('|');
    if (k === this.promptKey) return;
    this.promptKey = k;
    this.prompts.replaceChildren(...list.map((p) => el(p.run ? 'button' : 'span', { class: 'prompt', ...(p.run ? { type: 'button', tabindex: -1, on: { click: p.run } } : {}) }, el('kbd', {}, p.key), p.icon ? icon(p.icon) : null, p.label)));
  }
  add(e: LogEntry, quiet = false, arena = false): void {
    const li = e.kind === 'chat' ? el('li', { class: `c ch-${e.name.startsWith('\\') ? 'help' : e.channel ?? 'global'}` }, e.channel && e.channel !== 'local' && el('small',{},'['+t(e.channel)+(e.peer?' → '+e.peer:'')+'] '),el('b', {}, e.name), ' : ', e.text) : e.kind === 'war' ? el('li', { class: 'c ch-global war' }, el('b', {}, `⚔ ${t('war')} : `), warLine(e)) : e.kind === 'join' ? el('li', { class: 'j' }, t('joined', { n: e.name })) : el('li', { class: `f r-${e.rarity}` }, el('b', {}, e.name), ` ${t('found')} `, el('em', {}, name(findType(e.type).name)));
    if (quiet) li.classList.add('old'); else setTimeout(() => li.classList.add('old'), 12000);
    this.log.append(li);
    // chat e ritrovamenti hanno limiti separati
    for (const s of ['.c', '.f,.j']) { const all = this.log.querySelectorAll(s); if (all.length > 60) all[0].remove(); }
    this.log.scrollTop = 1e6;
    // i comuni restano nel registro; dal raro in su, sulla mappa, c'è l'annuncio in primo piano
    if (!quiet && e.kind === 'find' && isNotable(e.rarity) && (arena || !isCelebrated(e.rarity))) this.find(e.name, e.type, e.rarity,e.serial);
  }
  /** Notifica di ritrovamento, dal non comune in su. */
  find(who: string, type: string, r: Rarity,serial?:string): void { this.push(el('div', { class: `toast find b-${r}` }, icon(findArt(type,serial), 'pic s'), el('div', {}, el('b', {}, who), ` ${t('found')} `, el('em', {}, name(findType(type).name)), el('span', { class: `rarity r-${r}` }, t(`r_${r}`)), hue(type, serial))), 5000); }
  achievement(key: string): void {
    const a = ACHIEVEMENT.get(key);
    if (a) this.push(el('div', { class: 'toast find medal' }, icon(MEDAL, 'pic s'), el('div', {}, el('small', {}, t('achievement')), el('b', {}, name(a.name)), el('small', {}, t('plusCoins', { n: a.coins })))), 6500);
  }
  toast(text: string): void { this.push(el('div', { class: 'toast' }, text), 3200); }
  private push(e: HTMLElement, ms: number): void { this.toasts.append(e); while (this.toasts.children.length > 4) this.toasts.firstChild!.remove(); setTimeout(() => e.remove(), ms); }
  /** Annuncio in primo piano per i ritrovamenti da Raro in su, con il fascio di luce in piccolo. */
  celebrate(who: string, type: string, r: Rarity, soft: boolean,serial?:string,tablet?:string): void {
    this.banner.replaceChildren(el('div', { class: `ray ${soft ? 'soft' : ''}` }), icon(findArt(type,serial), 'pic xl'), el('div', {}, el('span', { class: `rarity r-${r}` }, t(`c_${r === 'unique' || r === 'exceptional' || r === 'lore' ? r : 'rare'}`)), el('p', {}, el('b', {}, who), ` ${t('found')}`), el('h2', {}, name(findType(type).name), tablet && ` ${tablet}`), tablet ? el('p', { class: 'kept' }, t('tabletKept')) : hue(type, serial)));
    this.banner.hidden = false;
    clearTimeout(this.bannerTimer); this.bannerTimer = window.setTimeout(() => { this.banner.hidden = true; }, 8000);
  }
  setNet(text: string | null): void { this.net.hidden = !text; this.net.textContent = text ?? ''; }
  openChat(on: boolean): void { this.chat.hidden = !on; this.log.classList.toggle('all', on); this.chatInput.placeholder = t('write'); if (on) { this.chatInput.value = ''; this.chatInput.focus(); this.log.scrollTop = 1e6; } else this.chatInput.blur(); }
}

/** Annuncio di una guerra: chi contro chi, oppure com'è finita. */
function warLine(e: Extract<LogEntry, { kind: 'war' }>): string {
  const [a, b] = e.clubs, r = e.end;
  if (!r) return t('warWill', { a, b });
  if (r.winner < 0) return t('warDraw', { a, b, p: r.points[0], q: r.points[1] });
  const w = r.winner ? 1 : 0;
  return t('warWon', { a: e.clubs[w], b: e.clubs[1 - w], p: r.points[w], q: r.points[1 - w] }) + (r.forfeit ? ` ${t('warForfeit')}` : '');
}
