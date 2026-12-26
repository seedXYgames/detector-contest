// Schermate del menu e della stazione.
import type { Quality } from './quality';
import {
  BAG_CAPACITY, boosted, toolRarity, upgradePrice, UPGRADE_CHANCES, BATTERY_MINUTES, BATTERY_PRICE, MARKER_PRICE, DETECTORS, DIGGERS, FINDS, findType, isCaddy, PINPOINTERS, RARITIES, TOOLS, WEAR, WEAR_BY_KEY, WEAR_COLORS,
  type Outfit, type Rarity, type ToolSlot, type WearSlot,
} from '../shared/catalog';
import { levelOf, xpForLevel } from '../shared/clock';
import { ACHIEVEMENT } from '../shared/achievements';
import type { CaddyView, AchievementView, BagItem, BoardRow, ClubView, DungeonView, FindEntry, ItemPlace, MatchView, PlayerView, Profile, TreasureView, WarRow, WarView, LedgerPage, LifeStats, MarkerView } from '../shared/protocol';
import { PLACEMENT, WAR_MAX, type Rank, type Ranked } from '../shared/rank';
import type { Weather } from '../shared/signal';
import type { PlaceId, World } from '../shared/world';
import type { AccountLink } from './account';
import { toolLevel, type Emote } from '../shared/career';
import { finish, grades } from '../shared/finish';
import { career, tutorial } from './community';
import {label as itemLabel,describe,marks} from './engraving';
import { Activities, type Frame } from './activities';
import { findArt, gearIcon, ICONS, MEDAL, PINS } from './art';
import type { Sound } from './audio';
import { hue, bar, money, pic, rarity, ticking, when } from './bits';
import { button, el, icon, sureButton } from './dom';
import { leftLegend, rarityArt, type God } from './god';
import { Forge, traits, type Tool } from './forge';
import { choice, guidePanel, slider } from './guide';
import { getLang, monthName, name, num, t, type Key } from './i18n';
import { drawMap, drawSpot, hold, mapLegend, questPin, refine, type View } from './mapView';
import type { Net, Reply } from './net';
import { rankChip } from './rank';
import { Rental } from './rental';
import { Store, Tailor } from './shops';
import { stopSweeps } from './sweep';

export type PanelId = 'lore' | 'warehouse' | 'menu' | keyof typeof PINS | 'guide' | 'tools' | 'smith' | 'wear' | 'ledger' | 'rental';
export interface Settings { volume: number; quality: Quality; softFlash: boolean; sensitivity: number }

/** Ciò che le schermate possono chiedere al gioco. */
export interface Host {
  /** torna alla scelta del personaggio */
  changeCharacter(): void;
  net: Net; sound: Sound; settings: Settings; account: AccountLink; god: God;
  /** caddy liberi */
  caddies(): { x: number; z: number }[];
  /** tutti i caddy del mondo */
  fleet(): CaddyView[];
  /** chiude la schermata e torna in piazza */
  leave(): void;
  /** pezzi ancora da trovare, per rarità */
  left(): number[];
  /** marker piantati, propri e altrui */
  markers(): MarkerView[];
  markerTarget(): { x: number; z: number };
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
  /** Gira il personaggio del riquadro: di spalle o di fronte. */
  face(back: boolean): void;
  /** gira il personaggio nell'inventario */
  turn(dx: number): void;
  /** Avvicina o allontana il ritratto. */
  zoom(k: number): void;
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
const WHERE: Record<ItemPlace, Key> = { warehouse: 'warehouse', bag: 'inBag', museum: 'inMuseum', sale: 'onSale', sold: 'sold', traded: 'traded', ground: 'onGround', lost: 'lostIt', hall: 'atHall' };
export const panelOf = (p: PlaceId): PanelId => PLACE_PANEL[p];

export class Panels {
  readonly root = el('div', { class: 'overlay', hidden: true });
  current: PanelId | null = null;
  private body = el('div', { class: 'panel-body' });
  private token = 0;
  /** riquadro dell'inventario attraverso cui si vede il personaggio */
  stage: HTMLElement | null = null;
  private readonly activities: Activities;
  private readonly frame: Frame;
  /** pulsante del mouse premuto: ridisegnare adesso farebbe perdere il clic */
  private down = false;
  private marketTimer = 0;
  private readonly forge: Forge; private readonly store: Store; private readonly tailor: Tailor; private readonly rental: Rental;
  constructor(private h: Host, private onClose: () => void) {
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) this.close(); });
    this.root.addEventListener('pointerdown', () => { this.down = true; });
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { this.down = false; });
    this.activities = new Activities(this.frame = { h, act: (op, args) => this.act(op, args), redraw: () => void this.render(), tabs: (items, now, pick) => this.tabs(items, now, pick), openMap: () => { this.wide = true; this.open('map'); } });
    this.store = new Store(this.frame); this.tailor = new Tailor(this.frame); this.rental = new Rental(this.frame); this.forge = new Forge(this.frame, () => this.current === 'smith');
  }
  /** Aste e proposte cambiano spesso: al massimo un ridisegno ogni due secondi, e mai mentre si scrive. */
  marketChanged(): void {
    if (this.current !== 'market' || this.marketTimer) return;
    this.marketTimer = window.setTimeout(() => { this.marketTimer = 0; if (this.current === 'market' && this.activities.live) void this.render(); }, 2000);
  }

  open(id: PanelId): void {
    if (id === 'chat') { this.close(); this.h.openChat(); return; }
    stopSweeps();
    this.tailor.leave();
    this.forge.reset();
    if (id === 'museum') this.activities.enterMuseum();
    this.current = id;
    this.root.hidden = false;
    const duo = id === 'inventory' || id === 'wear';
    this.stage = null;
    this.sure = false;
    this.root.className = `overlay ${duo ? 'duo' : ''}`;
    this.body = el('div', { class: 'panel-body' });
    const title = el('h2', {}, t(id as Key));
    this.root.replaceChildren(el('div', { class: `panel p-${id}`, role: 'dialog', 'aria-label': t(id as Key) },
      el('header', {}, id !== 'menu' && button(t('menu'), () => this.open('menu'), { class: 'small' }), title, button('×', () => this.close(), { class: 'x', 'aria-label': t('close') })), this.body));
    void this.render();
  }
  close(): void {
    if (!this.current) return;
    stopSweeps();
    this.tailor.leave();
    this.current = null; this.root.hidden = true; this.root.replaceChildren();
    this.onClose();
  }
  /** Ricarica la schermata aperta quando cambiano i dati (denaro, Club…). */
  refresh(only?: PanelId): void {
    if (only ? this.current !== only : !this.current || ['guide', 'settings', 'menu', 'map'].includes(this.current)) return;
    // una prova in corso al camerino non va azzerata
    if (this.tailor.trying && this.current === 'wear') return;
    // il martello non si interrompe a metà
    if (this.forge.busy && this.current === 'smith') return;
    void this.render();
  }

  private async render(): Promise<void> {
    const id = this.current!, mine = ++this.token;
    const nodes = await this.content(id);
    if (this.down) await new Promise<void>((ok) => addEventListener('pointerup', () => setTimeout(ok), { once: true }));
    if (mine !== this.token || this.current !== id) return;
    const y = this.body.scrollTop, inner = this.body.querySelector('.view')?.scrollTop ?? 0, focus = (document.activeElement as HTMLInputElement | null)?.name, typed = focus ? (document.activeElement as HTMLInputElement).value : '';
    this.body.replaceChildren(...nodes);
    this.body.scrollTop = y;
    const list = this.body.querySelector('.view'); if (list) list.scrollTop = inner;
    // non perdere ciò che si sta scrivendo
    if (focus) { const i = this.body.querySelector<HTMLInputElement>(`[name="${focus}"]`); if (i) { i.value = typed; i.focus(); } }
  }
  private async content(id: PanelId): Promise<Node[]> {
    switch (id) {
      case 'menu': return this.menu();
      case 'profile': return this.profile();
      case 'inventory': return this.inventory();
      case 'wear': return this.fitting();
      case 'tools': return this.store.nodes();
      case 'smith': return this.forge.nodes();
      case 'rental': return this.rental.nodes();
      case 'guide': return [guidePanel(this.h.sound)];
      case 'ledger': return this.ledger();
      case 'finds': return this.finds();
      case 'warehouse': return this.warehouse();
      case 'lore': return this.activities.archive.show(false);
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
      el('div', { class: 'pins' }, ...(Object.keys(PINS) as (keyof typeof PINS)[]).filter(k => k !== 'map' && k !== 'quests' && k !== 'settings' && k !== 'museum' && k !== 'chat').map((k) => el('button', { type: 'button', class: 'pinb', on: { click: () => { this.h.sound.click(); this.open(k); } } }, icon(PINS[k]), el('span', {}, t(k)), (k === 'profile' || k === 'inventory') && el('kbd', {}, k === 'profile' ? 'P' : 'I')))),
      el('div', { class: 'row menuActions' }, button(t('map'), () => this.open('map')), !this.h.match() && button(t('lore'), () => this.open('lore')), button(t('guide'), () => this.open('guide')), button(t('settings'), () => this.open('settings')), button(t('resume'), () => this.close(), { class: 'primary' }), this.h.match() && this.quit()),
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

  private async toss(what: { item: string } | { tool: string }): Promise<void> { if ((await this.act('toss', what)).ok) this.h.sound.cover(); }
  private layoutKey(): string { return `dc.bag.${this.h.profile().id}.${this.kind}`; }

  private saveSlots(grid: HTMLElement, replace?: [string, string, number]): void {
    const slots = Array.from(grid.children, node => (node as HTMLElement).dataset.id ?? null);
    if (replace) {
      const [old, next, index] = replace, source = slots.indexOf(old);
      if (source >= 0) slots[source] = null;
      slots[index] = next;
    }
    try { localStorage.setItem(this.layoutKey(), JSON.stringify(slots)); } catch {}
  }

  private arrange(tiles: HTMLElement[]): HTMLElement {
    const grid = this.grid([], Math.max(BAG_CAPACITY, tiles.length));
    const remaining = new Map(tiles.map(tile => [tile.dataset.id!, tile]));
    let slots: unknown;
    try { slots = JSON.parse(localStorage.getItem(this.layoutKey()) ?? '[]'); } catch {}
    if (Array.isArray(slots)) slots.slice(0, grid.children.length).forEach((key, index) => {
      const tile = remaining.get(key);
      if (tile) { grid.children[index].replaceWith(tile); remaining.delete(key); }
    });
    for (const tile of remaining.values()) grid.querySelector('.cell')!.replaceWith(tile);
    return grid;
  }

  private draggable(b: HTMLElement, pic: string, what: { item: string } | { tool: string } | { marker: true } | { quest: string } | { worn: ToolSlot }, slot?: ToolSlot, wear?: () => unknown): HTMLElement {
    const worn = 'worn' in what ? what.worn : null, marker = 'marker' in what;
    if (!worn) b.dataset.id = 'tool' in what ? 'tool:' + what.tool : 'item' in what ? 'item:' + what.item : 'quest' in what ? 'quest:' + what.quest : 'markers';
    if (slot && 'tool' in what) { b.dataset.spare = slot; b.dataset.tool = what.tool; }
    const target = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.p-inventory .stockGrid > *');
    let hover: HTMLElement | null = null;
    const compatible = () => this.body.querySelectorAll<HTMLElement>(`[data-spare="${worn}"]`);
    const swap = (cell: HTMLElement) => {
      if (worn) {
        const spare = cell.dataset.spare === worn ? cell : cell.matches('.cell') ? compatible()[0] : null;
        if (!spare) { this.h.toast(t(compatible().length ? 'swapTool' : 'needSpare')); return; }
        const key = this.h.profile().equipped[worn];
        this.saveSlots(cell.parentElement!, [spare.dataset.id!, 'tool:' + key, Array.from(cell.parentElement!.children).indexOf(cell)]);
        void this.act('equip', { key: spare.dataset.tool });
      } else if (cell !== b && b.parentElement === cell.parentElement) {
        const grid = b.parentElement!, anchor = document.createComment('');
        b.replaceWith(anchor); cell.replaceWith(b); anchor.replaceWith(cell);
        this.saveSlots(grid);
        this.h.sound.click();
      }
    };
    let from: { x: number; y: number; id: number } | null = null, ghost: HTMLElement | null = null, floor: HTMLElement | null = null, moved = false;
    const goal = () => (slot ? this.body.querySelector<HTMLElement>(`[data-slot="${slot}"]`) ?? null : null);
    const inside = (n: Element | null | undefined, e: PointerEvent, m = 0) => { const r = n?.getBoundingClientRect(); return !!r && e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m; };
    const over = (e: PointerEvent) => inside(goal(), e, 14), out = (e: PointerEvent) => !!floor && (inside(floor, e) || !inside(this.root.querySelector('.panel'), e));
    let scroll = 0, pointerY = 0;
    const autoScroll = () => {
      const view = b.closest<HTMLElement>('.view');
      if (!view || !ghost || !view.isConnected) return;
      const r = view.getBoundingClientRect();
      if (pointerY < r.top + 34) view.scrollTop -= 8;
      if (pointerY > r.bottom - 34) view.scrollTop += 8;
      scroll = requestAnimationFrame(autoScroll);
    };
    const end = () => {
      cancelAnimationFrame(scroll);
      hover?.classList.remove('dropHere'); hover = null;
      compatible().forEach(x => x.classList.remove('want'));
      removeEventListener('blur', end);
      from = null; ghost?.remove(); floor?.remove(); ghost = floor = null; goal()?.classList.remove('want', 'onto');
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
    };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      pointerY = e.clientY;
      if (!ghost) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
        moved = true; ghost = el('div', { class: 'ghost' }, icon(pic)); goal()?.classList.add('want');
        // in gara non si getta nulla
        if (worn) {
          compatible().forEach(x => x.classList.add('want'));
          this.root.append((floor = el('div', { class: 'tossTo' }, t(compatible().length ? 'swapTool' : 'needSpare'))));
        } else if (!('quest' in what) && !this.h.match()) this.root.append((floor = el('div', { class: 'tossTo' }, t(marker ? 'marker' : 'toss'))));
        this.root.append(ghost); scroll = requestAnimationFrame(autoScroll);
      }
      ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
      hover?.classList.remove('dropHere');
      hover = target(e) ?? null;
      if (!worn || hover?.dataset.spare === worn || (hover?.matches('.cell') && compatible().length)) hover?.classList.add('dropHere');
      goal()?.classList.toggle('onto', over(e)); floor?.classList.toggle('onto', !worn && !hover && !over(e) && out(e));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== from?.id) return;
      const cell = ghost && target(e), on = !!ghost && over(e), down = !!ghost && !on && out(e); end();
      if (!b.isConnected || this.current !== 'inventory') return;
      if (cell) swap(cell);
      else if ('worn' in what || 'quest' in what) return;
      else if ('marker' in what) {
        if (down && !this.h.match()) {
          const panel = this.body;
          void this.h.act('plant', this.h.markerTarget()).then(r => {
            if (r.ok && this.body === panel && this.current === 'inventory') this.close();
          });
        }
      } else if (on && wear) { this.h.sound.click(); void wear(); } else if (down) void this.toss(what);
      setTimeout(() => { moved = false; });
    };
    const cancel = (e: PointerEvent) => { if (e.pointerId === from?.id) end(); };
    b.classList.add('grab');
    // il trascinamento delle immagini del browser interrompeva quello del gioco
    b.addEventListener('dragstart', (e) => e.preventDefault());
    b.addEventListener('pointerdown', (e) => {
      if (e.button || from || !e.isPrimary) return;
      addEventListener('blur', end);
      from = { x: e.clientX, y: e.clientY, id: e.pointerId }; moved = false;
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
    });
    // il rilascio dopo un trascinamento non vale come clic
    b.addEventListener('click', (e) => { if (moved) { moved = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    return b;
  }
  /** scheda aperta nello zaino e nel Magazzino */
  private kind: 'gear' | 'finds' | 'quest' = 'gear';
  /** reperto dello zaino di cui si legge la scheda */
  private picked = '';
  private kinds(gear: number, finds: number): HTMLElement {
    return this.tabs([['gear', `${t('equipment')} · ${gear}`], ['finds', `${t('finds')} · ${finds}`], ['quest', `${t('questItems')} · ${this.myMaps().length}`]], this.kind, (v) => { this.kind = v; });
  }
  private myMaps() { return this.h.maps().filter((m) => m.mine); }

  /** Nome su una riga sola: rimpicciolisce per starci e il potenziamento si legge sempre. */
  private fit(label: string, ...before: Node[]): HTMLElement {
    const [, text, plus] = /^(.*?)( \+\d+)?$/.exec(label)!;
    return el('b', { class: 'fit', style: `--n:${label.length + before.length * 2}` }, ...before, el('span', {}, text), plus && el('i', {}, plus.trim()));
  }
  private tile(pic: string, rare: Rarity, label: string, serial: string, action: string, go: () => unknown, o: { disabled?: boolean; on?: boolean } = {}): HTMLElement {
    const b = button(el('span', {}, icon(pic, 'pic s'), this.fit(label), el('small', {}, serial), action && el('strong', {}, action)),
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
    return this.myMaps().map((m) => {
      const tile = this.tile(PINS.map, 'rare', t('yourMap', { n: m.step + 1 }), m.serial, t('seeMap'), () => this.open('map'));
      return this.current === 'inventory' ? this.draggable(tile, PINS.map, { quest: m.serial }) : tile;
    });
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
      const items = (carts: boolean) => this.byRarity(((stored ? stock.data : bag.data) as BagItem[]).filter((i) => isCaddy(i.type) === carts)).map((i) => this.tile(findArt(i.type,i.serial), findType(i.type).rarity, itemLabel(i.type,i.serial), i.serial, label, () => this.act('transfer', { item: i.id, to }), { disabled }));
      return this.grid(this.kind === 'gear' ? [...this.spare(p, stored).map((x) => this.tile(gearIcon(x.key), toolRarity(x.key), x.label, p.serials?.[x.key], label, () => this.act('transfer', { tool: x.key, to }), { disabled })), ...items(true)] : items(false), 12);
    };
    const carts = [...bag.data, ...stock.data].filter((i: BagItem) => isCaddy(i.type)).length;
    return [this.kinds(this.spare(p, false).length + this.spare(p, true).length + carts, bag.data.length + stock.data.length - carts),
      el('div', { class: 'storage' }, el('section', {}, this.bagTitle(p), side(false)),
        el('section', {}, el('h3', {}, `${t('warehouse')} · ${stock.data.length + p.storedTools.length}`), side(true)))];
  }

  private note: HTMLElement | null = null;
  private toolOf(slot: ToolSlot, key: string): Tool { return TOOLS[slot].find((o) => o.key === key) as Tool; }
  /** Scheda di uno strumento; se non è quello in uso, accanto a ogni valore c'è la differenza. */
  private sheet(slot: ToolSlot, key: string): HTMLElement {
    const p = this.h.profile(), x = this.toolOf(slot, key), used = p.equipped[slot], own = traits(x, p.upgrades[key] ?? 0), ref = key === used ? null : traits(this.toolOf(slot, used), p.upgrades[used] ?? 0);
    return el('article', { class: `sheet b-${toolRarity(key)}` }, icon(gearIcon(key), 'pic'), el('div', {},
      el('div', { class: 'line' }, el('b', {}, `${name(x.name)} +${p.upgrades[key] ?? 0}`), rarity(toolRarity(key)), !ref && el('small', { class: 'worn' }, t('inUse'))),
      ...own.map((r, i) => {
        const d = ref ? (r.raw - ref[i].raw) * (r.less ? -1 : 1) : 0, sign = Math.abs(d) < 1e-6 ? 0 : Math.sign(d);
        return el('div', { class: 'spec' }, el('span', {}, r.label), el('i', { class: 'gauge' }, el('i', { style: `width:${r.fill * 100}%` }), ref && el('u', { style: `left:${ref[i].fill * 100}%` })), el('b', { class: sign > 0 ? 'good' : sign < 0 ? 'bad' : '' }, sign > 0 ? '▲ ' : sign < 0 ? '▼ ' : '', r.value));
      })));
  }
  /** Passando sopra a un oggetto la sua scheda compare in fondo, sempre allo stesso posto. */
  private hovers(b: HTMLElement, make: () => HTMLElement): HTMLElement {
    const show = () => this.note?.replaceChildren(make());
    b.addEventListener('pointerenter', show); b.addEventListener('focus', show); return b;
  }

  /** Riquadro col personaggio: si trascina per girarlo. */
  private mirror(...inside: Node[]): HTMLElement {
    const stage = el('div', { class: 'mirror', on: {
      pointerdown: (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('button, .grab')) stage.setPointerCapture(e.pointerId); },
      pointermove: (e: PointerEvent) => { if (stage.hasPointerCapture(e.pointerId)) this.h.turn(e.movementX); },
      wheel: (e: WheelEvent) => { e.preventDefault(); this.h.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004)); },
    } }, ...inside, el('div', { class: 'lens' }, button('+', () => this.h.zoom(1.2), { title: t('zoomIn'), 'aria-label': t('zoomIn') }), button('−', () => this.h.zoom(1 / 1.2), { title: t('zoomOut'), 'aria-label': t('zoomOut') })));
    return (this.stage = stage);
  }
  /** Camerino: a sinistra il personaggio con ciò che prova, a destra gli abiti. */
  private fitting(): Node[] {
    const nodes = this.tailor.nodes();
    return this.h.profile().serials ? [this.mirror(), el('div', { class: 'packing' }, ...nodes)] : nodes;
  }

  private async inventory(): Promise<Node[]> {
    const p = this.h.profile();
    const worn = (slot: ToolSlot, at: string) => {
      const x = this.toolOf(slot, p.equipped[slot]);
      const tile = el('div', { class: `slot ${at} b-${toolRarity(x.key)}`, 'data-slot': slot }, el('b', { class: 'tag' }, t(slot)), icon(gearIcon(x.key)),
        this.fit(`${name(x.name)} +${p.upgrades[x.key] ?? 0}`, el('i', { class: 'dot', style: `background:${x.color}` })), el('small', { class: 'dim' }, p.serials?.[x.key]));
      return this.hovers(this.draggable(tile, gearIcon(x.key), { worn: slot }), () => this.sheet(slot, x.key));
    };
    const stage = this.mirror(
      worn('detector', 'tl'), worn('digger', 'tr'), worn('pinpointer', 'bl'), worn('magnet', 'ml'),
      el('div', { class: 'br' },
        el('div', { class: 'slot' }, el('b', { class: 'tag' }, t('torch')), icon(gearIcon('torch')), bar(t('battery'), p.charge, `${Math.ceil(p.charge * 100)}%`), el('span', { class: 'spares' }, `${t('batteries')}: ${p.batteries}`), p.charge <= 0 && p.batteries > 0 && button(t('change'), () => void this.act('battery'), { class: 'small' }))));
    const body = await this.belongings();
    return [stage, el('div', { class: 'packing' }, el('div', { class: 'view' }, ...body), this.note)];
  }

  private async profile(): Promise<Node[]> {
    const p = this.h.profile(), lv = levelOf(p.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1);
    return [
      el('section', { class: 'who' }, el('div', { class: 'line' }, el('h3', {}, p.name), p.club && el('b', { class: 'clubTag' }, `[${p.club.name}]`), el('div', { class: 'purse' }, money(p.money), el('span', {}, el('b', {}, num(p.points)), ` ${t('points').toLowerCase()}`))),
        this.ranks(),
        bar(`${t('level')} ${lv}`, (p.xp - a) / (b - a), `${num(p.xp)} / ${num(b)} XP`)),
      ...(p.career ? [career(this.frame)] : []),
      el('div', { class: 'view' }, ...await this.numbers()),
    ];
  }

  /** Zaino: strumenti di riserva, reperti, mappe. */
  private async belongings(): Promise<Node[]> {
    const p = this.h.profile(), used = p.bagUsed ?? 0, all = this.byRarity(((await this.h.net.request('bag')).data ?? []) as BagItem[]), carts = all.filter((i) => isCaddy(i.type)), bag = all.filter((i) => !isCaddy(i.type)), spare = this.spare(p, false), sel = bag.find((i) => i.id === this.picked);
    const relic = (i: BagItem) => this.card(i.type, i.serial, el('div', { class: 'line' }, money(findType(i.type).value), el('small', { class: 'dim' }, i.serial), !this.h.match() && button(t('toss'), () => this.toss({ item: i.id }), { class: 'small' })));
    this.note = el('div', { class: 'note' }, this.kind === 'finds' ? (sel ?? bag[0]) && relic(sel ?? bag[0]) : this.kind === 'gear' && this.sheet('detector', p.equipped.detector));
    const tiles = this.kind === 'gear' ? spare.map((x) => {
      const wear = () => {
        const grid = tile.parentElement!;
        this.saveSlots(grid, [tile.dataset.id!, 'tool:' + p.equipped[x.slot], Array.from(grid.children).indexOf(tile)]);
        return this.act('equip', { key: x.key });
      };
      const a = traits(this.toolOf(x.slot, x.key), p.upgrades[x.key] ?? 0), w = traits(this.toolOf(x.slot, p.equipped[x.slot]), p.upgrades[p.equipped[x.slot]] ?? 0);
      const better = a.reduce((n, r, i) => n + Math.sign(Math.round((r.raw - w[i].raw) * (r.less ? -1 : 1) * 1e6)), 0), tile = this.tile(gearIcon(x.key), toolRarity(x.key), x.label, p.serials?.[x.key], t('equip'), wear);
      if (better) tile.append(el('i', { class: `trend ${better > 0 ? 'good' : 'bad'}` }, better > 0 ? '▲' : '▼'));
      return this.hovers(this.draggable(tile, gearIcon(x.key), { tool: x.key }, x.slot, wear), () => this.sheet(x.slot, x.key));
    }).concat(carts.map((i) => {
      // il proprio caddy si chiama anche da qui
      const out = this.h.fleet().some((c) => c.item === i.id);
      return this.hovers(this.draggable(this.tile(findArt(i.type), 'exceptional', itemLabel(i.type, i.serial), i.serial, t(out ? 'awayIt' : 'callIt'), async () => { if ((await this.act('callCaddy', { item: i.id })).ok) this.close(); }, { on: out }), findArt(i.type), { item: i.id }), () => relic(i));
    }), p.markers > 0 ? [this.draggable(el('div', { class: 'stockTile b-common', title: t('spareN', { n: p.markers }) }, el('span', {}, icon(gearIcon('marker'), 'pic s'), this.fit(t('markers')), el('small', {}, `×${p.markers}`))), gearIcon('marker'), { marker: true })] : []) : this.kind === 'quest' ? this.mapTiles()
      : bag.map((i) => this.hovers(this.draggable(this.tile(findArt(i.type, i.serial), findType(i.type).rarity, itemLabel(i.type,i.serial), i.serial, '', () => { this.picked = this.picked === i.id ? '' : i.id; return this.render(); }, { on: this.picked === i.id }), findArt(i.type, i.serial), { item: i.id }), () => relic(i)));
    return [this.kinds(spare.length + carts.length + Number(p.markers > 0), bag.length), el('div', { class: used >= BAG_CAPACITY ? 'load full' : 'load' }, bar(t('bag'), used / BAG_CAPACITY, `${used}/${BAG_CAPACITY}`), p.reserved > 0 && el('small', { class: 'dim' }, t('reservedSlots', { n: p.reserved }))), this.arrange(tiles)];
  }

  /** Statistiche: carriera, ritrovamenti per rarità, sfide e valori veri dell'equipaggiamento. */
  private async numbers(): Promise<Node[]> {
    const p = this.h.profile(), r = await this.h.net.request('stats');
    if (!r.ok) return [el('p', { class: 'lead' }, t('restartServer'))];
    const d = r.data as LifeStats, c = d.count, box = (label: string, value: Node | string) => el('div', { class: 'fact' }, el('b', {}, value), el('small', {}, label));
    const share: Record<Exclude<Rarity, 'lore'>, number> = { junk: c.junk, common: c.good - c.uncommon - c.rare - c.exceptional - c.unique, uncommon: c.uncommon, rare: c.rare, exceptional: c.exceptional, unique: c.unique }, most = Math.max(1, ...Object.values(share));
    return [
      el('h3', {}, t('career'), el('small', { class: 'dim' }, t('st_since', { d: when(d.since) }))),
      el('div', { class: 'facts' }, box(t('st_month'), d.rank ? `${d.rank}°` : '—'), box(t('st_holes'), num(d.holes)), box(t('st_types'), `${c.types}/${FINDS.filter((f) => f.rarity !== 'junk').length}`), box(t('st_value'), money(d.value)), box(t('st_earned'), money(c.earned)), box(t('st_deep'), num(c.deep)), box(t('st_night'), num(c.night)), box(t('st_quests'), num(c.quests)), box(t('st_treasures'), num(c.treasures))),
      el('h3', {}, t('findsBy'), el('small', { class: 'dim' }, num(c.good + c.junk))),
      el('div', { class: 'shares' }, ...(Object.keys(share) as (keyof typeof share)[]).map((k) => el('div', { class: `share b-${k}` }, icon(rarityArt(k), 'sample'), el('span', {}, t(`r_${k}`)), el('i', { class: 'gauge' }, el('i', { style: `width:${share[k] ? Math.max(3, (share[k] / most) * 100) : 0}%` })), el('b', {}, num(share[k]))))),
      ...(d.best ? [el('h3', {}, t('bestFind')), this.card(d.best.type, d.best.serial, el('small', { class: 'dim' }, `${d.best.serial} · ${when(d.best.at)}`))] : []),
      el('h3', {}, t('challenges')),
      el('div', { class: 'facts' }, ...(['r1', 'r5'] as Ranked[]).map((m) => { const s = p.ranks[m]; return el('div', { class: 'fact' }, el('b', {}, t(m === 'r1' ? 'm1' : 'm5'), ' ', rankChip(s.rank, s.rank ? '' : `${s.games}/${PLACEMENT}`)), el('small', {}, t('tally', { w: s.wins, l: s.losses, d: s.draws })), s.games > 0 && el('small', {}, t('st_wins', { n: Math.round((s.wins / s.games) * 100) }))); }), box(t('st_wars'), num(c.warWon))),
      el('h3', {}, t('yourGear')), ...(Object.keys(TOOLS) as ToolSlot[]).map((s) => this.sheet(s, p.equipped[s])),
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
    return el('article', { class: `card b-${f.rarity}` }, icon(findArt(key,serial), 'pic xl'), el('div', {}, el('b', {}, itemLabel(key,serial)), rarity(f.rarity), marks.has(serial)&&el('p',{},describe(marks.get(serial)!)), el('p',{class:'line'},name(grades[finish(key,serial).grade]),hue(key,serial)), el('p', {}, name(f.story)), ...extra));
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
      !mine && el('div', { class: 'row' }, select(t('allPlayers'), f.player, people.map((x) => [x, x]), (v) => { f.player = v; }), select(t('allRarities'), f.rarity, RARITIES.slice(1).filter((r) => r !== 'lore').map((r) => [r, t(`r_${r}`)]), (v) => { f.rarity = v; })),
      shown.length ? el('ul', { class: 'list' }, ...shown.map((x) => el('li', {}, pic(x.type,x.serial), el('div', {}, el('b', {}, itemLabel(x.type,x.serial)), el('small', { class: 'dim' }, ' ' + x.serial), rarity(findType(x.type).rarity), hue(x.type, x.serial)), el('span', { class: 'dim' }, mine ? t(WHERE[x.place]) : x.player), el('time', {}, when(x.at))))) : el('p', { class: 'empty' }, t('noFinds')),
    ].filter(Boolean) as Node[];
  }

  private tabs<T extends string>(items: [T, string][], now: T, pick: (v: T) => void): HTMLElement {
    return el('div', { class: 'tabs' }, ...items.map(([v, label]) => button(label, () => { pick(v); this.body.scrollTop = 0; void this.render(); }, { 'aria-pressed': v === now ? 'true' : 'false' })));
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

  private book = { type: 'unique', show: 'all' as 'all' | 'found' | 'left', page: 0, open: '' };
  /** Catalogo del mese: a sinistra i tipi, con i pezzi unici sotto una voce sola, a destra ogni pezzo per conto suo. */
  private async ledger(): Promise<Node[]> {
    const k = this.book, [sum, items] = await Promise.all([this.h.net.request('ledger'), this.h.net.request('ledgerItems', { type: k.type, page: k.page, show: k.show })]);
    const d = sum.data as { month: string; types: { type: string; total: number; left: number }[] }, p = items.data as LedgerPage | undefined;
    if (!p) return [el('p', { class: 'lead' }, t('restartServer'))];
    const total = d.types.reduce((a, x) => a + x.total, 0), left = d.types.reduce((a, x) => a + x.left, 0), order = FINDS.filter((x) => x.rarity !== 'unique').sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity)), f = k.type === 'unique' ? null : findType(k.type), rare = f?.rarity ?? 'unique', solo = d.types.filter((x) => findType(x.type).rarity === 'unique');
    const entry = (key: string, art: string, label: string, r: Rarity, n: number, m: number) => button(el('span', {}, icon(art, 'pic s'), el('b', {}, label), el('small', {}, t('leftOf', { n: num(n), m: num(m) }))), go({ type: key }), { class: `bookType b-${r}`, 'aria-pressed': key === k.type ? 'true' : 'false' });
    const go = (o: Partial<Panels['book']>) => () => { Object.assign(k, { page: 0, open: '' }, o); void this.render(); };
    const row = p.rows.find((r) => r.serial === k.open && r.by !== undefined);
    const spot = (span: number) => { const c = el('canvas', { width: 420, height: 420, class: 'spot', role: 'img', 'aria-label': t(span ? 'mapNear' : 'mapAll') }); drawSpot(c, this.h.world(), row!.x!, row!.z!, span); return c; };
    return [el('p', { class: 'lead' }, t('ledgerIntro', { n: num(total), k: num(left), m: monthName(d.month) })),
      el('div', { class: 'book' },
        el('nav', { class: 'bookTypes', 'aria-label': t('ledger') }, entry('unique', findArt('three-swallows'), t('uniquePieces'), 'unique', solo.reduce((a, x) => a + x.left, 0), solo.reduce((a, x) => a + x.total, 0)), ...order.map((x) => { const n = d.types.find((q) => q.type === x.key); return entry(x.key, findArt(x.key), name(x.name), x.rarity, n?.left ?? 0, n?.total ?? 0); })),
        el('section', {},
          el('div', { class: 'line' }, el('h3', {}, f ? name(f.name) : t('uniquePieces')), rarity(rare), this.tabs([['all', t('ledgerAll')], ['found', t('ledgerFound')], ['left', t('ledgerLeft')]], k.show, (v) => { Object.assign(k, { show: v, page: 0, open: '' }); })),
          row && el('article', { class: `bookFound b-${rare}` }, el('div', {}, el('b', {}, `${name(findType(row.type).name)} ${row.serial}`), hue(row.type, row.serial), el('p', {}, t('foundLine', { n: row.by || '?', d: row.at ? when(row.at) : '?' })), button(t('close'), go({ page: k.page }), { class: 'small' })), spot(90), spot(0)),
          p.rows.length ? el('div', { class: 'bookGrid' }, ...p.rows.map((r) => (r.by !== undefined
            ? button(el('span', {}, icon(findArt(r.type, r.serial), 'pic s'), !f && el('b', {}, name(findType(r.type).name)), el('small', {}, r.serial), el('strong', {}, r.by || '?')), go({ page: k.page, open: r.serial === k.open ? '' : r.serial }), { class: `bookItem got b-${rare}`, title: t('foundLine', { n: r.by || '?', d: r.at ? when(r.at) : '?' }), 'aria-pressed': r.serial === k.open ? 'true' : 'false' })
            : el('div', { class: 'bookItem' }, icon(findArt(r.type, r.serial), 'pic s'), !f && el('b', {}, name(findType(r.type).name)), el('small', {}, r.serial), el('span', { class: 'dim' }, t('stillBuried')))))) : el('p', { class: 'empty' }, t(k.show === 'found' ? 'noneFound' : 'noneLeft')),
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

  /** la prossima apertura mostra tutta la mappa, per cercare i cerchi delle mappe del tesoro */
  private wide = false;
  /** Carta con lo zoom di sempre: rotella o pizzico verso il puntatore, trascinamento, pulsanti + e −. */
  private map(): Node[] {
    const S = 960, c = el('canvas', { width: S, height: S, class: 'map', role: 'img', 'aria-label': t('map') }), w = this.h.world(), me = this.h.me();
    const pin=questPin(()=>this.open('quests')), view: View = { x: me.x, z: me.z, span: w.arena || this.wide ? w.half : 150 }; this.wide = false; hold(w, view);
    const draw = () => drawMap(c, this.h, view, false, pin);
    ticking(c, draw, 700);
    let busy = false, moved = false;
    const step = () => {
      const work = c.isConnected ? refine(w, view, S) : 'idle';
      if (moved || work === 'new') { moved = false; draw(); }
      busy = work !== 'idle'; if (busy) requestAnimationFrame(step);
    };
    const change = () => { hold(w, view); moved = true; if (!busy) { busy = true; requestAnimationFrame(step); } };
    /** punto della carta sotto il puntatore, da -1 a 1 */
    const spot = (e: { clientX: number; clientY: number }): [number, number] => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]; };
    const zoom = (k: number, [a, b]: [number, number] = [0, 0]) => { const from = view.span; view.span *= k; const span = Math.max(28, Math.min(w.half, view.span)); view.span = span; view.x += a * (from - span); view.z += b * (from - span); change(); };
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? 0.01 : 0.0022)), spot(e)); }, { passive: false });
    c.addEventListener('dblclick', (e) => zoom(0.5, spot(e)));
    const fingers = new Map<number, [number, number]>();
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, spot(e)); });
    c.addEventListener('pointermove', (e) => {
      const was = fingers.get(e.pointerId); if (!was) return;
      const now = spot(e), other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], n = fingers.size > 1 ? 2 : 1; fingers.set(e.pointerId, now);
      view.x -= ((now[0] - was[0]) * view.span) / n; view.z -= ((now[1] - was[1]) * view.span) / n;
      if (other) zoom(Math.hypot(was[0] - other[0], was[1] - other[1]) / Math.max(0.02, Math.hypot(now[0] - other[0], now[1] - other[1])), [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]); else change();
    });
    for (const k of ['pointerup', 'pointercancel'] as const) c.addEventListener(k, (e) => fingers.delete(e.pointerId));
    change();
    const left = this.h.left();
    return [el('div', { class: 'atlas' },
      el('div', { class: 'mapbox' }, c, pin, el('div', { class: 'zoomer' }, button('+', () => zoom(0.62), { title: t('zoomIn'), 'aria-label': t('zoomIn') }), button('−', () => zoom(1 / 0.62), { title: t('zoomOut'), 'aria-label': t('zoomOut') }))),
      el('aside', { class: 'mapside' },
        !w.arena && mapLegend(),
        ...(left.length ? [el('b', {}, t('leftHere')), leftLegend(left)] : [])),
    )];
  }

  private settings(): Node[] {
    const s = this.h.settings, save = () => this.h.saveSettings(), acc = this.h.account, touching = document.body.classList.contains('touching');
    return [
      el('section', { class: 'who' }, el('h3', {}, t('account')), acc.user ? el('p', {}, t('signedAs', { n: acc.user })) : el('p', {}, t(acc.available ? 'guestNote' : 'accountOff')), acc.available && button(t(acc.user ? 'manageAccount' : 'signIn'), () => acc.open(), { class: 'small' }), button(t('changeCharacter'), () => this.h.changeCharacter(), { class: 'small' })),
      slider(t('volume'), 0, 1, 0.05, s.volume, (v) => `${Math.round(v * 100)}%`, (v) => { s.volume = v; save(); }),
      slider(t('sensitivity'), 0.3, 2, 0.1, s.sensitivity, (v) => v.toFixed(1), (v) => { s.sensitivity = v; save(); }),
      choice<'it' | 'en'>(t('language'), [['it', 'Italiano'], ['en', 'English']], getLang(), (l) => { this.h.setLanguage(l); this.open('settings'); }),
      choice<Quality>(t('quality'), [['low', t('low')], ['medium', t('medium')], ['high', t('high')]], s.quality, (v) => { s.quality = v; save(); }),
      choice(t('softFlash'), [[false, t('off')], [true, t('on')]], s.softFlash, (v) => { s.softFlash = v; save(); }),
      el('h3', {}, t('controls')), el('dl', { class: 'keys' }, ...t(touching ? 'touchKeys' : 'keys').split(';').flatMap((k) => { const [a, b] = k.split('|'); return [el('dt', {}, el('kbd', {}, a)), el('dd', {}, b)]; })),
    ];
  }
}
