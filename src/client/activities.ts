// Schermate di collezione, missioni, mappe del tesoro, aste e scambi.
import { Archive } from './archive';
import { lang,label,marks } from './engraving';
import { Community, tutorial } from './community';
import { nowSection, pastSection } from './hallPanel';
import type { HallView } from '../shared/hall';
import { ARCH, WING } from '../shared/world';
import { BAG_CAPACITY, findType, isCaddy, museumPay, RARITIES } from '../shared/catalog';
import type { BagItem, Clue, Counts, MarketView, MuseumRow, MuseumView, OfferView, QuestsView, QuestView, TreasureView } from '../shared/protocol';
import { QUEST } from '../shared/quests';
import { ICONS } from './art';
import { hue, bar, countdown, money, pic, rarity, when } from './bits';
import { button, el, icon, sureButton } from './dom';
import { choice } from './guide';
import { name, t } from './i18n';
import type { Reply } from './net';
import type { Host } from './panels';

/** Ciò che queste schermate chiedono al riquadro che le contiene. */
export interface Frame {
  h: Host;
  act(op: string, args?: Record<string, unknown>): Promise<Reply>;
  redraw(): void;
  tabs<T extends string>(items: [T, string][], now: T, pick: (v: T) => void): HTMLElement;
  openMap(): void;
}
const tidy = (l: (Node | false | null | undefined)[]): Node[] => l.filter(Boolean) as Node[];
const byRarity = (a: string, b: string): number => RARITIES.indexOf(findType(b).rarity) - RARITIES.indexOf(findType(a).rarity) || findType(b).value - findType(a).value;
const grouped = (l: { id: string; type: string }[]): [string, string[]][] => {
  const m = new Map<string, string[]>();
  for (const i of l) { const g = m.get(i.type); if (g) g.push(i.id); else m.set(i.type, [i.id]); }
  return [...m].sort(([a], [b]) => byRarity(a, b));
};
/** Indizio di una mappa, in parole. */
export function clueText(c: Clue): string {
  return [t('clueWay', { d: t('dirs').split(';')[c.dir], n: c.dist }), c.site && t('clueSite', { n: t(c.site).toLowerCase() }), c.water && t('clueWater'), c.wood && t('clueWood'), c.red && t('clueRed')].filter(Boolean).join(' ');
}

export class Activities {
  readonly community: Community;
  readonly archive:Archive;
  constructor(private f: Frame) {this.community=new Community(f);this.archive=new Archive(f);}
  private get h(): Host { return this.f.h; }
  private async read<T>(op: string, args: Record<string, unknown> = {}): Promise<T | undefined> { const r = await this.h.net.request(op, args); return r.ok ? (r.data as T) : undefined; }
  private row(type: string, serial:string, ...right: (Node | false | null)[]): HTMLElement { const f = findType(type); return el('li', {}, pic(type,serial), el('div', {}, el('b', {}, label(type,serial)), rarity(f.rarity), hue(type, serial)), ...right); }

  // ------------------------------------------------------------ collezione

  private museumTab: 'now' | 'past' | 'mine' | 'others' = 'now';
  /** cronache di una season conclusa, aperte dalla sezione del passato */
  private reading = false;
  /** Si apre sulla sala in cui ci si trova. */
  enterMuseum(): void { const { x, z } = this.h.me(); this.museumTab = x > WING.x0 && z > WING.z0 && z < WING.z1 ? 'now' : Math.abs(z - ARCH.z) < 9 && this.h.at('museum') ? 'past' : 'now'; this.reading = false; }
  /** Apre la tavola di una replica nella sezione della sua season. */
  private leaf(month: string, n: number): void { this.reading = month !== this.h.month(); this.museumTab = this.reading ? 'past' : 'now'; this.archive.open(month, n); }
  private visiting: number | null = null;
  async museum(): Promise<Node[]> {
    const tabs = this.f.tabs([['now', t('seasonNow')], ['past', t('seasonPast')], ['mine', t('myMuseum')], ['others', t('otherMuseums')]], this.museumTab, (v) => { this.museumTab = v; this.visiting = null; this.reading = false; });
    if (this.museumTab === 'past' && this.reading) return [tabs, button(t('back'), () => { this.reading = false; this.f.redraw(); }, { class: 'small' }), ...(await this.archive.show(true))];
    if (this.museumTab === 'now' || this.museumTab === 'past') {
      const v = await this.read<HallView>('hall');
      if (!v) return [tabs];
      if (this.museumTab === 'past') return [tabs, ...pastSection(v, (month) => { this.reading = true; this.archive.open(month, 0); })];
      this.archive.turnTo(v.now.month);
      return [tabs, ...nowSection(v, () => this.h.now()), ...(await this.archive.show(true))];
    }
    if (this.museumTab === 'others' && this.visiting === null) {
      const rows = ((await this.read<MuseumRow[]>('museums')) ?? []).filter((r) => !r.me);
      return [tabs, rows.length ? el('ul', { class: 'list' }, ...rows.map((r) => el('li', {}, el('div', {}, el('b', {}, r.name), r.club && el('span', { class: 'dim' }, ` [${r.club}]`)),
        el('span', { class: 'dim' }, t('museumRow', { p: r.pieces })), button(t('visit'), () => { this.visiting = r.id; this.f.redraw(); }, { class: 'small' })))) : el('p', { class: 'empty' }, t('noMuseums'))];
    }
    const v = await this.read<MuseumView>('museum', this.museumTab === 'others' ? { player: this.visiting } : {});
    if (!v) return [tabs, el('p', { class: 'empty' }, t('noMuseums'))];
    const copies=await this.read<{month:string;n:number}[]>('replicas',{player:v.id})??[];
    const bag = v.mine ? ((await this.read<BagItem[]>('bag')) ?? []).filter((i) => !isCaddy(i.type)) : [];
    const pay = (type: string) => museumPay(type) > 0 && el('b', { class: 'pay' }, money(museumPay(type)), t('perHour')), rate = v.items.reduce((n, i) => n + museumPay(i.type), 0);
    const show = (items: string[]) => void this.f.act('museumShow', { items });
    const full = this.h.profile().bagUsed >= BAG_CAPACITY;
    return tidy([
      tabs,
      !v.mine && el('div', { class: 'row' }, button(t('back'), () => { this.visiting = null; this.f.redraw(); }, { class: 'small' }), el('b', { class: 'big' }, t('museumOf', { n: v.name })), v.club && el('span', { class: 'dim' }, `[${v.club}]`)),
      v.mine && el('p', { class: 'dim' }, t('publicDisplay')),
      copies.length?el('div',{class:'row'},lang('Repliche','Replicas'),...copies.map(c=>button(c.month+' · '+c.n,()=>this.leaf(c.month,c.n),{class:'small'}))):null,
      el('h3', {}, `${t('onShow')} (${v.items.length})`, v.mine && rate > 0 && el('b', { class: 'pay' }, money(rate), t('perHour'))),
      v.items.length ? el('ul', { class: 'list' }, ...v.items.map(i => this.row(i.type,i.serial,
        el('span', { class: 'dim', title: t('foundBy') }, [i.serial, i.by].filter(Boolean).join(' · ')), v.mine && pay(i.type),
        marks.has(i.serial)&&button(lang('Calco','Rubbing'),()=>{this.museumTab='now';this.archive.copy(i.serial)},{class:'small'}),
        v.mine && button(t(full ? 'bagFull' : 'takeBack'), () => void this.f.act('museumBack', { items: [i.id] }), { class: 'small', disabled: full })))) : el('p', { class: 'empty' }, t('emptyMuseum')),
      v.mine && el('h3', {}, `${t('bag')} (${bag.length})`),
      v.mine && (bag.length ? el('ul', { class: 'list' }, ...bag.map(i => this.row(i.type,i.serial, el('span', {}, i.serial), pay(i.type),
        button(t('exhibit'), () => show([i.id]), { class: 'small' })))) : el('p', { class: 'empty' }, t('emptyBag'))),
    ]);
  }

  // ------------------------------------------------------------ missioni e mappe

  private questTab: 'quests' | 'maps' | 'tutorial' = 'tutorial';
  async quests(): Promise<Node[]> {
    const maps = this.h.maps(), d = await this.read<QuestsView>('quests');
    const tabs = this.f.tabs([['tutorial', t('tutorial')],['quests', t('dailyTasks')], ['maps', `${t('treasureMaps')}${maps.length ? ` (${maps.length})` : ''}`]], this.questTab, (v) => { this.questTab = v; });
    if(this.questTab==='tutorial') return [tabs,tutorial(this.f)];
    if (this.questTab === 'maps') return [tabs, ...this.maps(maps)];
    if (!d) return [tabs];
    const now = () => this.h.now(), list = (l: QuestView[]) => el('div', { class: 'cards wide' }, ...l.map((v) => {
      const q = QUEST.get(v.key)!;
      return el('article', { class: `card quest ${v.done ? 'got' : ''}` }, el('div', {}, el('b', {}, name(q.text)), bar('', v.have / q.goal, `${v.have} / ${q.goal}`),
        v.done ? el('span', { class: 'done' }, icon(ICONS.check), t('completed')) : el('div', { class: 'line' }, money(q.coins), el('span', { class: 'dim' }, `+${q.xp} XP`))));
    }));
    return [tabs,
      el('h3', { class: 'split' }, t('today'), countdown(now, d.dayEnds, (x) => t('newIn', { t: x }))), list(d.day),
      el('h3', { class: 'split' }, t('thisWeek'), countdown(now, d.weekEnds, (x) => t('newIn', { t: x }))), list(d.week)];
  }
  private maps(maps: TreasureView[]): Node[] {
    const me = this.h.me(), p = this.h.profile();
    return tidy([
      maps.length ? el('div', { class: 'cards wide' }, ...maps.map((m) => {
        const d = Math.hypot(m.x - me.x, m.z - me.z);
        return el('article', { class: 'card treasure' }, el('div', {}, el('b', {}, m.mine ? t('yourMap', { n: m.step + 1 }) : t('clubMap', { p: m.owner, n: m.step + 1 })), el('small', {}, ' ' + m.serial), el('p', {}, clueText(m.clue)),
          el('p', { class: 'dim' }, m.step === 2 ? t('mapLast', { r: m.r }) : d <= m.r ? t('mapInside') : t('mapCircle', { d: Math.round(d - m.r), r: m.r })),
          el('div', { class: 'line' }, button(t('seeMap'), () => this.f.openMap(), { class: 'small primary' }),
            m.shared && m.mine && el('span', { class: 'done' }, icon(ICONS.check), t('sharedClub')),
            m.mine && !m.shared && (p.club ? button(t('shareClub'), () => void this.f.act('mapShare', { map: m.id }), { class: 'small' }) : el('span', { class: 'dim' }, t('shareNeedsClub'))),
            m.mine && sureButton(t('dropMap'), t('sure'), () => void this.f.act('mapDrop', { map: m.id }), { class: 'small' }))));
      })) : el('p', { class: 'empty' }, t('noMaps'))]);
  }
  // ------------------------------------------------------------ aste e scambi

  marketTab: 'auctions' | 'sell' | 'trade' | 'offers' = 'auctions';
  private bids = new Map<number, string>();
  private lot = { id: '', min: '', buyout: '', minutes: 60 };
  private deal = { to: 0, give: {} as Counts, want: {} as Counts, pay: '', ask: '' };
  async market(): Promise<Node[]> {
    const m = await this.read<MarketView>('market'), waiting = m?.offers.filter((o) => !o.mine).length ?? 0;
    const tabs = this.f.tabs([['auctions', t('auctions')], ['sell', t('auctionSell')], ['trade', t('trade')], ['offers', `${t('offers')}${waiting ? ` (${waiting})` : ''}`]], this.marketTab, (v) => { this.marketTab = v; });
    if (!m) return [tabs];
    const purse = el('p', { class: 'purse' }, t('money'), ': ', money(this.h.profile().money));
    if (this.marketTab === 'sell') return [tabs, ...(await this.sell(m))];
    if (this.marketTab === 'trade') return [tabs, purse, ...(await this.trade())];
    if (this.marketTab === 'offers') return [tabs, purse, ...this.offers(m.offers)];
    return [tabs, purse, el('p', { class: 'dim' }, t('auctionIntro')), ...this.auctions(m)];
  }
  /** Il listino cambia di continuo: non si ridisegna mentre si compila un modulo. */
  get live(): boolean { return (this.marketTab === 'auctions' || this.marketTab === 'offers') && !['INPUT', 'SELECT'].includes(document.activeElement?.tagName ?? ''); }

  private number(key: string, label: string, value: string, on: (v: string) => void, least = 1): HTMLInputElement {
    const i = el('input', { name: key, type: 'number', min: least, max: 1_000_000, step: 1, inputmode: 'numeric', 'aria-label': label, placeholder: label });
    i.value = value;
    i.addEventListener('input', () => on(i.value));
    return i;
  }
  private auctions(m: MarketView): Node[] {
    const bid = async (id: number, amount: number) => { const r = await this.f.act('bid', { auction: id, amount }); if (r.ok) { this.bids.delete(id); this.h.sound.coins(); } };
    return tidy([
      m.auctions.length ? el('ul', { class: 'list lots' }, ...m.auctions.map((a) => {
        const field = this.number(`bid-${a.id}`, t('bidFrom', { n: a.next }), this.bids.get(a.id) ?? String(a.next), (v) => this.bids.set(a.id, v), a.next);
        // un'offerta scritta prima di un rilancio altrui sale al nuovo minimo
        if (Number(field.value) < a.next) field.value = String(a.next);
        return this.row(a.type,a.serial, el('div', { class: 'lot' }, el('span', { class: 'dim' }, `${a.serial} · ${a.mine ? t('yourLot') : a.seller} · `, countdown(() => this.h.now(), a.endsAt)),
          el('span', {}, a.bid === null ? t('startsAt') : a.leading ? t('youLead') : `${a.bidder}: `, money(a.bid ?? a.next))),
          a.mine ? (a.bid === null ? button(t('withdrawLot'), () => void this.f.act('auctionOff', { auction: a.id }), { class: 'small' }) : null)
            : el('div', { class: 'line' }, !a.leading && field, !a.leading && button(t('bid'), () => void bid(a.id, Math.round(Number(field.value))), { class: 'small primary' }), a.buyout !== null && button(t('buyNow', { n: a.buyout }), () => void bid(a.id, a.buyout!), { class: 'small' })));
      })) : el('p', { class: 'empty' }, t('noAuctions')),
      m.history.length > 0 && el('h3', {}, t('auctionHistory')),
      m.history.length > 0 && el('ul', { class: 'list' }, ...m.history.map((x) => this.row(x.type,x.serial, el('span', { class: 'dim' }, x.serial, ' · ', t(`h_${x.kind}`)), x.kind !== 'unsold' && money(x.price), el('time', {}, when(x.at))))),
    ]);
  }
  private async sell(m: MarketView): Promise<Node[]> {
    const items = (await this.read<BagItem[]>('bag')) ?? [];
    const s = this.lot, picked = items.find(i=>i.id===s.id), open = m.auctions.filter((a) => a.mine).length;
    const pick = (type: string,id:string) => { s.id = id; s.min = String(findType(type).value); s.buyout = ''; this.f.redraw(); };
    const go = async () => {
      const r = await this.f.act('auction', { item: picked!.id, min: Math.round(Number(s.min)), buyout: s.buyout ? Math.round(Number(s.buyout)) : null, minutes: s.minutes });
      if (r.ok) { s.id = ''; this.marketTab = 'auctions'; this.h.toast(t('auctionOpen')); this.f.redraw(); }
    };
    return tidy([el('p', { class: 'lead' }, t('sellIntro', { n: open })),
      items.length ? el('div', { class: 'choice' }, ...items.map(({type,id,serial}) => el('button', { type: 'button', class: 'piece', 'aria-pressed': id === s.id ? 'true' : 'false', on: { click: () => pick(type,id) } }, pic(type,serial), `${name(findType(type).name)} · ${serial}`))) : el('p', { class: 'empty' }, t('emptyBag')),
      picked && el('div', { class: 'form lotform' }, el('b', {}, picked.serial), el('label', {}, t('minPrice'), this.number('lot-min', t('minPrice'), s.min, (v) => { s.min = v; })), el('label', {}, t('buyoutPrice'), this.number('lot-buy', t('optional'), s.buyout, (v) => { s.buyout = v; })),
        choice(t('duration'), [[10, t('min10')], [60, t('hour1')], [720, t('hour12')]], s.minutes, (v) => { s.minutes = v; }), el('p', { class: 'dim' }, t('shopValue'), ' ', money(findType(picked.type).value)), button(t('startAuction'), () => void go(), { class: 'primary' }))]);
  }
  private async trade(): Promise<Node[]> {
    const d = this.deal, people = (await this.read<{ id: number; name: string }[]>('traders')) ?? [];
    if (!people.some((p) => p.id === d.to)) { d.to = 0; d.want = {}; }
    const who: HTMLSelectElement = el('select', { 'aria-label': t('tradeWith'), on: { change: () => { d.to = Number(who.value); d.want = {}; this.f.redraw(); } } }, el('option', { value: 0 }, t('tradeWith')), ...people.map((p) => el('option', { value: p.id, selected: p.id === d.to }, p.name)));
    const head = [people.length ? el('div', { class: 'row gap' }, who) : el('p', { class: 'empty' }, t('nobodyHere'))];
    if (!d.to) return head;
    const mine = Object.fromEntries(grouped((await this.read<BagItem[]>('bag')) ?? []).map(([k, l]) => [k, l.length])), theirs = (await this.read<Counts>('bagOf', { player: d.to })) ?? {};
    const side = (title: string, all: Counts, want: Counts, coins: HTMLElement) => {
      const types = Object.keys(all).sort(byRarity);
      for (const k of Object.keys(want)) { const n = Math.min(want[k], all[k] ?? 0, 20); if (n) want[k] = n; else delete want[k]; }
      const step = (k: string, by: number) => { const n = (want[k] ?? 0) + by; if (n > 0) want[k] = n; else delete want[k]; this.f.redraw(); };
      return el('section', { class: 'side' }, el('h3', {}, title), types.length ? el('ul', { class: 'list' }, ...types.map((k) => el('li', {}, pic(k), el('div', {}, el('b', {}, name(findType(k).name)), el('small', { class: 'dim' }, ` ${t('ofN', { n: all[k] })}`)),
        el('span', { class: 'stepper' }, button('−', () => step(k, -1), { 'aria-label': t('less'), disabled: !want[k] }), el('b', {}, want[k] ?? 0), button('+', () => step(k, 1), { 'aria-label': t('more'), disabled: (want[k] ?? 0) >= Math.min(20, all[k]) || (!want[k] && Object.keys(want).length >= 6) }))))) : el('p', { class: 'empty' }, t('emptyBagShort')), coins);
    };
    const go = async () => {
      const r = await this.f.act('offer', { to: d.to, give: d.give, want: d.want, pay: Math.round(Number(d.pay || 0)), ask: Math.round(Number(d.ask || 0)) });
      if (r.ok) { this.deal = { to: 0, give: {}, want: {}, pay: '', ask: '' }; this.marketTab = 'offers'; this.h.toast(t('offerSent')); this.f.redraw(); }
    };
    return [...head, el('div', { class: 'pair' },
      side(t('youGive'), mine, d.give, el('label', {}, t('coinsAdd'), this.number('deal-pay', '0', d.pay, (v) => { d.pay = v; }, 0))), side(t('youGet'), theirs, d.want, el('label', {}, t('coinsAsk'), this.number('deal-ask', '0', d.ask, (v) => { d.ask = v; }, 0)))),
    el('div', { class: 'row gap' }, button(t('sendOffer'), () => void go(), { class: 'primary' }))];
  }
  private offers(list: OfferView[]): Node[] {
    const pile = (c: Counts, coins: number) => el('div', { class: 'need' }, ...Object.entries(c).map(([k, n]) => el('span', { title: name(findType(k).name) }, pic(k), `×${n}`)), coins > 0 && money(coins));
    const answer = async (o: OfferView, accept: boolean) => { const r = await this.f.act('offerAnswer', { offer: o.id, accept }); if (r.ok && accept) { this.h.sound.coins(); this.h.toast(t('tradeDone')); } };
    if (!list.length) return [el('p', { class: 'empty' }, t('noOffers'))];
    return [el('div', { class: 'cards wide' }, ...[...list].sort((a, b) => Number(a.mine) - Number(b.mine)).map((o) => el('article', { class: `card offer ${o.mine ? '' : 'mine'}` }, el('div', {}, el('b', {}, t(o.mine ? 'offerTo' : 'offerFrom', { n: o.name })), el('time', {}, ` ${when(o.at)}`),
      el('div', { class: 'swapline' }, el('div', {}, el('small', { class: 'dim' }, t('youGive')), pile(o.give, o.pay)), el('div', {}, el('small', { class: 'dim' }, t('youGet')), pile(o.get, o.earn))),
      el('div', { class: 'line' }, ...(o.mine ? [button(t('withdrawOffer'), () => void this.f.act('offerOff', { offer: o.id }), { class: 'small' })] : [button(t('accept'), () => void answer(o, true), { class: 'small primary' }), button(t('decline'), () => void answer(o, false), { class: 'small' })]))))))];
  }
}
