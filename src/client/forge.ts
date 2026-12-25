// L'incudine dell'Aggiustatutto: si sceglie lo strumento, si batte, e si vede e si sente com'è andata.
import { boosted, glowOf, isArmour, WEAR_BY_KEY, type WearItem, DETECTORS, DIGGERS, MAGNETS, PINPOINTERS, toolRarity, upgradePrice, UPGRADE_CHANCES, type DetectorModel, type DiggerModel, type MagnetModel, type PinpointerModel } from '../shared/catalog';
import type { Frame } from './activities';
import { gearIcon, ICONS } from './art';
import { money } from './bits';
import { button, el, icon } from './dom';
import { name, t } from './i18n';
import { shopHead } from './shops';
import { thumb } from './thumbs';

export type Tool = DetectorModel | DiggerModel | PinpointerModel | MagnetModel;
/** Ciò che va sull'incudine: uno strumento o un pezzo d'armatura. */
type Piece = Tool | WearItem;
const rim = (x: Piece): string => ('slot' in x ? ['', 'uncommon', 'rare', 'exceptional'][x.tier] : toolRarity(x.key));
interface Result { key: string; success: boolean; level: number; previous: number }
const MAX = UPGRADE_CHANCES.length;
/** ms: durata della forgiatura e istanti dei colpi di martello */
const WORK = 1500, HITS = [330, 700, 1070], AFTER = 1700;
const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

const ANVIL = `<svg viewBox="0 0 320 130" aria-hidden="true"><defs><linearGradient id="anvA" x2="0" y2="1"><stop stop-color="#8a9aa1"/><stop offset=".18" stop-color="#56666d"/><stop offset="1" stop-color="#27343a"/></linearGradient><linearGradient id="anvW" x2="0" y2="1"><stop stop-color="#9a6238"/><stop offset="1" stop-color="#54301a"/></linearGradient></defs><path d="M78 96h164v34H78z" fill="url(#anvW)" stroke="#2c1a10" stroke-width="3"/><path d="M98 98v30M150 98v30M204 98v30" stroke="#2c1a1066" stroke-width="3"/><path d="M74 94h172v12H74z" fill="#7d8b91" stroke="#1b262b" stroke-width="3"/><path d="M12 12q42 34 92 34 10 22-14 36v12h140V82q-22-14-14-36h58l22-8V12z" fill="url(#anvA)" stroke="#1b262b" stroke-width="3.5" stroke-linejoin="round"/><path d="M22 16h270" stroke="#d3dee2" stroke-width="4" stroke-linecap="round"/></svg>`;
const HAMMER = `<svg viewBox="0 0 150 120" aria-hidden="true"><path d="M54 40 148 104l-9 13L44 54z" fill="#a5693a" stroke="#3a2113" stroke-width="3.500" stroke-linejoin="round"/><path d="M18 8 66 40 40 80q-6 5-12 1L4 62q-5-4-2-10z" fill="#75858c" stroke="#1b262b" stroke-width="3.500" stroke-linejoin="round"/><path d="M22 16 58 40" stroke="#dfe8eb" stroke-width="5" stroke-linecap="round"/></svg>`;

/** Scintille e fumo sopra l'incudine: una sola tela, viva finché c'è qualcosa in volo. */
class Fumes {
  readonly canvas = el('canvas', { class: 'fumes', width: 560, height: 420, 'aria-hidden': 'true' });
  private list: { x: number; y: number; u: number; v: number; life: number; age: number; size: number; kind: 'spark' | 'smoke' | 'star'; hue: number }[] = [];
  private last = 0; private on = false;
  private add(n: number, make: (i: number) => (typeof this.list)[number]): void {
    if (calm()) return;
    for (let i = 0; i < n; i++) this.list.push(make(i));
    if (!this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame((q) => this.draw(q)); }
  }
  sparks(n: number, y = 262): void { this.add(n, () => { const a = -Math.PI * (0.08 + Math.random() * 0.84), s = 170 + Math.random() * 420; return { x: 280 + (Math.random() - 0.5) * 60, y, u: Math.cos(a) * s, v: Math.sin(a) * s, life: 0.35 + Math.random() * 0.5, age: 0, size: 1.5 + Math.random() * 2, kind: 'spark', hue: 28 + Math.random() * 24 }; }); }
  stars(n: number): void { this.add(n, (i) => { const a = (i / n) * 6.283 + Math.random() * 0.2, s = 130 + Math.random() * 260; return { x: 280, y: 190, u: Math.cos(a) * s, v: Math.sin(a) * s - 60, life: 0.8 + Math.random() * 0.9, age: 0, size: 4 + Math.random() * 7, kind: 'star', hue: 40 + Math.random() * 16 }; }); }
  smoke(n: number): void { this.add(n, () => ({ x: 280 + (Math.random() - 0.5) * 190, y: 230 + Math.random() * 40, u: (Math.random() - 0.5) * 60, v: -40 - Math.random() * 90, life: 1.1 + Math.random() * 0.9, age: -Math.random() * 0.35, size: 16 + Math.random() * 26, kind: 'smoke', hue: 0 })); }
  private draw(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000), c = this.canvas.getContext('2d')!; this.last = now;
    c.clearRect(0, 0, 560, 420);
    this.list = this.list.filter((p) => (p.age += dt) < p.life);
    for (const p of this.list) {
      if (p.age < 0) continue;
      const k = 1 - p.age / p.life;
      if (p.kind === 'spark') p.v += 900 * dt; else { const f = Math.exp(-dt * (p.kind === 'star' ? 2.4 : 1.2)); p.u *= f; p.v = p.v * f + (p.kind === 'star' ? 50 * dt : 0); }
      p.x += p.u * dt; p.y += p.v * dt;
      if (p.kind === 'smoke') { c.globalAlpha = 0.42 * k * Math.min(1, p.age * 6); c.fillStyle = '#4b5154'; c.beginPath(); c.arc(p.x, p.y, p.size * (1.7 - k * 0.7), 0, 7); c.fill(); continue; }
      c.globalAlpha = Math.min(1, k * 1.6);
      if (p.kind === 'spark') { c.strokeStyle = `hsl(${p.hue} 100% ${55 + 35 * k}%)`; c.lineWidth = p.size; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.u * 0.03, p.y - p.v * 0.03); c.stroke(); }
      else { const s = p.size * k; c.fillStyle = `hsl(${p.hue} 100% 72%)`; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + p.age * 3, r = i % 2 ? s * 0.32 : s; c.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } c.fill(); }
    }
    c.globalAlpha = 1;
    if (this.list.length) requestAnimationFrame((q) => this.draw(q)); else this.on = false;
  }
}

export class Forge {
  private chosen = '';
  private working = false;
  private until = 0;
  private result: (Result & { fresh: boolean }) | null = null;
  private readonly fumes = new Fumes();
  constructor(private f: Frame, /** la schermata è ancora aperta */ private open: () => boolean) {}
  /** Durante i colpi e l'esito nessuno deve ridisegnare la schermata. */
  get busy(): boolean { return this.working || performance.now() < this.until; }
  reset(): void { this.result = null; this.until = 0; }

  nodes(): Node[] {
    const p = this.f.h.profile();
    if (!p.serials) return [el('p', { class: 'lead' }, t('restartServer'))];
    const on = new Set(Object.values(p.outfit).map((w) => w!.key)), plates = p.wear.filter(isArmour).map((k) => WEAR_BY_KEY.get(k)!).sort((a, b) => Number(on.has(b.key)) - Number(on.has(a.key)) || (b.level ?? 1) - (a.level ?? 1));
    const mine: Piece[] = [...[...DETECTORS, ...DIGGERS, ...PINPOINTERS, ...MAGNETS].filter((x) => p.tools.includes(x.key) && !p.storedTools?.includes(x.key)), ...plates];
    const x = mine.find((o) => o.key === this.chosen) ?? mine[0], r = this.result?.key === x.key ? this.result : null;
    const levelOfTool = (key: string): number => (this.result?.fresh && this.result.key === key ? this.result.level : p.upgrades[key] ?? 0);
    return [shopHead(this.f, 'smith'), el('div', { class: 'smithy' },
      el('nav', { class: 'rack', 'aria-label': t('equipment') }, ...mine.map((o) => {
        const n = levelOfTool(o.key);
        return button(el('span', {}, this.picture(o, 50, 'pic s'), el('b', {}, name(o.name)), el('em', {}, `+${n}`), pips(n)), () => { if (this.busy) return; this.chosen = o.key; this.result = null; this.f.h.sound.click(); this.f.redraw(); },
          { class: `rackTool b-${rim(o)}`, 'aria-pressed': o === x ? 'true' : 'false' });
      })), this.bench(x, levelOfTool(x.key), r))];
  }

  /** Disegno dello strumento, o il pezzo d'armatura com'è addosso. */
  private picture(x: Piece, size: number, cls: string): HTMLElement {
    if (!('slot' in x)) return icon(gearIcon(x.key), cls);
    const p = this.f.h.profile(), slot = x.slot as 'hat' | 'top' | 'legs' | 'boots', w = p.outfit[slot];
    return el('span', { class: `${cls} plate` }, thumb(slot, p.body, { [slot]: { key: x.key, color: w?.color ?? p.outfit.top?.color ?? 0 } }, size));
  }

  private bench(x: Piece, level: number, r: (Result & { fresh: boolean }) | null): HTMLElement {
    const p = this.f.h.profile(), top = level >= MAX, cost = upgradePrice(level), chance = UPGRADE_CHANCES[level] ?? 0, short = p.money < cost;
    const mood = r ? (r.success ? 'won' : 'lost') : '', fresh = r?.fresh;
    if (r) r.fresh = false;
    const stage = el('div', { class: `anvil ${mood} ${fresh ? 'fresh' : ''} ${this.f.h.settings.softFlash ? 'soft' : ''} ${level >= 7 ? 'bright' : ''}` },
      el('div', { class: 'halo' }), icon(ANVIL, 'block'), this.picture(x, 150, 'piece3d'), icon(HAMMER, 'hammer'), this.fumes.canvas,
      el('div', { class: 'plus' }, `+${level}`),
      r && el('div', { class: 'verdict', role: 'status' }, el('b', {}, t(r.success ? 'wonTitle' : 'lostTitle')), el('span', {}, t(r.success ? 'wonText' : 'lostText', { p: name(x.name), n: r.level }))),
      el('div', { class: 'heat', role: 'progressbar', 'aria-label': t('forging') }, el('i')));
    const go = button(el('span', {}, icon(ICONS.hammer), el('b', {}, short ? t('e_money') : t('upgradeIt')), !short && el('small', {}, `+${level} → +${level + 1}`)), () => void this.strike(x, level, stage, go), { class: 'primary strike', disabled: short });
    return el('section', { class: 'bench' }, el('div', { class: 'benchTop' }, stage,
      el('div', { class: 'gains' }, el('h3', {}, name(x.name), ' ', el('small', { class: 'dim' }, p.serials[x.key])),
        el('div', { class: 'steps' }, el('b', {}, `+${level}`), !top && icon(ICONS.next), !top && el('b', { class: 'to' }, `+${level + 1}`), pips(level)),
        el('table', {}, el('tbody', {}, ...gains(x, level).map(([label, now, then, plus]) => el('tr', {}, el('th', { scope: 'row' }, label), el('td', {}, now), !top && el('td', { class: 'to' }, then), !top && el('td', {}, el('em', {}, plus)))))))),
      top ? el('p', { class: 'topped' }, t('topLevelTool')) : el('div', { class: 'deal' }, dial(chance),
        el('div', { class: 'odds' }, el('b', { class: tone(chance) }, `${chance}%`), el('span', {}, t('successOdds')), el('p', {}, chance === 100 ? t('noRisk') : t('ifFails', { n: level - 1 }))),
        el('dl', {}, el('dt', {}, t('cost')), el('dd', { class: short ? 'err' : '' }, money(cost)), el('dt', {}, t('keepAfter')), el('dd', {}, money(Math.max(0, p.money - cost)))), go),
      el('small', { class: 'dim' }, t('leagueNote')));
  }

  /** Il server decide subito; martello, calore e barra raccontano l'attesa e poi l'esito. */
  private async strike(x: Piece, level: number, stage: HTMLElement, go: HTMLButtonElement): Promise<void> {
    if (this.busy) return;
    const { h } = this.f, sound = h.sound, total = calm() ? 700 : WORK;
    this.working = true; this.result = null; go.disabled = true;
    go.querySelector('b')!.textContent = t('forging');
    stage.classList.remove('won', 'lost', 'fresh'); stage.querySelector('.verdict')?.remove();
    stage.style.setProperty('--work', `${total}ms`); stage.classList.add('working');
    sound.bellows();
    const hits = (calm() ? [330] : HITS).map((ms, i) => setTimeout(() => { if (!this.open()) return; sound.hammer(i); this.fumes.sparks(26 + i * 16); }, ms));
    let r;
    try { [r] = await Promise.all([h.act('upgrade', { key: x.key, level }), wait(total)]); }
    finally { this.working = false; hits.forEach(clearTimeout); }
    if (!this.open()) return;
    if (r.ok) {
      const d = r.data as Result;
      this.result = { ...d, fresh: true }; this.until = performance.now() + AFTER;
      if (d.success) { sound.forged(d.level); this.fumes.stars(34 + d.level * 6); this.fumes.sparks(50); } else { sound.cracked(); this.fumes.smoke(34); this.fumes.sparks(18); }
      // i dati nuovi arrivati nel frattempo si mostrano a scena finita
      setTimeout(() => { if (this.open() && !this.working) this.f.redraw(); }, AFTER + 30);
    }
    this.f.redraw();
  }
}

const tone = (n: number): string => (n >= 85 ? 'good' : n >= 55 ? 'fair' : n >= 40 ? 'risky' : 'bad');
const pips = (n: number): HTMLElement => el('i', { class: 'pips', 'aria-hidden': 'true' }, ...Array.from({ length: MAX }, (_, i) => el('i', { class: i < n ? (i >= 6 ? 'on hot' : 'on') : '' })));
/** Quadrante delle probabilità: la lancetta si ferma sulla quota buona. */
const dial = (n: number): HTMLElement => icon(`<svg viewBox="0 0 100 58" aria-hidden="true"><path d="M10 52a40 40 0 0 1 80 0" fill="none" stroke="#d9c39a" stroke-width="13"/><path d="M10 52a40 40 0 0 1 80 0" pathLength="100" stroke-dasharray="${n} 100" fill="none" stroke="currentColor" stroke-width="13"/><path d="M50 52 24 49.500 50 47z" fill="#173f47" transform="rotate(${n * 1.8} 50 52)"/><circle cx="50" cy="52" r="5.500" fill="#173f47"/></svg>`, `dial ${tone(n)}`);
/** Valori veri di uno strumento col suo potenziamento; `fill` è la quota rispetto al migliore del gioco a +9. */
export interface Trait { label: string; value: string; fill: number; raw: number; less: boolean }
export function traits(x: Tool, level: number): Trait[] {
  const all: readonly Tool[] = [DETECTORS, DIGGERS, PINPOINTERS, MAGNETS].find((l) => (l as readonly Tool[]).includes(x))!, lines = gains(x, level), a = boosted(x, level) as unknown as Record<string, number>;
  const keys = 'depth' in a ? ['depth', 'stability', 'response'] : 'bite' in a ? ['radius', 'bite'] : 'force' in a ? ['rope', 'grip', 'force'] : ['range', 'focus'];
  return keys.map((k, i) => {
    const less = k === 'response', top = all.map((o) => (boosted(o, MAX) as unknown as Record<string, number>)[k]), best = less ? Math.min(...top) : Math.max(...top);
    return { label: lines[i][0], value: lines[i][1], raw: a[k], less, fill: Math.max(0.04, Math.min(1, less ? best / a[k] : a[k] / best)) };
  });
}
function gains(x: Piece, level: number): [string, string, string, string][] {
  if ('slot' in x) {
    const next = Math.min(MAX, level + 1), sparks = (n: number) => String(n < 7 ? 0 : [2, 4, 6][n - 7]), tone = (n: number) => t((['glow0', 'glow1', 'glow2', 'glow3', 'glow4'] as const)[glowOf(n)]);
    return [[t('glowRow'), tone(level), tone(next), ''], [t('sparksRow'), sparks(level), sparks(next), '']];
  }
  const a = boosted(x, level), b = boosted(x, Math.min(MAX, level + 1)), cm = (v: number) => `${(v * 100).toFixed(1)} cm`, plus = (v: number, unit: string) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(unit === ' ms' ? 0 : unit ? 1 : 2)}${unit}`;
  if ('depth' in a && 'depth' in b) return [[t('depth'), cm(a.depth), cm(b.depth), plus((b.depth - a.depth) * 100, ' cm')], [t('stability'), `${(a.stability * 100).toFixed(1)}%`, `${(b.stability * 100).toFixed(1)}%`, plus((b.stability - a.stability) * 100, '%')], [t('response'), `${a.response} ms`, `${b.response} ms`, plus(b.response - a.response, ' ms')]];
  if ('bite' in a && 'bite' in b) return [[t('width'), cm(2 * a.radius), cm(2 * b.radius), plus((b.radius - a.radius) * 200, ' cm')], [t('bite'), cm(a.bite), cm(b.bite), plus((b.bite - a.bite) * 100, ' cm')]];
  if ('force' in a && 'force' in b) return [[t('rope'), `${a.rope.toFixed(2)} m`, `${b.rope.toFixed(2)} m`, `+${(b.rope - a.rope).toFixed(2)} m`], [t('grip'), cm(a.grip), cm(b.grip), plus((b.grip - a.grip) * 100, ' cm')], [t('force'), `${a.force.toFixed(1)} kg`, `${b.force.toFixed(1)} kg`, plus(b.force - a.force, ' kg')]];
  const p = a as PinpointerModel, q = b as PinpointerModel;
  return [[t('range'), cm(p.range), cm(q.range), plus((q.range - p.range) * 100, ' cm')], [t('focus'), `×${p.focus.toFixed(2)}`, `×${q.focus.toFixed(2)}`, plus(q.focus - p.focus, '')]];
}
