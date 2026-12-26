// Negozi del villaggio: l'emporio di Ottone e la sartoria. Ognuno ha il suo bottegaio, le sue schede e il conto sempre in vista.
import {
  ARMOURS, ARMOUR_SLOTS, isArmour, BAG_CAPACITY, BATTERY_MINUTES, BATTERY_PRICE, boosted, DETECTORS, DIGGERS, findType, isCaddy, MARKER_PRICE, MAGNETS, PINPOINTERS, RARITIES, toolRarity, WEAR, WEAR_BY_KEY, WEAR_COLORS, isSpot, STICKER_SPOTS, wearKind,
  type DetectorModel, type DiggerModel, type Outfit, type ToolSlot, type MagnetModel, type PinpointerModel, type WearKind, type WearSlot, type StickerSpot,
} from '../shared/catalog';
import { toolLevel } from '../shared/career';
import { levelOf } from '../shared/clock';
import { finish, grades } from '../shared/finish';
import type { BagItem } from '../shared/protocol';
import type { Frame } from './activities';
import { gearIcon, ICONS } from './art';
import { aspect } from './aspect';
import { hue, bar, money, pic, rarity } from './bits';
import { tutorial } from './community';
import { button, el, icon } from './dom';
import { name, num, t } from './i18n';
import { LOOKS } from './keeperShapes';
import type { Reply } from './net';
import { stickerPicture } from './stickers';
import { keeperFace, newPage, thumb } from './thumbs';

const tidy = (l: (Node | false | null | undefined)[]): Node[] => l.filter(Boolean) as Node[];

/** Insegna: chi c'è dietro al banco, che cosa fa, quanto hai in tasca. */
export function shopHead(f: Frame, id: 'tools' | 'smith' | 'wear' | 'caddy'): HTMLElement {
  const p = f.h.profile(), full = p.bagUsed >= BAG_CAPACITY;
  return el('div', { class: 'shopHead' }, keeperFace(id), el('div', { class: 'says' }, el('b', {}, LOOKS[id].name), el('p', {}, t(`${id}Hello`))),
    el('div', { class: 'pocket' }, money(p.money), id === 'tools' && el('span', { class: full ? 'err' : '' }, icon(ICONS.bag), `${p.bagUsed}/${BAG_CAPACITY}`)));
}

type Shelf = 'sell' | ToolSlot | 'supplies';
export class Store {
  private shelf: Shelf = 'sell';
  constructor(private f: Frame) {}

  async nodes(): Promise<Node[]> {
    newPage();
    const { f } = this, p = f.h.profile(), bag = ((await f.h.net.request('bag')).data ?? []) as BagItem[];
    return tidy([shopHead(f, 'tools'),
      p.career && p.career.tutorial !== 8 && tutorial(f, true),
      f.tabs<Shelf>([['sell', `${t('sellTab')} · ${bag.length}`], ['detector', t('detector')], ['digger', t('digger')], ['pinpointer', t('pinpointer')], ['magnet', t('magnet')], ['supplies', t('supplies')]], this.shelf, (v) => { this.shelf = v; }),
      ...(this.shelf === 'sell' ? this.counter(bag) : this.shelf === 'supplies' ? this.supplies() : this.tools(this.shelf))]);
  }

  private counter(bag: BagItem[]): Node[] {
    const { f } = this, worth = (l: BagItem[]) => l.reduce((a, i) => a + findType(i.type).value, 0), rank = (i: BagItem) => RARITIES.indexOf(findType(i.type).rarity);
    if (!bag.length) return [el('p', { class: 'empty' }, t('emptyBag'))];
    const sell = async (l: BagItem[]) => { const r = await f.act('sell', { items: l.map((i) => i.id) }); if (r.ok) { f.h.sound.coins(); f.h.toast(t('soldFor', { n: r.data.total })); } };
    const sorted = [...bag].sort((a, b) => rank(b) - rank(a) || findType(b.type).value - findType(a.type).value), low = bag.filter((i) => rank(i) <= RARITIES.indexOf('common')), finds = bag.filter((i) => !isCaddy(i.type));
    return [el('ul', { class: 'counter' }, ...sorted.map((i) => {
      const k = findType(i.type);
      return el('li', { class: `b-${k.rarity}` }, pic(i.type, i.serial), el('div', {}, el('b', {}, name(k.name)), el('span', {}, rarity(k.rarity), el('small', {}, name(grades[finish(i.type, i.serial).grade])), hue(i.type, i.serial))), money(k.value), button(t('sell'), () => void sell([i]), { class: 'small' }));
    })), el('footer', { class: 'pay till' }, el('span', {}, t('bagWorth', { n: finds.length }), ' · ', money(worth(finds))),
      el('div', { class: 'row' }, low.length > 0 && low.length < finds.length && button(el('span', {}, t('sellLow'), ' · ', num(worth(low))), () => void sell(low)), // il caddy non parte mai con «vendi tutto»: si vende solo da solo
        finds.length > 0 && button(el('span', {}, t('sellAll'), ' · ', num(worth(finds))), () => void sell(finds), { class: 'primary' })))];
  }

  private tools(shelf: ToolSlot): Node[] {
    const { f } = this, p = f.h.profile(), used = p.equipped[shelf];
    const up = <T extends DetectorModel | DiggerModel | PinpointerModel | MagnetModel>(l: T[]) => l.map((x) => boosted(x, p.upgrades[x.key]));
    const card = (x: { key: string; name: DetectorModel['name']; price: number }, ...bars: Node[]) => {
      const mine = p.tools.includes(x.key), need = toolLevel(x.key), n = p.upgrades[x.key] ?? 0;
      return el('article', { class: `ware b-${toolRarity(x.key)} ${x.key === used ? 'using' : ''}` }, icon(gearIcon(x.key), 'shot'), el('h3', {}, name(x.name), n > 0 && el('em', {}, `+${n}`)), rarity(toolRarity(x.key)), el('div', { class: 'stats' }, ...bars),
        el('div', { class: 'act' }, x.key === used ? el('span', { class: 'done' }, icon(ICONS.check), t('equipped')) : p.storedTools?.includes(x.key) ? el('span', { class: 'dim' }, t('warehouse')) : mine ? button(t('equip'), () => void f.act('equip', { key: x.key }))
          : levelOf(p.xp) < need ? el('span', { class: 'locked' }, icon(ICONS.lock), t('needLevel', { n: need }), money(x.price)) : p.bagUsed >= BAG_CAPACITY ? el('b', { class: 'err' }, t('bagFull')) : this.buy(x.price, () => f.act('buyTool', { key: x.key }))));
    };
    let cards: HTMLElement[];
    if (shelf === 'detector') { const l = up(DETECTORS), m = l.find((d) => d.key === used)!; cards = l.map((d) => card(d, bar(t('depth'), d.depth / 0.53, `${Math.round(d.depth * 100)} cm`, m.depth / 0.53), bar(t('stability'), d.stability, `${Math.round(d.stability * 100)}%`, m.stability), bar(t('response'), 1 - d.response / 260, `${d.response} ms`, 1 - m.response / 260))); }
    else if (shelf === 'digger') { const l = up(DIGGERS), m = l.find((d) => d.key === used)!; cards = l.map((d) => card(d, bar(t('width'), d.radius / 0.26, `${Math.round(d.radius * 200)} cm`, m.radius / 0.26), bar(t('bite'), d.bite / 0.2, `${Math.round(d.bite * 100)} cm`, m.bite / 0.2))); }
    else if (shelf === 'magnet') { const l = up(MAGNETS), m = l.find((d) => d.key === used)!; cards = l.map((d) => card(d, bar(t('rope'), d.rope / 11.2, `${d.rope.toFixed(1)} m`, m.rope / 11.2), bar(t('grip'), d.grip / 0.89, `${Math.round(d.grip * 100)} cm`, m.grip / 0.89), bar(t('force'), d.force / 246, `${Math.round(d.force)} kg`, m.force / 246))); }
    else { const l = up(PINPOINTERS), m = l.find((d) => d.key === used)!; cards = l.map((d) => card(d, bar(t('range'), d.range / 0.45, `${Math.round(d.range * 100)} cm`, m.range / 0.45), bar(t('focus'), d.focus / 3.2, `×${d.focus.toFixed(1)}`, m.focus / 3.2))); }
    return [el('div', { class: 'wares' }, ...cards)];
  }

  private supplies(): Node[] {
    const { f } = this, p = f.h.profile();
    const card = (key: string, title: string, note: string, have: string, price: number, op: string) => el('article', { class: 'ware flat' }, icon(gearIcon(key), 'shot'), el('h3', {}, title), el('p', {}, note), el('b', { class: 'have' }, have), el('div', { class: 'act' }, this.buy(price, () => f.act(op))));
    return [el('div', { class: 'wares two' }, card('battery', t('battery'), t('minutes', { n: BATTERY_MINUTES }), t('spareN', { n: p.batteries }), BATTERY_PRICE, 'buyBattery'), card('marker', t('markerName'), t('markerNote'), t('spareN', { n: p.markers }), MARKER_PRICE, 'buyMarker'))];
  }

  private buy(price: number, fn: () => Promise<Reply>): HTMLElement {
    const { h } = this.f, short = h.profile().money < price;
    return button(el('span', { class: 'tag' }, short && icon(ICONS.lock), t(short ? 'e_money' : 'buy'), money(price)), () => void fn().then((r) => { if (r.ok) h.sound.coins(); }), { class: 'primary', disabled: short });
  }
}

type Rail = 'aspect' | 'armour' | WearKind;
/** Camerino: la prova si vede sul personaggio, il pagamento è una conferma sola. */
export class Tailor {
  private rail: Rail = 'armour'; private spot: StickerSpot = 'backC';
  trying: Outfit | null = null;
  constructor(private f: Frame) {}
  leave(): void { if (this.trying) { this.trying = null; this.f.h.tryOn(null); } }

  nodes(): Node[] {
    newPage();
    const { f } = this, p = f.h.profile();
    if (!p.serials) return [el('p', { class: 'lead' }, t('restartServer'))];
    const rails: Rail[] = ['armour', 'aspect', 'hat', 'top', 'legs', 'boots', 'patch', 'sticker'];
    return tidy([shopHead(f, 'wear'), f.tabs<Rail>(rails.map((r) => [r, r === 'armour' ? t('armourTab') : r === 'aspect' ? t('aspectTab') : r === 'sticker' ? t('stickers') : t(r)]), this.rail, (v) => { if ((v === 'sticker') !== (this.rail === 'sticker')) f.h.face(v === 'sticker'); this.rail = v; }),
      ...(this.rail === 'armour' ? this.suits() : this.rail === 'aspect' ? [el('div', { class: 'view' }, el('p', { class: 'dim' }, t('aspectFree')), aspect(p.body, (body) => { f.h.sound.click(); void f.act('look', { body }); }))] : this.rail === 'sticker' ? [this.spots(), ...this.rack(this.spot)] : this.rack(this.rail)), this.bill()]);
  }

  /** Completi interi, dal primo livello in su: un clic li prova, il conto comprende solo i pezzi che mancano. */
  private suits(): Node[] {
    const { f } = this, p = f.h.profile(), now = structuredClone(this.trying ?? p.outfit), lv = levelOf(p.xp), dye = now.top?.color ?? 0;
    const put = (o: Outfit) => { this.trying = o; f.h.tryOn(o); f.h.sound.click(); f.redraw(); };
    const dressed = (a: (typeof ARMOURS)[number], color: number): Outfit => { const o = structuredClone(now); for (const k of ARMOUR_SLOTS) { const plus = p.upgrades[a.keys[k]]; o[k] = { key: a.keys[k], color, ...(plus ? { plus } : {}) }; } return o; };
    const on = ARMOURS.find((a) => ARMOUR_SLOTS.every((k) => now[k]?.key === a.keys[k]));
    return [el('div', { class: 'colors big', role: 'group', 'aria-label': t('color') }, ...WEAR_COLORS.map((c, i) => button('', () => { if (on) put(dressed(on, i)); }, { style: `background:${c}`, disabled: !on, 'aria-label': `${t('color')} ${i + 1}`, 'aria-pressed': on && dye === i ? 'true' : 'false' }))),
      el('div', { class: 'view' }, el('div', { class: 'rail suits' }, ...ARMOURS.map((a) => {
        const left = ARMOUR_SLOTS.map((k) => a.keys[k]).filter((k) => !p.wear.includes(k)), low = lv < a.level;
        return button(el('span', {}, thumb('full', p.body, Object.fromEntries(ARMOUR_SLOTS.map((k) => [k, { key: a.keys[k], color: dye }])), 112, 168), el('b', {}, name(a.name)), left.length ? el('small', { class: low ? 'locked' : '' }, low && icon(ICONS.lock), t('lv', { n: a.level })) : el('small', { class: 'mine' }, icon(ICONS.check), t('owned')), left.length > 0 && money(left.reduce((n, k) => n + WEAR_BY_KEY.get(k)!.price, 0))),
          () => put(dressed(a, dye)), { class: `garment tier${a.tier}`, 'aria-pressed': a === on ? 'true' : 'false' });
      })))];
  }

  /** Lo zaino ha sei punti: si sceglie dove, poi che cosa. */
  private spots(): Node {
    const now = this.trying ?? this.f.h.profile().outfit;
    return el('div', { class: 'spots', role: 'group', 'aria-label': t('stickerSpot') }, ...STICKER_SPOTS.map((s) => { const w = now[s]; return button(el('span', {}, w ? stickerPicture(WEAR_BY_KEY.get(w.key)!.style, w.color, 72) : el('i', { class: 'nothing' }), el('small', {}, t(s))), () => { this.spot = s; this.f.h.sound.click(); this.f.redraw(); }, { 'aria-pressed': s === this.spot ? 'true' : 'false' }); }));
  }

  private rack(slot: WearSlot): Node[] {
    const { f } = this, p = f.h.profile(), now = structuredClone(this.trying ?? p.outfit), w = now[slot];
    const put = (v: { key: string; color: number } | undefined) => { const o = structuredClone(now); if (v) o[slot] = v; else delete o[slot]; this.trying = o; f.h.tryOn(o); f.h.sound.click(); f.redraw(); };
    const items = WEAR.filter((i) => i.slot === wearKind(slot) && (!i.exclusive || p.wear.includes(i.key))).sort((a, b) => a.price - b.price), color = w?.color ?? p.outfit[slot]?.color ?? 0;
    return [el('div', { class: 'colors big', role: 'group', 'aria-label': t('color') }, ...WEAR_COLORS.map((c, i) => button('', () => { if (w) put({ ...w, color: i }); }, { style: `background:${c}`, disabled: !w, 'aria-label': `${t('color')} ${i + 1}`, 'aria-pressed': w && color === i ? 'true' : 'false' }))),
      el('div', { class: 'view' }, el('div', { class: 'rail' }, (slot === 'hat' || slot === 'patch' || isSpot(slot)) && button(el('span', {}, el('i', { class: 'nothing' }), el('b', {}, t('none'))), () => put(undefined), { class: 'garment', 'aria-pressed': w ? 'false' : 'true' }),
        ...items.map((i) => { const mine = p.wear.includes(i.key), c = i.color === undefined || w?.key === i.key ? color : i.color; return button(el('span', {}, isSpot(slot) ? stickerPicture(i.style, c) : thumb(slot, p.body, { ...now, [slot]: { key: i.key, color: c } }), el('b', {}, name(i.name)), mine ? el('small', { class: 'mine' }, icon(ICONS.check), t('owned'), p.upgrades[i.key] ? ` +${p.upgrades[i.key]}` : '') : money(i.price), !mine && (i.level ?? 1) > levelOf(p.xp) && el('small', { class: 'locked' }, icon(ICONS.lock), t('lv', { n: i.level! }))), () => put({ key: i.key, color: c, ...(p.upgrades[i.key] && isArmour(i.key) ? { plus: p.upgrades[i.key] } : {}) }), { class: `garment tier${i.tier}`, 'aria-pressed': w?.key === i.key ? 'true' : 'false' }); })))];
  }

  private bill(): Node | false {
    const { f } = this, p = f.h.profile(), now = this.trying;
    if (!now || JSON.stringify(now) === JSON.stringify(p.outfit)) return false;
    const fresh = [...new Set(Object.values(now).map((w) => w!.key))].filter((k) => !p.wear.includes(k)), total = fresh.reduce((a, k) => a + WEAR_BY_KEY.get(k)!.price, 0);
    const need = Math.max(1, ...fresh.map((k) => WEAR_BY_KEY.get(k)!.level ?? 1)), low = need > levelOf(p.xp);
    const done = async () => { const r = await f.h.act(fresh.length ? 'buyWear' : 'dress', fresh.length ? { keys: fresh, outfit: now } : { outfit: now }); if (r.ok) { if (fresh.length) f.h.sound.coins(); this.leave(); } f.redraw(); };
    return el('footer', { class: 'pay' }, fresh.length > 0 && el('div', {}, fresh.map((k) => name(WEAR_BY_KEY.get(k)!.name)).join(' · ')), total > 0 && el('div', {}, t('total'), ' ', money(total), ' · ', t('left'), ' ', money(Math.max(0, p.money - total))),
      el('div', { class: 'row' }, button(low ? t('needLevel', { n: need }) : total > p.money ? t('e_money') : t(total ? 'confirm' : 'wearIt'), () => void done(), { class: 'primary', disabled: low || total > p.money }), button(t('cancel'), () => { this.leave(); f.redraw(); })));
  }
}
