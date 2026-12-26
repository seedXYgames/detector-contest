// Schermata d'ingresso: com'è il mondo adesso, prima di entrarci. Collegati, pezzi rimasti, guerre e classifiche.
import { RARITIES } from '../shared/catalog';
import type { LobbyView } from '../shared/protocol';
import { when } from './bits';
import { button, el, icon } from './dom';
import { RARITY_COLOR, rarityArt } from './god';
import { num, t, type Key } from './i18n';
import { rankChip } from './rank';

/** Il logo compare solo qui e nel caricamento, mai dentro il gioco. */
export const logo = (): HTMLElement => el('img', { class: 'logo', src: './logo.svg', alt: 'Detector Mania' });

/** Rotella con la scritta di attesa: finché gira, dietro non si vede il mondo ancora a metà. */
export const waiting = (): HTMLElement => el('div', { class: 'waiting', role: 'status' }, el('i', { class: 'spinner' }), el('p', { class: 'note' }, t('loading')));

type Top = 'levels' | 'ranks' | 'clubs';
const TOPS: [Top, Key][] = [['levels', 'topLevel'], ['ranks', 'topRank'], ['clubs', 'topClub']];

export class Lobby {
  readonly world = el('aside', { class: 'lobby' });
  readonly tops = el('aside', { class: 'lobby' });
  private v: LobbyView | null = null;
  private top: Top = 'levels';
  private drawn = '';

  /** `null` = server non raggiungibile: i riquadri spariscono. */
  set(v: LobbyView | null): void {
    this.v = v;
    const now = JSON.stringify(v);
    if (now !== this.drawn) { this.drawn = now; this.draw(); }
  }
  /** Va richiamata anche quando cambia la lingua. */
  draw(): void {
    const v = this.v;
    this.world.hidden = this.tops.hidden = !v;
    if (!v) return;
    this.world.replaceChildren(
      el('p', { class: 'on' }, el('i'), el('b', {}, num(v.online)), ` ${t('playersOnline', { n: v.online })}`),
      el('h3', {}, t('piecesLeft')),
      el('ul', {}, ...RARITIES.slice(1).map((r, i) => el('li', {}, el('i', { style: `--rarity:${RARITY_COLOR[r]}`, class: 'piece' }, icon(rarityArt(r), 'sample')), el('span', {}, t(`r_${r}`)), el('b', {}, num(v.left[i + 1] ?? 0))))),
      el('h3', {}, t('lastWars')),
      v.wars.length ? el('ul', { class: 'wars' }, ...v.wars.map((w) => el('li', {},
        el('span', {}, ...([0, 1] as const).flatMap((i) => [i ? ` ${w.points[0]} – ${w.points[1]} ` : '', el(w.winner === i ? 'b' : 'span', {}, w.clubs[i])])), el('time', {}, when(w.at))))) : el('p', {}, t('noWars')),
    );
    const tag = (club: string | null) => club && el('span', { class: 'tag' }, ` [${club}]`);
    const row = (rank: number, who: Node, value: Node | string) => el('li', {}, el('b', {}, rank), who, value);
    const rows = this.top === 'levels' ? v.levels.map((r) => row(r.rank, el('span', {}, r.name, tag(r.club)), el('b', {}, t('lv', { n: r.level }))))
      : this.top === 'ranks' ? v.ranks.map((r) => row(r.rank, el('span', {}, r.name, tag(r.club)), rankChip(r.tier, t(r.mode === 'r1' ? 'm1' : 'm5'))))
        : v.clubs.map((r) => row(r.rank, el('span', {}, r.name), rankChip(r.tier, String(r.rating))));
    this.tops.replaceChildren(
      el('h3', {}, t('top10')),
      el('div', { class: 'tabs' }, ...TOPS.map(([k, label]) => button(t(label), () => { this.top = k; this.draw(); }, { class: 'small', 'aria-pressed': this.top === k ? 'true' : 'false' }))),
      rows.length ? el('ol', {}, ...rows) : el('p', {}, t('noTop')),
    );
  }
}
