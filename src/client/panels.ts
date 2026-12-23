// Schermate del menu e della stazione.
import {
  BATTERY_MINUTES, BATTERY_PRICE, DETECTORS, DIGGERS, FINDS, findType, PINPOINTERS, RARITIES, TOOLS, WEAR, WEAR_BY_KEY, WEAR_COLORS,
  type Outfit, type Rarity, type ToolSlot, type WearSlot,
} from '../shared/catalog';
import { levelOf, xpForLevel } from '../shared/clock';
import type { BagItem, BoardRow, ClubView, FindEntry, PlayerView, Profile } from '../shared/protocol';
import type { Weather } from '../shared/signal';
import { HALF, inWater, mineralAt, type PlaceId, type World } from '../shared/world';
import { buildPathField, GRID, GRID_N } from '../shared/world';
import { findArt, ICONS, PINS } from './art';
import type { Sound } from './audio';
import { button, el, icon } from './dom';
import { benchPanel, choice, guidePanel, slider } from './guide';
import { getLang, monthName, name, t, type Key } from './i18n';
import type { Net, Reply } from './net';
import { stopSweeps } from './sweep';

export type PanelId = 'menu' | keyof typeof PINS | 'guide' | 'tools' | 'bench' | 'wear' | 'ledger';
export interface Settings { volume: number; quality: 'low' | 'high'; softFlash: boolean; sensitivity: number }

/** Ciò che le schermate possono chiedere al gioco. */
export interface Host {
  net: Net; sound: Sound; settings: Settings;
  profile(): Profile; month(): string; world(): World; weather(): Weather; players(): PlayerView[]; me(): { x: number; z: number; yaw: number };
  at(p: PlaceId): boolean;
  act(op: string, args?: Record<string, unknown>): Promise<Reply>;
  /** veste il personaggio in scena senza comprare nulla; null = torna com’era */
  tryOn(o: Outfit | null): void;
  showSelf(on: boolean): void;
  toast(text: string): void;
  saveSettings(): void;
  setLanguage(l: 'it' | 'en'): void;
  openChat(): void;
}
const PLACE_PANEL: Record<PlaceId, PanelId> = { tools: 'tools', bench: 'bench', wear: 'wear', club: 'club', ledger: 'ledger', dungeon: 'dungeon' };
export const panelOf = (p: PlaceId): PanelId => PLACE_PANEL[p];

const money = (n: number) => el('span', { class: 'money' }, icon(ICONS.coin), n);
const rarity = (r: Rarity) => el('span', { class: `rarity r-${r}` }, t(`r_${r}`));
const when = (ms: number) => new Date(ms).toLocaleString(getLang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const bar = (label: string, k: number, text: string, old?: number) =>
  el('div', { class: 'bar' }, el('span', {}, label), el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.round(k * 100)}%` }), old !== undefined && el('div', { class: 'old', style: `left:${Math.round(old * 100)}%` })), el('span', {}, text));

export class Panels {
  readonly root = el('div', { class: 'overlay', hidden: true });
  current: PanelId | null = null;
  private body = el('div', { class: 'panel-body' });
  private trying: Outfit | null = null;
  private token = 0;
  constructor(private h: Host, private onClose: () => void) {
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) this.close(); });
  }

  open(id: PanelId): void {
    if (id === 'chat') { this.close(); this.h.openChat(); return; }
    stopSweeps();
    if (this.trying) { this.trying = null; this.h.tryOn(null); }
    this.current = id;
    this.root.hidden = false;
    const side = id === 'wardrobe' || id === 'wear' || id === 'inventory';
    this.h.showSelf(side);
    this.root.className = `overlay ${side ? 'side' : ''}`;
    this.body = el('div', { class: 'panel-body' });
    const title = id === 'menu' ? el('div', { class: 'logo' }, 'DETECTOR', el('br'), 'CONTEST') : el('h2', {}, t(id as Key));
    this.root.replaceChildren(el('div', { class: `panel p-${id}`, role: 'dialog', 'aria-label': id === 'menu' ? t('menu') : t(id as Key) },
      el('header', {}, id !== 'menu' && button(t('menu'), () => this.open('menu'), { class: 'small' }), title, button('×', () => this.close(), { class: 'x', 'aria-label': t('close') })), this.body));
    void this.render();
  }
  close(): void {
    if (!this.current) return;
    stopSweeps();
    if (this.trying) { this.trying = null; this.h.tryOn(null); }
    this.current = null; this.root.hidden = true; this.root.replaceChildren();
    this.h.showSelf(false);
    this.onClose();
  }
  /** Ricarica la schermata aperta quando cambiano i dati (denaro, Club…). */
  refresh(): void {
    if (!this.current || ['guide', 'bench', 'settings', 'menu', 'map'].includes(this.current)) return;
    // una prova in corso al camerino non va azzerata
    if (this.trying && (this.current === 'wear' || this.current === 'wardrobe')) return;
    void this.render();
  }

  private async render(): Promise<void> {
    const id = this.current!, mine = ++this.token;
    const nodes = await this.content(id);
    if (mine !== this.token || this.current !== id) return;
    const y = this.body.scrollTop, focus = (document.activeElement as HTMLInputElement | null)?.name, typed = focus ? (document.activeElement as HTMLInputElement).value : '';
    this.body.replaceChildren(...nodes);
    this.body.scrollTop = y;
    // non perdere ciò che si sta scrivendo
    if (focus) { const i = this.body.querySelector<HTMLInputElement>(`[name="${focus}"]`); if (i) { i.value = typed; i.focus(); } }
  }
  private async content(id: PanelId): Promise<Node[]> {
    switch (id) {
      case 'menu': return this.menu();
      case 'inventory': return this.inventory();
      case 'wardrobe': return this.clothes(false);
      case 'wear': return this.clothes(true);
      case 'tools': return this.shop();
      case 'bench': return [benchPanel(this.h.sound, DETECTORS.find((d) => d.key === this.h.profile().equipped.detector)!, this.h.weather())];
      case 'guide': return [guidePanel(this.h.sound)];
      case 'ledger': return this.ledger();
      case 'finds': return this.finds();
      case 'club': return this.clubs();
      case 'boards': return this.boards();
      case 'dungeon': return this.dungeon();
      case 'map': return this.map();
      case 'settings': return this.settings();
      case 'chat': return [];
    }
  }
  private async act(op: string, args: Record<string, unknown> = {}): Promise<Reply> { const r = await this.h.act(op, args); void this.render(); return r; }

  // ------------------------------------------------------------ menu

  private menu(): Node[] {
    return [
      el('div', { class: 'pins' }, ...(Object.keys(PINS) as (keyof typeof PINS)[]).map((k) => el('button', { type: 'button', class: 'pinb', on: { click: () => { this.h.sound.click(); this.open(k); } } }, icon(PINS[k]), el('span', {}, t(k))))),
      el('div', { class: 'row' }, button(t('resume'), () => this.close(), { class: 'primary' }), button(t('guide'), () => this.open('guide'))),
    ];
  }

  private async inventory(): Promise<Node[]> {
    const p = this.h.profile(), lv = levelOf(p.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1);
    const bag = ((await this.h.net.request('bag')).data ?? []) as BagItem[];
    const groups = new Map<string, number>();
    for (const i of bag) groups.set(i.type, (groups.get(i.type) ?? 0) + 1);
    const slots: [ToolSlot, string][] = [['detector', ICONS.detector], ['digger', ICONS.digger], ['pinpointer', ICONS.pinpointer]];
    return [
      el('section', { class: 'who' }, el('div', {}, el('h3', {}, p.name), el('p', {}, p.club ? p.club.name : t('noClub'))),
        el('dl', {}, el('dt', {}, t('money')), el('dd', {}, money(p.money)), el('dt', {}, t('points')), el('dd', {}, p.points), el('dt', {}, t('rank')), el('dd', { class: 'dim' }, t('rankSoon'))),
        bar(`${t('level')} ${lv}`, (p.xp - a) / (b - a), `${p.xp} / ${b} XP`)),
      el('h3', {}, t('equipment')),
      el('div', { class: 'slots' }, ...slots.map(([slot, ic]) => {
        const own = TOOLS[slot].filter((x) => p.tools.includes(x.key));
        return el('div', { class: 'slot' }, icon(ic), el('b', {}, t(slot)), ...own.map((x) => el('button', { type: 'button', class: 'swap', 'aria-pressed': p.equipped[slot] === x.key ? 'true' : 'false', on: { click: () => this.act('equip', { key: x.key }) } }, el('i', { style: `background:${x.color}` }), name(x.name), p.equipped[slot] === x.key && icon(ICONS.check))));
      }), el('div', { class: 'slot' }, icon(ICONS.torch), el('b', {}, t('torch')), bar(t('battery'), p.charge, `${Math.round(p.charge * 100)}%`), el('span', {}, `${t('batteries')}: ${p.batteries}`), p.batteries > 0 && button(t('change'), () => void this.act('battery'), { class: 'small' }))),
      el('h3', {}, `${t('bag')} (${bag.length})`),
      groups.size ? el('div', { class: 'cards' }, ...[...groups].sort((x, y) => RARITIES.indexOf(findType(y[0]).rarity) - RARITIES.indexOf(findType(x[0]).rarity)).map(([k, n]) => this.card(k, el('div', { class: 'line' }, n > 1 && el('b', {}, `×${n}`), money(findType(k).value))))) : el('p', { class: 'empty' }, t('emptyBag')),
    ];
  }

  private card(key: string, ...extra: (Node | false)[]): HTMLElement {
    const f = findType(key);
    return el('article', { class: `card b-${f.rarity}` }, icon(findArt(key), 'pic'), el('div', {}, el('b', {}, name(f.name)), rarity(f.rarity), el('p', {}, name(f.story)), ...extra));
  }

  private filter = { mine: true, player: '', rarity: '' };
  private async finds(): Promise<Node[]> {
    const f = this.filter, list = ((await this.h.net.request(f.mine ? 'myFinds' : 'allFinds')).data ?? []) as FindEntry[];
    const people = [...new Set(list.map((x) => x.player))].sort();
    const shown = f.mine ? list : list.filter((x) => (!f.player || x.player === f.player) && (!f.rarity || findType(x.type).rarity === f.rarity));
    const select = (label: string, value: string, items: [string, string][], on: (v: string) => void) => {
      const s: HTMLSelectElement = el('select', { 'aria-label': label, on: { change: () => { on(s.value); void this.render(); } } }, el('option', { value: '' }, label), ...items.map(([v, x]) => el('option', { value: v, selected: v === value }, x)));
      return s;
    };
    return [
      el('div', { class: 'tabs' }, ...([[true, 'myFinds'], [false, 'othersFinds']] as [boolean, Key][]).map(([v, k]) => button(t(k), () => { f.mine = v; void this.render(); }, { 'aria-pressed': f.mine === v ? 'true' : 'false' }))),
      !f.mine && el('div', { class: 'row' }, select(t('allPlayers'), f.player, people.map((x) => [x, x]), (v) => { f.player = v; }), select(t('allRarities'), f.rarity, RARITIES.slice(1).map((r) => [r, t(`r_${r}`)]), (v) => { f.rarity = v; })),
      shown.length ? el('ul', { class: 'list' }, ...shown.map((x) => el('li', {}, icon(findArt(x.type), 'pic s'), el('div', {}, el('b', {}, name(findType(x.type).name)), rarity(findType(x.type).rarity)), el('span', { class: 'dim' }, f.mine ? t(x.sold ? 'sold' : 'inBag') : x.player), el('time', {}, when(x.at))))) : el('p', { class: 'empty' }, t('noFinds')),
    ].filter(Boolean) as Node[];
  }

  // ------------------------------------------------------------ emporio

  private async shop(): Promise<Node[]> {
    const p = this.h.profile(), bag = ((await this.h.net.request('bag')).data ?? []) as BagItem[];
    const total = bag.reduce((a, i) => a + findType(i.type).value, 0);
    const mine = DETECTORS.find((d) => d.key === p.equipped.detector)!, dig = DIGGERS.find((d) => d.key === p.equipped.digger)!, pin = PINPOINTERS.find((d) => d.key === p.equipped.pinpointer)!;
    const item = (x: { key: string; name: any; price: number; color: string }, ic: string, ...bars: Node[]) =>
      el('article', { class: 'card tool' }, icon(ic, 'pic tint'), el('div', {}, el('b', {}, el('i', { class: 'dot', style: `background:${x.color}` }), name(x.name)), ...bars,
        p.tools.includes(x.key) ? (Object.values(p.equipped).includes(x.key) ? el('span', { class: 'done' }, icon(ICONS.check), t('equipped')) : button(t('equip'), () => void this.act('equip', { key: x.key })))
          : this.buy(x.price, () => this.act('buyTool', { key: x.key }))));
    const groups = new Map<string, BagItem[]>();
    for (const i of bag) groups.set(i.type, [...(groups.get(i.type) ?? []), i]);
    const sell = async (ids: string[]) => { const r = await this.act('sell', { items: ids }); if (r.ok) { this.h.sound.coins(); this.h.toast(t('soldFor', { n: r.data.total })); } };
    return [
      el('p', { class: 'purse' }, t('money'), ': ', money(p.money)),
      el('h3', {}, t('sell')),
      bag.length ? el('div', {}, el('ul', { class: 'list' }, ...[...groups].map(([k, l]) => el('li', {}, icon(findArt(k), 'pic s'), el('div', {}, el('b', {}, name(findType(k).name)), rarity(findType(k).rarity)), el('span', {}, `×${l.length}`), money(findType(k).value), button(t('sell'), () => void sell([l[0].id]), { class: 'small' })))), button(el('span', {}, t('sellAll'), ' · ', total), () => void sell(bag.map((i) => i.id)), { class: 'primary' })) : el('p', { class: 'empty' }, t('emptyBag')),
      el('h3', {}, t('detector')),
      el('div', { class: 'cards' }, ...DETECTORS.map((d) => item(d, ICONS.detector, bar(t('depth'), d.depth / 0.5, `${Math.round(d.depth * 100)} cm`, mine.depth / 0.5), bar(t('stability'), d.stability, `${Math.round(d.stability * 100)}%`, mine.stability), bar(t('response'), 1 - d.response / 260, `${d.response} ms`, 1 - mine.response / 260)))),
      el('h3', {}, t('digger')),
      el('div', { class: 'cards' }, ...DIGGERS.map((d) => item(d, ICONS.digger, bar(t('width'), d.radius / 0.25, `${Math.round(d.radius * 200)} cm`, dig.radius / 0.25), bar(t('bite'), d.bite / 0.16, `${Math.round(d.bite * 100)} cm`, dig.bite / 0.16)))),
      el('h3', {}, t('pinpointer')),
      el('div', { class: 'cards' }, ...PINPOINTERS.map((d) => item(d, ICONS.pinpointer, bar(t('range'), d.range / 0.35, `${Math.round(d.range * 100)} cm`, pin.range / 0.35), bar(t('focus'), d.focus / 2.2, '', pin.focus / 2.2)))),
      el('h3', {}, t('torch')),
      el('div', { class: 'cards' }, el('article', { class: 'card tool' }, icon(ICONS.torch, 'pic tint'), el('div', {}, el('b', {}, t('battery')), el('p', {}, t('minutes', { n: BATTERY_MINUTES })), el('p', {}, `${t('batteries')}: ${p.batteries}`), this.buy(BATTERY_PRICE, () => this.act('buyBattery'))))),
    ];
  }
  private buy(price: number, fn: () => Promise<Reply>): HTMLElement {
    const short = this.h.profile().money < price;
    return el('div', { class: 'line' }, money(price), button(short ? el('span', {}, icon(ICONS.lock), t('e_money')) : t('buy'), () => void fn().then((r) => { if (r.ok) this.h.sound.coins(); }), { class: 'primary', disabled: short }));
  }

  /** Guardaroba e camerino: la prova si vede sul personaggio, il pagamento è una conferma sola. */
  private async clothes(shop: boolean): Promise<Node[]> {
    const p = this.h.profile(), now = structuredClone(this.trying ?? p.outfit);
    const fresh = [...new Set(Object.values(now).map((w) => w!.key))].filter((k) => !p.wear.includes(k)), total = fresh.reduce((a, k) => a + WEAR_BY_KEY.get(k)!.price, 0);
    const changed = JSON.stringify(now) !== JSON.stringify(p.outfit);
    const wear = (slot: WearSlot, v: { key: string; color: number } | undefined) => { if (v) now[slot] = v; else delete now[slot]; this.trying = now; this.h.tryOn(now); void this.render(); };
    const slots: WearSlot[] = ['hat', 'top', 'patch', 'legs', 'boots'];
    const done = async () => { const r = await this.h.act(fresh.length ? 'buyWear' : 'dress', fresh.length ? { keys: fresh, outfit: now } : { outfit: now }); if (r.ok) { if (fresh.length) this.h.sound.coins(); this.trying = null; this.h.tryOn(null); } void this.render(); };
    return [
      el('p', { class: 'purse' }, t('money'), ': ', money(p.money)),
      ...slots.map((s) => {
        const w = now[s], items = WEAR.filter((i) => i.slot === s && (shop || p.wear.includes(i.key)));
        if (!items.length) return el('div');
        return el('section', { class: 'wear' }, el('h3', {}, t(s)), el('div', { class: 'choice' },
          (s === 'hat' || s === 'patch') && button(t('none'), () => wear(s, undefined), { 'aria-pressed': w ? 'false' : 'true' }),
          ...items.map((i) => el('button', { type: 'button', 'aria-pressed': w?.key === i.key ? 'true' : 'false', class: `tier${i.tier}`, on: { click: () => wear(s, { key: i.key, color: w?.color ?? 0 }) } }, name(i.name), p.wear.includes(i.key) ? shop && icon(ICONS.check) : money(i.price)))),
          w && el('div', { class: 'colors', role: 'group', 'aria-label': t('color') }, ...WEAR_COLORS.map((c, i) => el('button', { type: 'button', style: `background:${c}`, 'aria-label': `${t('color')} ${i + 1}`, 'aria-pressed': w.color === i ? 'true' : 'false', on: { click: () => wear(s, { key: w.key, color: i }) } }))));
      }),
      !shop && el('p', { class: 'dim' }, t('onlyShop')),
      changed && el('footer', { class: 'pay' }, total > 0 && el('div', {}, t('total'), ' ', money(total), ' · ', t('left'), ' ', money(Math.max(0, p.money - total))),
        el('div', { class: 'row' }, button(total > p.money ? t('e_money') : t(total ? 'confirm' : 'wearIt'), () => void done(), { class: 'primary', disabled: total > p.money }), button(t('cancel'), () => { this.trying = null; this.h.tryOn(null); void this.render(); }))),
    ].filter(Boolean) as Node[];
  }

  private async ledger(): Promise<Node[]> {
    const d = (await this.h.net.request('ledger')).data as { month: string; types: { type: string; total: number }[] };
    const total = d.types.reduce((a, x) => a + x.total, 0), order = [...FINDS].reverse().sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
    return [el('p', { class: 'lead' }, t('ledgerIntro', { n: total, m: monthName(d.month) })),
      el('div', { class: 'cards' }, ...order.map((f) => { const n = d.types.find((x) => x.type === f.key)?.total ?? 0; return this.card(f.key, el('b', { class: 'line' }, n === 1 ? t('onlyOne') : t('copies', { n }))); }))];
  }

  // ------------------------------------------------------------ comunità

  private async clubs(): Promise<Node[]> {
    const list = ((await this.h.net.request('clubs')).data ?? []) as ClubView[], here = this.h.at('club'), p = this.h.profile();
    const waiting = list.some((c) => c.pending);
    const input = el('input', { name: 'club', maxlength: 24, 'aria-label': t('clubNameLabel'), placeholder: t('clubNameLabel') });
    let open = true;
    return [
      el('p', { class: 'lead' }, t('clubIntro')), !here && !p.club && el('p', { class: 'dim' }, t('atClub')),
      ...list.map((c) => el('article', { class: `card club ${c.mine ? 'mine' : ''}` }, el('div', {}, el('b', {}, c.name), el('span', { class: 'dim' }, `${t(c.open ? 'openClub' : 'closedClub')} · ${t('leader')}: ${c.leader}`), el('p', {}, `${t('members')} (${c.members.length}): ${c.members.join(', ')}`),
        ...(c.requests?.length ? [el('h4', {}, t('requests')), ...c.requests.map((r) => el('div', { class: 'line' }, r.name, button(t('accept'), () => void this.act('clubAnswer', { player: r.id, accept: true }), { class: 'small primary' }), button(t('decline'), () => void this.act('clubAnswer', { player: r.id, accept: false }), { class: 'small' })))] : []),
        c.mine ? button(t('leaveClub'), () => void this.act('clubLeave'), { class: 'small' })
          : c.pending ? el('div', { class: 'line' }, t('pending'), button(t('withdraw'), () => void this.act('clubWithdraw'), { class: 'small' }))
            : !p.club && !waiting && here && button(t(c.open ? 'join' : 'apply'), () => void this.act('clubJoin', { club: c.id }), { class: 'primary' })))),
      !list.length && el('p', { class: 'empty' }, t('noClubs')),
      !p.club && here && el('form', { class: 'form', on: { submit: (e: Event) => { e.preventDefault(); void this.act('clubCreate', { name: input.value, open }); } } }, el('h3', {}, t('createClub')), input,
        choice('', [[true, t('openClub')], [false, t('closedClub')]], true, (v) => { open = v; }), el('button', { class: 'primary' }, t('createClub'))),
    ].filter(Boolean) as Node[];
  }

  private monthly = false;
  private async boards(): Promise<Node[]> {
    const d = (await this.h.net.request('boards')).data as { month: string; total: BoardRow[]; monthly: BoardRow[] }, rows = this.monthly ? d.monthly : d.total;
    return [el('div', { class: 'tabs' }, ...([[false, 'overall'], [true, 'thisMonth']] as [boolean, Key][]).map(([v, k]) => button(v ? `${t(k)} · ${monthName(d.month)}` : t(k), () => { this.monthly = v; void this.render(); }, { 'aria-pressed': this.monthly === v ? 'true' : 'false' }))),
      el('ol', { class: 'board' }, ...rows.map((r) => el('li', { class: r.me ? 'me' : '' }, el('b', {}, r.rank), el('span', {}, r.name), el('span', {}, r.points))))];
  }

  private dungeon(): Node[] {
    return [el('p', { class: 'lead' }, t('dungeonSoon')), el('div', { class: 'cards' }, ...(['war', 'r1', 'r5'] as Key[]).map((k) => el('button', { type: 'button', class: 'card', disabled: true }, icon(ICONS.lock, 'pic tint'), el('div', {}, el('b', {}, t(k)), el('p', {}, t('soon'))))))];
  }

  // ------------------------------------------------------------ mappa e impostazioni

  private map(): Node[] {
    const w = this.h.world(), S = 720, c = el('canvas', { width: S, height: S, class: 'map', role: 'img', 'aria-label': t('map') }), g = c.getContext('2d')!;
    const path = buildPathField(w), img = g.createImageData(S, S), P = (v: number) => ((v + HALF) / (2 * HALF)) * S;
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const x = (i / S) * 2 * HALF - HALF, z = HALF - (j / S) * 2 * HALF, gx = Math.round(x) + GRID, gz = Math.round(z) + GRID, h = w.heights[gz * GRID_N + gx];
        const m = mineralAt(w, x, z), step = h - Math.floor(h / 1.5) * 1.5 < 0.09;
        let c3 = m > 0.46 ? [222, 176, 138] : [214, 214, 158];
        if (step) c3 = c3.map((v) => v * 0.9);
        if (path[gz * GRID_N + gx] < 1.2) c3 = [246, 233, 200];
        if (inWater(w, x, z)) c3 = [110, 170, 184];
        img.data.set([...c3, 255], (j * S + i) * 4);
      }
    g.putImageData(img, 0, 0);
    g.fillStyle = '#5f8a4acc';
    for (const o of w.trees) if (Math.max(Math.abs(o.x), Math.abs(o.z)) < HALF) { g.beginPath(); g.arc(P(o.x), S - P(o.z), 3.6 * o.s, 0, 7); g.fill(); }
    g.fillStyle = '#b5533a'; g.fillRect(P(-9), S - P(18), P(9) - P(-9), P(18) - P(8)); g.fillStyle = '#5b5662'; g.fillRect(P(-21), S - P(-3), P(-14) - P(-21), P(-3) - P(-9));
    for (const p of this.h.players()) { g.fillStyle = '#2f7f86'; g.beginPath(); g.arc(P(p.x), S - P(p.z), 5, 0, 7); g.fill(); g.font = '600 13px system-ui'; g.fillStyle = '#173f47'; g.fillText(p.name, P(p.x) + 8, S - P(p.z) + 4); }
    const me = this.h.me();
    g.save(); g.translate(P(me.x), S - P(me.z)); g.rotate(me.yaw); g.fillStyle = '#e0642c'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
    return [c, el('p', { class: 'dim' }, t('mapNote'))];
  }

  private settings(): Node[] {
    const s = this.h.settings, save = () => this.h.saveSettings();
    return [
      slider(t('volume'), 0, 1, 0.05, s.volume, (v) => `${Math.round(v * 100)}%`, (v) => { s.volume = v; save(); }),
      slider(t('sensitivity'), 0.3, 2, 0.1, s.sensitivity, (v) => v.toFixed(1), (v) => { s.sensitivity = v; save(); }),
      choice<'it' | 'en'>(t('language'), [['it', 'Italiano'], ['en', 'English']], getLang(), (l) => { this.h.setLanguage(l); this.open('settings'); }),
      choice<'low' | 'high'>(t('quality'), [['low', t('low')], ['high', t('high')]], s.quality, (v) => { s.quality = v; save(); }),
      choice(t('softFlash'), [[false, t('off')], [true, t('on')]], s.softFlash, (v) => { s.softFlash = v; save(); }),
      el('h3', {}, t('controls')), el('dl', { class: 'keys' }, ...t('keys').split(';').flatMap((k) => { const [a, b] = k.split('|'); return [el('dt', {}, el('kbd', {}, a)), el('dd', {}, b)]; })),
    ];
  }
}
