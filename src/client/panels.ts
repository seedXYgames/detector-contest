// Schermate del menu e della stazione.
import type { Quality } from './quality';
import {
  BAG_CAPACITY, boosted, toolRarity, upgradePrice, UPGRADE_CHANCES, BATTERY_MINUTES, BATTERY_PRICE, MARKER_PRICE, DETECTORS, DIGGERS, FINDS, findType, PINPOINTERS, RARITIES, TOOLS, WEAR, WEAR_BY_KEY, WEAR_COLORS,
  type Outfit, type Rarity, type ToolSlot, type WearSlot,
} from '../shared/catalog';
import { levelOf, xpForLevel } from '../shared/clock';
import { ACHIEVEMENT } from '../shared/achievements';
import type { AchievementView, BagItem, BoardRow, ClubView, DungeonView, FindEntry, ItemPlace, MatchView, PlayerView, Profile, TreasureView, WarRow, WarView, LedgerPage, MarkerView } from '../shared/protocol';
import { PLACEMENT, WAR_MAX, type Rank, type Ranked } from '../shared/rank';
import type { Weather } from '../shared/signal';
import type { PlaceId, World } from '../shared/world';
import type { AccountLink } from './account';
import { toolLevel, type Emote } from '../shared/career';
import {detectorIcon} from './art';
import { finish, grades, tones } from '../shared/finish';
import { career, tutorial } from './community';
import { Activities, type Frame } from './activities';
import { findArt, ICONS, MEDAL, PINS } from './art';
import type { Sound } from './audio';
import { bar, money, pic, rarity, ticking, when } from './bits';
import { button, el, icon, sureButton } from './dom';
import { leftLegend, type God } from './god';
import { choice, guidePanel, slider } from './guide';
import { getLang, monthName, name, num, t, type Key } from './i18n';
import { drawMap, drawSpot, mapLegend,questPin,questMark } from './mapView';
import type { Net, Reply } from './net';
import { rankChip } from './rank';
import { stopSweeps } from './sweep';

export type PanelId = 'warehouse' | 'menu' | keyof typeof PINS | 'guide' | 'tools' | 'smith' | 'wear' | 'ledger';
export interface Settings { volume: number; quality: Quality; softFlash: boolean; sensitivity: number }

/** Ciò che le schermate possono chiedere al gioco. */
export interface Host {
  net: Net; sound: Sound; settings: Settings; account: AccountLink; god: God;
  /** caddy liberi */
  caddies(): { x: number; z: number }[];
  /** pezzi ancora da trovare, per rarità */
  left(): number[];
  /** marker piantati, propri e altrui */
  markers(): { list: MarkerView[]; me: number };
  /** ora del server */
  now(): number;
  match(): MatchView | null;
  /** mappe del tesoro da seguire */
  maps(): TreasureView[];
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
  party():number[];
  whisper(id:number,name:string):void;
  gesture(action:Emote):void;
}
const PLACE_PANEL: Record<PlaceId, PanelId> = { warehouse: 'warehouse', museum: 'museum', tools: 'tools', smith: 'smith', wear: 'wear', club: 'club', ledger: 'ledger', dungeon: 'dungeon' };
/** Dove si trova adesso un proprio ritrovamento. */
const WHERE: Record<ItemPlace, Key> = { warehouse: 'warehouse', bag: 'inBag', museum: 'inMuseum', sale: 'onSale', sold: 'sold', traded: 'traded' };
export const panelOf = (p: PlaceId): PanelId => PLACE_PANEL[p];

export class Panels {
  readonly root = el('div', { class: 'overlay', hidden: true });
  current: PanelId | null = null;
  private body = el('div', { class: 'panel-body' });
  private trying: Outfit | null = null;
  private token = 0;
  private readonly activities: Activities;
  private readonly frame: Frame;
  /** pulsante del mouse premuto: ridisegnare adesso farebbe perdere il clic */
  private down = false;
  private marketTimer = 0;
  private upgradeResult?: { key: string; success: boolean; level: number };
  constructor(private h: Host, private onClose: () => void) {
    // al camerino si trascina fuori dal riquadro per girare il personaggio: lì non chiude
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root && !this.root.classList.contains('side')) this.close(); });
    this.root.addEventListener('pointerdown', () => { this.down = true; });
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { this.down = false; });
    this.activities = new Activities(this.frame = { h, act: (op, args) => this.act(op, args), redraw: () => void this.render(), tabs: (items, now, pick) => this.tabs(items, now, pick), openMap: () => { this.zoom = false; this.open('map'); } });
  }
  /** Aste e proposte cambiano spesso: al massimo un ridisegno ogni due secondi, e mai mentre si scrive. */
  marketChanged(): void {
    if (this.current !== 'market' || this.marketTimer) return;
    this.marketTimer = window.setTimeout(() => { this.marketTimer = 0; if (this.current === 'market' && this.activities.live) void this.render(); }, 2000);
  }

  open(id: PanelId): void {
    if (id === 'chat') { this.close(); this.h.openChat(); return; }
    stopSweeps();
    if (this.trying) { this.trying = null; this.h.tryOn(null); }
    this.upgradeResult = undefined;
    this.current = id;
    this.root.hidden = false;
    const side = id === 'wear' || id === 'inventory';
    this.h.showSelf(side);
    this.sure = false;
    this.root.className = `overlay ${side ? 'side' : ''}`;
    this.body = el('div', { class: 'panel-body' });
    const title = el('h2', {}, t(id as Key));
    this.root.replaceChildren(el('div', { class: `panel p-${id}`, role: 'dialog', 'aria-label': t(id as Key) },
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
  refresh(only?: PanelId): void {
    if (only ? this.current !== only : !this.current || ['guide', 'settings', 'menu', 'map'].includes(this.current)) return;
    // una prova in corso al camerino non va azzerata
    if (this.trying && this.current === 'wear') return;
    void this.render();
  }

  private async render(): Promise<void> {
    const id = this.current!, mine = ++this.token;
    const nodes = await this.content(id);
    if (this.down) await new Promise<void>((ok) => addEventListener('pointerup', () => setTimeout(ok), { once: true }));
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
      case 'wear': return this.clothes();
      case 'tools': return this.shop();
      case 'smith': {
        const p = this.h.profile();
        if (!p.serials) return [el('p', { class: 'lead' }, t('restartServer'))];
        const result = this.upgradeResult;
        return [el('p', { class: 'lead' }, t('forgeHint')), money(p.money), ...[...DETECTORS, ...DIGGERS, ...PINPOINTERS].filter(x => p.tools.includes(x.key) && !p.storedTools?.includes(x.key)).map(x => {
          const level = p.upgrades[x.key] ?? 0, cost = upgradePrice(level);
          const stats = (n: number) => {
            const m = boosted(x, n), cm = (d: number) => (d * 100).toFixed(1) + ' cm';
            return 'depth' in m ? cm(m.depth) + ' · ' + (m.stability * 100).toFixed(1) + '% · ' + m.response + ' ms'
              : 'bite' in m ? cm(2 * m.radius) + ' × ' + cm(m.bite) : cm(m.range) + ' · ×' + m.focus.toFixed(2);
          };
          const labels = 'depth' in x ? [t('depth'),t('stability'),t('response')] : 'bite' in x ? [t('width'),t('bite')] : [t('range'),t('focus')];
          const chance = UPGRADE_CHANCES[level];
          const buy = button(el('span', { class: 'line' }, '+' + (level + 1), money(cost)), async () => {
            buy.disabled = true;
            const r = await this.h.act('upgrade', { key: x.key, level });
            if (this.current !== 'smith') return;
            this.upgradeResult = r.ok ? r.data : undefined;
            void this.render();
          }, { class: 'primary' });
          buy.disabled = p.money < cost;
          return el('section', {}, el('h3', {}, name(x.name) + ' +' + level, ' ', el('small', { class: 'dim' }, p.serials[x.key])), el('small', {}, labels.join(' · ')), el('p', {}, stats(level), level < 9 && ' → ' + stats(level + 1)), level < 9 && el('div', { class: 'row' }, buy, el('b', {}, t('upgradeChance', { n: chance }))),
            chance < 100 && el('p', {}, t('upgradeRisk', { n: level - 1 })),
            result?.key === x.key && el('p', { role: 'status', class: result.success ? 'done' : 'err' },
              t(result.success ? 'upgradeOk' : 'upgradeFail', { p: name(x.name), n: result.level })));
        })];
      }
      case 'guide': return [guidePanel(this.h.sound)];
      case 'ledger': return this.ledger();
      case 'finds': return this.finds();
      case 'warehouse': return this.warehouse();
      case 'museum': return this.activities.museum();
      case 'quests': return this.activities.quests();
      case 'market': return this.activities.market();
      case 'club': return this.clubs();
      case 'boards': return this.boards();
      case 'dungeon': return this.dungeon();
      case 'map': return this.map();
      case 'settings': return this.settings();
      case 'social': return this.activities.community.social();
      case 'chat': return [];
    }
  }
  private async act(op: string, args: Record<string, unknown> = {}): Promise<Reply> { const r = await this.h.act(op, args); void this.render(); return r; }

  // ------------------------------------------------------------ menu

  private menu(): Node[] {
    return [
      el('div', { class: 'pins' }, ...(Object.keys(PINS) as (keyof typeof PINS)[]).filter(k => k !== 'map' && k !== 'quests' && k !== 'settings' && k !== 'museum').map((k) => el('button', { type: 'button', class: 'pinb', on: { click: () => { this.h.sound.click(); this.open(k); } } }, icon(PINS[k]), el('span', {}, t(k))))),
      el('div', { class: 'row menuActions' }, button(t('map'), () => this.open('map')), button(t('guide'), () => this.open('guide')), button(t('settings'), () => this.open('settings')), button(t('resume'), () => this.close(), { class: 'primary' }), this.h.match() && this.quit()),
    ];
  }

  private sure = false;
  /** Abbandonare una gara conta come sconfitta: si conferma con un secondo tocco. */
  private quit(): HTMLElement {
    const over = this.h.match()?.state === 'over';
    return button(t(over ? 'backToTown' : this.sure ? 'quitSure' : 'quitMatch'), () => { if (over || this.sure) { this.close(); void this.h.act('matchQuit'); } else { this.sure = true; void this.render(); } }, { class: this.sure ? 'primary' : '' });
  }

  private bagTitle(p: Profile): HTMLElement {
    const used = p.bagUsed ?? 0;
    return el('div', {}, el('h3', { class: used >= BAG_CAPACITY ? 'err' : '' }, `${t('bag')} · ${used}/${BAG_CAPACITY}`),
      p.reserved > 0 && el('small', { class: 'dim' }, t('reservedSlots', { n: p.reserved })));
  }

  /** scheda aperta nello zaino e nel Magazzino */
  private kind: 'gear' | 'finds' | 'quest' = 'gear';
  /** reperto dello zaino di cui si legge la scheda */
  private picked = '';
  private kinds(gear: number, finds: number): HTMLElement {
    return this.tabs([['gear', `${t('equipment')} · ${gear}`], ['finds', `${t('finds')} · ${finds}`], ['quest', `${t('questItems')} · ${this.myMaps().length}`]], this.kind, (v) => { this.kind = v; });
  }
  private myMaps() { return this.h.maps().filter((m) => m.mine); }

  private tile(pic: string, rare: Rarity, label: string, serial: string, action: string, go: () => unknown, o: { disabled?: boolean; on?: boolean } = {}): HTMLElement {
    const b = button(el('span', {}, icon(pic, 'pic s'), el('b', {}, label), el('small', {}, serial), action && el('strong', {}, action)),
      () => { b.disabled = true; void Promise.resolve(go()).then(() => { b.disabled = !!o.disabled; }); }, { class: `stockTile b-${rare}`, title: `${label} · ${t(`r_${rare}`)}`, disabled: o.disabled, 'aria-pressed': o.on === undefined ? undefined : o.on ? 'true' : 'false' });
    return b;
  }
  /** Caselle come in un inventario classico: quelle vuote si vedono. */
  private grid(tiles: HTMLElement[], least: number): HTMLElement {
    const n = Math.max(least, tiles.length);
    return el('div', { class: 'stockGrid' }, ...tiles, ...Array.from({ length: n - tiles.length }, () => el('i', { class: 'cell' })));
  }
  /** Strumenti di riserva, nello zaino oppure in Magazzino. */
  private spare(p: Profile, stored: boolean): { slot: ToolSlot; key: string; label: string }[] {
    return (Object.keys(TOOLS) as ToolSlot[]).flatMap((slot) => TOOLS[slot].filter((x) => p.tools.includes(x.key) && p.equipped[slot] !== x.key && !!p.storedTools?.includes(x.key) === stored)
      .map((x) => ({ slot, key: x.key, label: `${name(x.name)} +${p.upgrades[x.key] ?? 0}` })));
  }
  private mapTiles(): HTMLElement[] {
    return this.myMaps().map((m) => this.tile(PINS.map, 'rare', t('yourMap', { n: m.step + 1 }), m.serial, t('seeMap'), () => this.open('map')));
  }
  private byRarity(l: BagItem[]): BagItem[] {
    const k = (i: BagItem) => RARITIES.indexOf(findType(i.type).rarity);
    return [...l].sort((x, y) => k(y) - k(x) || x.type.localeCompare(y.type));
  }

  private async warehouse(): Promise<Node[]> {
    const [bag, stock] = await Promise.all([this.h.net.request('bag'), this.h.net.request('warehouse')]);
    if (!stock.ok || !bag.ok) return [el('p', { class: 'err' }, t('e_notHere'))];
    const p = this.h.profile(), full = p.bagUsed >= BAG_CAPACITY;
    const side = (stored: boolean): HTMLElement => {
      const label = t(stored ? (full ? 'bagFull' : 'retrieve') : 'deposit'), disabled = stored && full, to = stored ? 'bag' : 'warehouse';
      if (this.kind === 'quest') return stored ? el('p', { class: 'empty' }, t('questStay')) : this.grid(this.mapTiles(), 12);
      return this.grid(this.kind === 'gear' ? this.spare(p, stored).map((x) => this.tile(x.slot==='detector'?detectorIcon(x.key):ICONS[x.slot], toolRarity(x.key), x.label, p.serials?.[x.key], label, () => this.act('transfer', { tool: x.key, to }), { disabled }))
        : this.byRarity(stored ? stock.data : bag.data).map((i) => this.tile(findArt(i.type,i.serial), findType(i.type).rarity, name(findType(i.type).name), i.serial, label, () => this.act('transfer', { item: i.id, to }), { disabled })), 12);
    };
    return [this.kinds(this.spare(p, false).length + this.spare(p, true).length, bag.data.length + stock.data.length),
      el('div', { class: 'storage' }, el('section', {}, this.bagTitle(p), side(false)),
        el('section', {}, el('h3', {}, `${t('warehouse')} · ${stock.data.length + p.storedTools.length}`), side(true)))];
  }

  private async inventory(): Promise<Node[]> {
    const p = this.h.profile(), lv = levelOf(p.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1);
    const bag = this.byRarity(((await this.h.net.request('bag')).data ?? []) as BagItem[]), spare = this.spare(p, false), sel = bag.find((i) => i.id === this.picked);
    const worn = (slot: ToolSlot) => {
      const x = TOOLS[slot].find((o) => o.key === p.equipped[slot])!;
      return el('div', { class: `slot b-${toolRarity(x.key)}` }, icon(slot==='detector'?detectorIcon(x.key):ICONS[slot]), el('b', {}, t(slot)),
        el('span', {}, el('i', { class: 'dot', style: `background:${x.color}` }), `${name(x.name)} +${p.upgrades[x.key] ?? 0}`), el('small', { class: 'dim' }, p.serials?.[x.key]));
    };
    const shown = this.kind === 'gear' ? [this.grid(spare.map((x) => this.tile(x.slot==='detector'?detectorIcon(x.key):ICONS[x.slot], toolRarity(x.key), x.label, p.serials?.[x.key], t('equip'), () => this.act('equip', { key: x.key }))), 10)]
      : this.kind === 'quest' ? [this.grid(this.mapTiles(), 10)]
        : [sel && this.card(sel.type,sel.serial, el('div', { class: 'line' }, money(findType(sel.type).value), el('small', { class: 'dim' }, sel.serial))),
          this.grid(bag.map((i) => this.tile(findArt(i.type,i.serial), findType(i.type).rarity, name(findType(i.type).name), i.serial, '', () => { this.picked = this.picked === i.id ? '' : i.id; return this.render(); }, { on: this.picked === i.id })), 10)];
    return [
      el('section', { class: 'who' }, el('div', {}, el('div', { class: 'line' }, el('h3', {}, p.name), this.ranks()), el('p', {}, p.club ? p.club.name : t('noClub'))),
        el('dl', {}, el('dt', {}, t('money')), el('dd', {}, money(p.money)), el('dt', {}, t('points')), el('dd', {}, num(p.points))),
        bar(`${t('level')} ${lv}`, (p.xp - a) / (b - a), `${p.xp} / ${b} XP`)),
      ...(p.career ? [career(this.frame)] : []),
      el('h3', {}, t('worn')),
      el('div', { class: 'slots worn' }, worn('detector'), worn('digger'), worn('pinpointer'),
        el('div', { class: 'slot' }, icon(ICONS.torch), el('b', {}, t('torch'), ' ', el('small', {}, p.serials?.torch)), bar(t('battery'), p.charge, `${Math.ceil(p.charge * 100)}%`), el('span', {}, `${t('batteries')}: ${p.batteries}`), p.charge <= 0 && p.batteries > 0 && button(t('change'), () => void this.act('battery'), { class: 'small' })),
        el('div', { class: 'slot' }, icon(ICONS.flag), el('b', {}, t('markers')), el('span', {}, t('spareN', { n: p.markers })))),
      this.bagTitle(p),
      this.kinds(spare.length, bag.length),
      ...(shown.filter(Boolean) as Node[]),
    ];
  }

  /** Ranghi 1v1 e 5v5 accanto al nome: un tocco sceglie quale mostrare sopra la testa. */
  private ranks(): HTMLElement {
    const p = this.h.profile();
    return el('span', { class: 'minirank' }, ...(['r1', 'r5'] as Ranked[]).map((m) => {
      const s = p.ranks[m], on = p.shown === m, note = `${t('tally', { w: s.wins, l: s.losses, d: s.draws })} · ${t(on ? 'shownRank' : 'showRank')}`;
      return button(el('span', {}, el('small', {}, t(m === 'r1' ? 'm1' : 'm5')), rankChip(s.rank, s.rank ? '' : `${s.games}/${PLACEMENT}`)), () => void this.act('showRank', { mode: m }), { class: 'small', title: note, 'aria-pressed': on ? 'true' : 'false' });
    }));
  }

  private card(key: string, serial:string, ...extra: (Node | false)[]): HTMLElement {
    const f = findType(key);
    return el('article', { class: `card b-${f.rarity}` }, icon(findArt(key,serial), 'pic xl'), el('div', {}, el('b', {}, name(f.name)), rarity(f.rarity), el('p',{},name(grades[finish(key,serial).grade])+' · '+name(tones[finish(key,serial).tone])), el('p', {}, name(f.story)), ...extra));
  }

  private filter = { tab: 'mine' as 'mine' | 'all' | 'goals', player: '', rarity: '' };
  private async finds(): Promise<Node[]> {
    const f = this.filter, tabs = this.tabs([['mine', t('myFinds')], ['all', t('othersFinds')], ['goals', t('achievements')]], f.tab, (v) => { f.tab = v; });
    if (f.tab === 'goals') return [tabs, ...(await this.goals())];
    const mine = f.tab === 'mine', list = ((await this.h.net.request(mine ? 'myFinds' : 'allFinds')).data ?? []) as FindEntry[];
    const people = [...new Set(list.map((x) => x.player))].sort();
    const shown = mine ? list : list.filter((x) => (!f.player || x.player === f.player) && (!f.rarity || findType(x.type).rarity === f.rarity));
    const select = (label: string, value: string, items: [string, string][], on: (v: string) => void) => {
      const s: HTMLSelectElement = el('select', { 'aria-label': label, on: { change: () => { on(s.value); void this.render(); } } }, el('option', { value: '' }, label), ...items.map(([v, x]) => el('option', { value: v, selected: v === value }, x)));
      return s;
    };
    return [
      tabs,
      !mine && el('div', { class: 'row' }, select(t('allPlayers'), f.player, people.map((x) => [x, x]), (v) => { f.player = v; }), select(t('allRarities'), f.rarity, RARITIES.slice(1).map((r) => [r, t(`r_${r}`)]), (v) => { f.rarity = v; })),
      shown.length ? el('ul', { class: 'list' }, ...shown.map((x) => el('li', {}, pic(x.type,x.serial), el('div', {}, el('b', {}, name(findType(x.type).name)), el('small', { class: 'dim' }, ' ' + x.serial), rarity(findType(x.type).rarity)), el('span', { class: 'dim' }, mine ? t(WHERE[x.place]) : x.player), el('time', {}, when(x.at))))) : el('p', { class: 'empty' }, t('noFinds')),
    ].filter(Boolean) as Node[];
  }

  private tabs<T extends string>(items: [T, string][], now: T, pick: (v: T) => void): HTMLElement {
    return el('div', { class: 'tabs' }, ...items.map(([v, label]) => button(label, () => { pick(v); void this.render(); }, { 'aria-pressed': v === now ? 'true' : 'false' })));
  }
  private async goals(): Promise<Node[]> {
    const list = ((await this.h.net.request('achievements')).data ?? []) as AchievementView[];
    return [el('p', { class: 'lead' }, t('goalsDone', { n: list.filter((a) => a.at).length, m: list.length })),
      el('div', { class: 'cards' }, ...[...list].sort((a, b) => Number(!!b.at) - Number(!!a.at)).map((v) => {
        const a = ACHIEVEMENT.get(v.key)!;
        return el('article', { class: `card goal ${v.at ? 'got' : ''}` }, icon(MEDAL, 'pic s'), el('div', {}, el('b', {}, name(a.name)), el('p', {}, name(a.hint)),
          v.at ? el('span', { class: 'done' }, icon(ICONS.check), when(v.at)) : a.goal > 1 && bar('', v.have / a.goal, `${v.have} / ${a.goal}`), el('span', { class: 'line' }, money(a.coins))));
      }))];
  }

  // ------------------------------------------------------------ emporio

  private async shop(): Promise<Node[]> {
    const p = this.h.profile(), bag = ((await this.h.net.request('bag')).data ?? []) as BagItem[];
    const total = bag.reduce((a, i) => a + findType(i.type).value, 0);
    const detectors = DETECTORS.map(m => boosted(m,p.upgrades[m.key])), diggers = DIGGERS.map(m => boosted(m,p.upgrades[m.key])), pins = PINPOINTERS.map(m => boosted(m,p.upgrades[m.key]));
    const mine = detectors.find((d) => d.key === p.equipped.detector)!, dig = diggers.find((d) => d.key === p.equipped.digger)!, pin = pins.find((d) => d.key === p.equipped.pinpointer)!;
    const item = (x: { key: string; name: any; price: number; color: string }, ic: string, ...bars: Node[]) =>
      el('article', { class: 'card tool' }, icon(ic, 'pic tint'), el('div', {}, el('b', {}, el('i', { class: 'dot', style: `background:${x.color}` }), name(x.name) + (p.upgrades[x.key] ? " +" + p.upgrades[x.key] : "")), ...bars,
        p.storedTools?.includes(x.key) ? el('span', { class: 'dim' }, t('warehouse')) : p.tools.includes(x.key) ? (Object.values(p.equipped).includes(x.key) ? el('span', { class: 'done' }, icon(ICONS.check), t('equipped')) : button(t('equip'), () => void this.act('equip', { key: x.key })))
          : levelOf(p.xp)<toolLevel(x.key) ? el('span',{class:'dim'},t('needLevel',{n:toolLevel(x.key)}), ' · ',money(x.price))
          : p.bagUsed >= BAG_CAPACITY ? el('b', { class: 'err' }, t('bagFull')) : this.buy(x.price, () => this.act('buyTool', { key: x.key }))));
    const sell = async (ids: string[]) => { const r = await this.act('sell', { items: ids }); if (r.ok) { this.h.sound.coins(); this.h.toast(t('soldFor', { n: r.data.total })); } };
    return [
      el('p', { class: 'purse' }, t('money'), ': ', money(p.money)),
      ...(p.career && p.career.tutorial!==8 ? [tutorial(this.frame,true)] : []),
      this.bagTitle(p),
      el('h3', {}, t('sell')),
      bag.length ? el('div', {}, el('ul', { class: 'list' }, ...bag.map(({type:k,serial,id}) => el('li', {}, pic(k,serial), el('div', {}, el('b', {}, name(findType(k).name)), el('small', {}, ' ' + serial), rarity(findType(k).rarity)), el('span', {}, name(grades[finish(k,serial).grade])), money(findType(k).value), button(t('sell'), () => void sell([id]), { class: 'small' })))), button(el('span', {}, t('sellAll'), ' · ', total), () => void sell(bag.map((i) => i.id)), { class: 'primary' })) : el('p', { class: 'empty' }, t('emptyBag')),
      el('h3', {}, t('detector')),
      el('div', { class: 'cards' }, ...detectors.map((d) => item(d, detectorIcon(d.key), bar(t('depth'), d.depth / 0.5, `${Math.round(d.depth * 100)} cm`, mine.depth / 0.5), bar(t('stability'), d.stability, `${Math.round(d.stability * 100)}%`, mine.stability), bar(t('response'), 1 - d.response / 260, `${d.response} ms`, 1 - mine.response / 260)))),
      el('h3', {}, t('digger')),
      el('div', { class: 'cards' }, ...diggers.map((d) => item(d, ICONS.digger, bar(t('width'), d.radius / 0.25, `${Math.round(d.radius * 200)} cm`, dig.radius / 0.25), bar(t('bite'), d.bite / 0.16, `${Math.round(d.bite * 100)} cm`, dig.bite / 0.16)))),
      el('h3', {}, t('pinpointer')),
      el('div', { class: 'cards' }, ...pins.map((d) => item(d, ICONS.pinpointer, bar(t('range'), d.range / 0.35, `${Math.round(d.range * 100)} cm`, pin.range / 0.35), bar(t('focus'), d.focus / 2.2, '', pin.focus / 2.2)))),
      el('h3', {}, t('torch')),
      el('div', { class: 'cards' }, el('article', { class: 'card tool' }, icon(ICONS.torch, 'pic tint'), el('div', {}, el('b', {}, t('battery')), el('p', {}, t('minutes', { n: BATTERY_MINUTES })), el('p', {}, `${t('batteries')}: ${p.batteries}`), this.buy(BATTERY_PRICE, () => this.act('buyBattery'))))),
      el('h3', {}, t('markers')),
      el('div', { class: 'cards' }, el('article', { class: 'card tool' }, icon(ICONS.flag, 'pic tint'), el('div', {}, el('b', {}, t('markerName')), el('p', {}, t('markerNote')), el('p', {}, t('spareN', { n: p.markers })), this.buy(MARKER_PRICE, () => this.act('buyMarker'))))),
    ];
  }
  private buy(price: number, fn: () => Promise<Reply>): HTMLElement {
    const short = this.h.profile().money < price;
    return el('div', { class: 'line' }, money(price), button(short ? el('span', {}, icon(ICONS.lock), t('e_money')) : t('buy'), () => void fn().then((r) => { if (r.ok) this.h.sound.coins(); }), { class: 'primary', disabled: short }));
  }

  /** Guardaroba e camerino: la prova si vede sul personaggio, il pagamento è una conferma sola. */
  private async clothes(): Promise<Node[]> {
    const p = this.h.profile(), now = structuredClone(this.trying ?? p.outfit);
    const fresh = [...new Set(Object.values(now).map((w) => w!.key))].filter((k) => !p.wear.includes(k)), total = fresh.reduce((a, k) => a + WEAR_BY_KEY.get(k)!.price, 0);
    const changed = JSON.stringify(now) !== JSON.stringify(p.outfit);
    const wear = (slot: WearSlot, v: { key: string; color: number } | undefined) => { if (v) now[slot] = v; else delete now[slot]; this.trying = now; this.h.tryOn(now); void this.render(); };
    const slots: WearSlot[] = ['hat', 'top', 'patch', 'legs', 'boots'];
    const done = async () => { const r = await this.h.act(fresh.length ? 'buyWear' : 'dress', fresh.length ? { keys: fresh, outfit: now } : { outfit: now }); if (r.ok) { if (fresh.length) this.h.sound.coins(); this.trying = null; this.h.tryOn(null); } void this.render(); };
    return [
      el('p', { class: 'purse' }, t('money'), ': ', money(p.money)),
      p.serials ? choice<'male' | 'female'>(t('sex'), [['male', t('male')], ['female', t('female')]], p.body.sex ?? 'male', sex => void this.act('sex', { sex })) : el('p', {}, t('restartServer')),
      ...slots.map((s) => {
        const w = now[s], items = WEAR.filter((i) => i.slot === s && (!i.exclusive || p.wear.includes(i.key)));
        if (!items.length) return el('div');
        return el('section', { class: 'wear' }, el('h3', {}, t(s)), el('div', { class: 'choice' },
          (s === 'hat' || s === 'patch') && button(t('none'), () => wear(s, undefined), { 'aria-pressed': w ? 'false' : 'true' }),
          ...items.map((i) => el('button', { type: 'button', 'aria-pressed': w?.key === i.key ? 'true' : 'false', class: `tier${i.tier}`, on: { click: () => wear(s, { key: i.key, color: w?.color ?? 0 }) } }, name(i.name), p.wear.includes(i.key) ? el('small', {}, icon(ICONS.check)) : money(i.price)))),
          w && el('div', { class: 'colors', role: 'group', 'aria-label': t('color') }, ...WEAR_COLORS.map((c, i) => el('button', { type: 'button', style: `background:${c}`, 'aria-label': `${t('color')} ${i + 1}`, 'aria-pressed': w.color === i ? 'true' : 'false', on: { click: () => wear(s, { key: w.key, color: i }) } }))));
      }),
      changed && el('footer', { class: 'pay' }, total > 0 && el('div', {}, t('total'), ' ', money(total), ' · ', t('left'), ' ', money(Math.max(0, p.money - total))),
        el('div', { class: 'row' }, button(total > p.money ? t('e_money') : t(total ? 'confirm' : 'wearIt'), () => void done(), { class: 'primary', disabled: total > p.money }), button(t('cancel'), () => { this.trying = null; this.h.tryOn(null); void this.render(); }))),
    ].filter(Boolean) as Node[];
  }

  private book = { type: 'three-swallows', show: 'all' as 'all' | 'found' | 'left', page: 0, open: '' };
  /** Catalogo del mese: a sinistra i tipi, a destra ogni pezzo per conto suo. */
  private async ledger(): Promise<Node[]> {
    const k = this.book, [sum, items] = await Promise.all([this.h.net.request('ledger'), this.h.net.request('ledgerItems', { type: k.type, page: k.page, show: k.show })]);
    const d = sum.data as { month: string; types: { type: string; total: number; left: number }[] }, p = items.data as LedgerPage | undefined;
    if (!p) return [el('p', { class: 'lead' }, t('restartServer'))];
    const total = d.types.reduce((a, x) => a + x.total, 0), left = d.types.reduce((a, x) => a + x.left, 0), order = [...FINDS].sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity)), f = findType(k.type);
    const go = (o: Partial<Panels['book']>) => () => { Object.assign(k, { page: 0, open: '' }, o); void this.render(); };
    const row = p.rows.find((r) => r.serial === k.open && r.by !== undefined);
    const spot = (span: number) => { const c = el('canvas', { width: 420, height: 420, class: 'spot', role: 'img', 'aria-label': t(span ? 'mapNear' : 'mapAll') }); drawSpot(c, this.h.world(), row!.x!, row!.z!, span); return c; };
    return [el('p', { class: 'lead' }, t('ledgerIntro', { n: num(total), k: num(left), m: monthName(d.month) })),
      el('div', { class: 'book' },
        el('nav', { class: 'bookTypes', 'aria-label': t('ledger') }, ...order.map((x) => { const n = d.types.find((q) => q.type === x.key); return button(el('span', {}, icon(findArt(x.key), 'pic s'), el('b', {}, name(x.name)), el('small', {}, t('leftOf', { n: num(n?.left ?? 0), m: num(n?.total ?? 0) }))), go({ type: x.key }), { class: `bookType b-${x.rarity}`, 'aria-pressed': x.key === k.type ? 'true' : 'false' }); })),
        el('section', {},
          el('div', { class: 'line' }, el('h3', {}, name(f.name)), rarity(f.rarity), this.tabs([['all', t('ledgerAll')], ['found', t('ledgerFound')], ['left', t('ledgerLeft')]], k.show, (v) => { Object.assign(k, { show: v, page: 0, open: '' }); })),
          row && el('article', { class: `bookFound b-${f.rarity}` }, el('div', {}, el('b', {}, `${name(f.name)} ${row.serial}`), el('p', {}, t('foundLine', { n: row.by || '?', d: row.at ? when(row.at) : '?' })), button(t('close'), go({ page: k.page }), { class: 'small' })), spot(90), spot(0)),
          p.rows.length ? el('div', { class: 'bookGrid' }, ...p.rows.map((r) => (r.by !== undefined
            ? button(el('span', {}, icon(findArt(f.key,r.serial), 'pic s'), el('small', {}, r.serial), el('strong', {}, r.by || '?')), go({ page: k.page, open: r.serial === k.open ? '' : r.serial }), { class: `bookItem got b-${f.rarity}`, title: t('foundLine', { n: r.by || '?', d: r.at ? when(r.at) : '?' }), 'aria-pressed': r.serial === k.open ? 'true' : 'false' })
            : el('div', { class: 'bookItem' }, icon(findArt(f.key,r.serial), 'pic s'), el('small', {}, r.serial), el('span', { class: 'dim' }, t('stillBuried')))))) : el('p', { class: 'empty' }, t(k.show === 'found' ? 'noneFound' : 'noneLeft')),
          p.pages > 1 && el('div', { class: 'row pager' }, button('‹', go({ page: k.page - 1 }), { class: 'small', disabled: k.page === 0, 'aria-label': t('prevPage') }), el('span', {}, `${num(k.page + 1)} / ${num(p.pages)}`), button('›', go({ page: k.page + 1 }), { class: 'small', disabled: k.page >= p.pages - 1, 'aria-label': t('nextPage') })))),
    ];
  }

  // ------------------------------------------------------------ comunità

  private async clubs(): Promise<Node[]> {
    const list = ((await this.h.net.request('clubs')).data ?? []) as ClubView[], here = this.h.at('club'), p = this.h.profile(), me = p.club;
    const waiting = list.some((c) => c.pending), wars = me?.leader ? ((await this.h.net.request('dungeon')).data as DungeonView).wars : [];
    const input = el('input', { name: 'club', maxlength: 24, 'aria-label': t('clubNameLabel'), placeholder: t('clubNameLabel') });
    let open = true;
    const small = (k: Key, op: string, args: Record<string, unknown>, main = false) => button(t(k), () => void this.act(op, args), { class: `small ${main ? 'primary' : ''}` });
    const sure = (k: Key, op: string, args: Record<string, unknown>) => sureButton(t(k), t('sure'), () => void this.act(op, args), { class: 'small' });
    const people = (c: ClubView) => el('ul', { class: 'list people' }, ...c.members.map((m) => el('li', {}, el('i', { class: `spot ${m.online ? 'on' : ''}`, title: t(m.online ? 'online' : 'offlineNow') }), el('div', {}, el('b', {}, m.name), m.role !== 'member' && el('span', { class: 'rarity' }, t(m.role))),
      me!.leader && m.id !== p.id && small(m.role === 'vice' ? 'unvice' : 'makeVice', 'clubRole', { player: m.id, role: m.role === 'vice' ? 'member' : 'vice' }),
      me!.leader && m.id !== p.id && sure('makeLeader', 'clubRole', { player: m.id, role: 'leader' }),
      m.id !== p.id && (me!.leader || (me!.vice && m.role === 'member')) && sure('remove', 'clubRemove', { player: m.id }))));
    return [
      !here && !me && el('p', { class: 'dim' }, t('atClub')),
      ...[...list].sort((a, b) => Number(b.mine) - Number(a.mine)).map((c) => el('article', { class: `card club ${c.mine ? 'mine' : ''}` }, el('div', {}, el('div', { class: 'line head' }, el('b', { class: 'big' }, c.name), rankChip(c.rank, t('warsN', { n: c.wars }))), el('span', { class: 'dim' }, `${t(c.open ? 'openClub' : 'closedClub')} · ${t('leader')}: ${c.leader}`),
        c.mine ? people(c) : el('p', {}, `${t('members')} (${c.members.length}): ${c.members.map((m) => m.name).join(', ')}`),
        ...(c.requests?.length ? [el('h4', {}, t('requests')), ...c.requests.map((r) => el('div', { class: 'line' }, r.name, small('accept', 'clubAnswer', { player: r.id, accept: true }, true), small('decline', 'clubAnswer', { player: r.id, accept: false })))] : []),
        c.mine ? el('div', { class: 'line' }, sure('leaveClub', 'clubLeave', {}))
          : c.pending ? el('div', { class: 'line' }, t('pending'), small('withdraw', 'clubWithdraw', {}))
            : me?.leader ? (wars.some((w) => w.sides.some((x) => x.club === c.id)) ? el('span', { class: 'done' }, icon(ICONS.check), t('warPending')) : button(t('declareWar'), () => void this.act('warDeclare', { club: c.id }).then((r) => { if (r.ok) this.h.toast(t('warDeclared', { n: c.name })); }), { class: 'primary small' }))
              : !me && !waiting && here && button(t(c.open ? 'join' : 'apply'), () => void this.act('clubJoin', { club: c.id }), { class: 'primary' })))),
      !list.length && el('p', { class: 'empty' }, t('noClubs')),
      !me && here && el('form', { class: 'form', on: { submit: (e: Event) => { e.preventDefault(); void this.act('clubCreate', { name: input.value, open }); } } }, el('h3', {}, t('createClub')), input,
        choice('', [[true, t('openClub')], [false, t('closedClub')]], true, (v) => { open = v; }), el('button', { class: 'primary' }, t('createClub'))),
    ].filter(Boolean) as Node[];
  }

  private board: 'total' | 'monthly' | 'wars' | 'clubFinds' | 'economy' | 'seasons' = 'total';
  private async boards(): Promise<Node[]> {
    const d = (await this.h.net.request('boards')).data as { month: string; total: BoardRow[]; monthly: BoardRow[]; clubFinds:{name:string;points:number;pieces:number}[]; clubs: { rank: number; name: string; tier: Rank; rating: number; wars: number; me: boolean }[]; wars: WarRow[] };
    const tabs = this.tabs([['total', t('overall')], ['monthly', `${t('thisMonth')} · ${monthName(d.month)}`], ['clubFinds',t('clubFinds')],['wars', t('warsTab')],['seasons',t('seasons')],['economy',t('economy')]], this.board, (v) => { this.board = v; });
    if(this.board==='seasons') return [tabs,...await this.activities.community.history()];
    if(this.board==='economy') return [tabs,...await this.activities.community.economy()];
    if(this.board==='clubFinds') return [tabs,el('h3',{},monthName(d.month)),d.clubFinds.length ? el('ol',{class:'board'},...d.clubFinds.map((x,i)=>el('li',{},el('b',{},i+1),x.name+' · '+x.pieces+' '+t('finds'),num(x.points)))):el('p',{class:'empty'},t('noFinds'))];
    if (this.board !== 'wars') return [tabs, el('ol', { class: 'board' }, ...d[this.board].map((r) => el('li', { class: r.me ? 'me' : '' }, el('b', {}, r.rank), el('span', {}, r.name, r.club && el('span', { class: 'tag' }, ` [${r.club}]`)), el('span', {}, r.points))))];
    return [tabs,
      d.clubs.length ? el('ol', { class: 'board' }, ...d.clubs.map((r) => el('li', { class: r.me ? 'me' : '' }, el('b', {}, r.rank), el('span', { class: 'line' }, r.name, rankChip(r.tier)), el('span', {}, `${r.rating} · ${t('warsN', { n: r.wars })}`)))) : el('p', { class: 'empty' }, t('noClubs')),
      el('h3', {}, t('lastWars')),
      d.wars.length ? el('ul', { class: 'list' }, ...d.wars.map((w) => el('li', {}, el('div', {}, ...([0, 1] as const).flatMap((i) => [i ? ` ${w.points[0]} – ${w.points[1]} ` : '', w.winner === i ? el('b', {}, w.clubs[i]) : el('span', {}, w.clubs[i])])), el('time', {}, when(w.at))))) : el('p', { class: 'empty' }, t('noWars')),
    ];
  }

  // ------------------------------------------------------------ Dungeon

  private async dungeon(): Promise<Node[]> {
    const m = this.h.match();
    if (m) return [el('p', { class: 'lead' }, t('matchRules', { n: m.minutes })), this.quit()];
    const d = (await this.h.net.request('dungeon')).data as DungeonView, here = this.h.at('dungeon'), p = this.h.profile(), q = d.queue;
    const ranked = (mode: Ranked) => {
      const s = p.ranks[mode], mine = q?.mode === mode, need = mode === 'r1' ? 2 : 10;
      return el('article', { class: `card gate-card ${mine ? 'mine' : ''}` }, el('div', {}, el('b', { class: 'big' }, t(mode)), el('p', {}, t(mode === 'r1' ? 'r1Note' : 'r5Note')), rankChip(s.rank, s.rank ? '' : `${s.games}/${PLACEMENT}`), el('small', { class: 'dim' }, t('tally', { w: s.wins, l: s.losses, d: s.draws })),
        el('span', {}, t('waitingN', { n: d.online[mode], m: need })),
        mine ? el('div', { class: 'line' }, this.clock(q!.since), button(t('leaveQueue'), () => void this.act('unqueue'), { class: 'small' }))
          : button(t('findMatch'), () => void this.act('queue', { mode }), { class: 'primary', disabled: !here || !!q })));
    };
    const club = p.club ? (((await this.h.net.request('clubs')).data ?? []) as ClubView[]).find((c) => c.mine) : undefined;
    return [
      el('p', { class: 'lead' }, t('dungeonIntro', { n: d.minutes, w: d.warMinutes })), !here && el('p', { class: 'warn' }, t('goDungeon')),
      el('div', { class: 'cards' }, ranked('r1'), ranked('r5'),
        el('article', { class: 'card gate-card' }, el('div', {}, el('b', { class: 'big' }, t('war')), el('p', {}, t('warNote', { n: WAR_MAX })), club ? rankChip(club.rank, club.name) : el('span', { class: 'dim' }, t('warNoClub')),
          button(t(p.club?.leader ? 'chooseRival' : 'club'), () => this.open('club'), { class: p.club?.leader ? 'primary' : '' })))),
      ...(d.wars.length ? [el('h3', {}, t('yourWars')), ...d.wars.map((w) => this.warCard(w, club, !!p.club?.leader))] : []),
      el('h3', {}, t('history')),
      d.history.length ? el('ul', { class: 'list' }, ...d.history.map((h) => el('li', {}, el('span', { class: `res ${h.result}` }, t(`res_${h.result}`)), el('div', {}, el('b', {}, t(h.mode)), ` ${h.points[0]} – ${h.points[1]}`, el('small', { class: 'dim' }, ` · ${t('findsN', { n: h.finds[0] })}`)), el('time', {}, when(h.at))))) : el('p', { class: 'empty' }, t('noMatches')),
    ].filter(Boolean) as Node[];
  }
  private clock(since: number): HTMLElement {
    const e = el('b');
    return ticking(e, () => { const s = Math.max(0, Math.floor((this.h.now() - since) / 1000)); e.textContent = t('inQueue', { t: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }); });
  }
  /** Una sfida: risposta, formazione di ogni Club, chi è disponibile e conferma dei due responsabili. */
  private warCard(w: WarView, club: ClubView | undefined, leader: boolean): HTMLElement {
    const us = w.sides[w.mine], them = w.sides[1 - w.mine], line = us.line.map((x) => x.id), n = us.line.length;
    const team = (s: typeof us) => el('div', { class: 'team' }, el('div', { class: 'line head' }, el('b', {}, s.name), rankChip(s.rank), s.ok && el('span', { class: 'done' }, icon(ICONS.check), t('confirmed'))),
      s.line.length ? el('ul', { class: 'mates' }, ...s.line.map((x) => el('li', { class: x.ready ? 'ok' : '' }, `${x.ready ? '✓' : '…'} ${x.name}`, el('small', {}, t(x.ready ? 'canPlay' : 'cannotPlay'))))) : el('p', { class: 'dim' }, t('noLine')));
    const pick = (id: number) => void this.act('warLine', { war: w.id, players: line.includes(id) ? line.filter((x) => x !== id) : [...line, id] });
    const even = n > 0 && n === them.line.length, all = [...us.line, ...them.line].every((x) => x.ready);
    return el('article', { class: 'card war' }, el('div', {},
      el('b', { class: 'big' }, `${w.sides[0].name} – ${w.sides[1].name}`),
      w.state === 'sent' ? el('div', { class: 'line' }, el('span', {}, t(w.mine ? 'warAsked' : 'warWaiting', { n: them.name })),
        leader && w.mine === 1 && button(t('accept'), () => void this.act('warAnswer', { war: w.id, accept: true }), { class: 'small primary' }), leader && w.mine === 1 && button(t('decline'), () => void this.act('warAnswer', { war: w.id, accept: false }), { class: 'small' }))
        : el('div', { class: 'pair' }, team(us), team(them)),
      w.state === 'accepted' && leader && club && el('div', { class: 'choice' }, el('small', { class: 'dim' }, t('pickLine', { n: WAR_MAX })), ...club.members.map((m) => button(m.name, () => pick(m.id), { 'aria-pressed': line.includes(m.id) ? 'true' : 'false', disabled: !line.includes(m.id) && n >= WAR_MAX }))),
      w.state === 'accepted' && el('p', { class: 'dim' }, t(!even ? 'needEven' : !all ? 'needHere' : us.ok ? 'needThem' : leader ? 'allSet' : 'needLeader')),
      leader && el('div', { class: 'line' }, w.state === 'accepted' && button(t('startWar'), () => void this.act('warReady', { war: w.id }), { class: 'primary', disabled: !even || !all || us.ok }),
        (w.mine === 0 || w.state === 'accepted') && button(t('withdrawWar'), () => void this.act('warWithdraw', { war: w.id }), { class: 'small' }))));
  }

  // ------------------------------------------------------------ mappa e impostazioni

  private zoom = true;
  private map(): Node[] {
    const c = el('canvas', { width: 960, height: 960, class: 'map', role: 'img', 'aria-label': t('map') }), w = this.h.world();
    const pin=questPin(), stage=this.h.profile().career?.tutorial;
    ticking(c, () => drawMap(c, this.h, w.arena || !this.zoom ? 0 : 150,false,pin), 700);
    const left = this.h.left(), total = left.reduce((n, v, i) => n + (i ? v : 0), 0);
    return [el('div', { class: 'atlas' },
      el('div', { class: 'mapbox' }, c,pin),
      el('aside', { class: 'mapside' },
        !w.arena && this.tabs([['near', t('mapNear')], ['all', t('mapAll')]], this.zoom ? 'near' : 'all', (v) => { this.zoom = v === 'near'; }),
        !w.arena && stage!==8 && button(el('span',{},icon(PINS.quests), 'Ottone '+questMark(stage)),()=>this.open('quests'),{class:'mapMission',title:t('firstSignal')}),
        !w.arena && mapLegend(),
        ...(left.length ? [el('b', {}, t('leftHere', { n: total })), leftLegend(left)] : [])),
    )];
  }

  private settings(): Node[] {
    const s = this.h.settings, save = () => this.h.saveSettings(), acc = this.h.account, touching = document.body.classList.contains('touching');
    return [
      el('section', { class: 'who' }, el('h3', {}, t('account')), acc.user ? el('p', {}, t('signedAs', { n: acc.user })) : el('p', {}, t(acc.available ? 'guestNote' : 'accountOff')), acc.available && button(t(acc.user ? 'manageAccount' : 'signIn'), () => acc.open(), { class: 'small' })),
      slider(t('volume'), 0, 1, 0.05, s.volume, (v) => `${Math.round(v * 100)}%`, (v) => { s.volume = v; save(); }),
      slider(t('sensitivity'), 0.3, 2, 0.1, s.sensitivity, (v) => v.toFixed(1), (v) => { s.sensitivity = v; save(); }),
      choice<'it' | 'en'>(t('language'), [['it', 'Italiano'], ['en', 'English']], getLang(), (l) => { this.h.setLanguage(l); this.open('settings'); }),
      choice<Quality>(t('quality'), [['low', t('low')], ['medium', t('medium')], ['high', t('high')]], s.quality, (v) => { s.quality = v; save(); }),
      choice(t('softFlash'), [[false, t('off')], [true, t('on')]], s.softFlash, (v) => { s.softFlash = v; save(); }),
      el('h3', {}, t('controls')), el('dl', { class: 'keys' }, ...t(touching ? 'touchKeys' : 'keys').split(';').flatMap((k) => { const [a, b] = k.split('|'); return [el('dt', {}, el('kbd', {}, a)), el('dd', {}, b)]; })),
    ];
  }
}
