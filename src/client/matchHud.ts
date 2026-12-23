// Fascia della gara: tempo, punti e pezzi delle due parti; attesa, conto alla rovescia e riepilogo finale.
import type { MatchView } from '../shared/protocol';
import { PLACEMENT, rankIndex, winnerOf } from '../shared/rank';
import { findType } from '../shared/catalog';
import { findArt } from './art';
import { button, el, icon } from './dom';
import { name, t } from './i18n';
import { rankChip } from './rank';

export class MatchHud {
  readonly root = el('div', { class: 'match', hidden: true });
  private time = el('b', { class: 'time', role: 'timer' });
  private sides = [el('div', { class: 'side us' }), el('div', { class: 'side them' })];
  private bar = el('div', { class: 'mbar' }, this.sides[0], this.time, this.sides[1]);
  private box = el('div', { class: 'mbox', hidden: true });
  private count = el('div', { class: 'mcount', hidden: true, 'aria-live': 'assertive' });
  view: MatchView | null = null;
  private left = -1;
  constructor(private leave: () => void, private beep: (last: boolean) => void) { this.root.append(this.bar, this.count, this.box); }

  /** Si può cercare e scavare? */
  live(now: number): boolean { const v = this.view; return !v || v.state === 'over' || (v.startsAt > 0 && now >= v.startsAt && now < v.endsAt); }
  names(v: MatchView): [string, string] { return v.mode === 'r5' ? [t('yourTeam'), t('otherTeam')] : [v.names[v.mine], v.names[1 - v.mine]]; }

  set(v: MatchView | null): void {
    this.view = v; this.root.hidden = !v; this.left = -1;
    if (!v) { this.box.hidden = true; this.count.hidden = true; return; }
    const names = this.names(v);
    this.sides.forEach((e, i) => { const s = v.score[i ? 1 - v.mine : v.mine]; e.replaceChildren(el('span', { class: 'n' }, names[i]), el('b', {}, s.points), el('small', {}, t('findsN', { n: s.count }))); });
    this.box.hidden = v.state !== 'loading' && v.state !== 'over';
    if (v.state === 'loading') {
      this.box.replaceChildren(el('h2', {}, t(v.mode === 'war' ? 'war' : v.mode)), el('p', {}, t('matchRules', { n: v.minutes })), el('p', {}, el('b', {}, t('waitingAll'))), el('ul', { class: 'mates' }, ...v.mates.map((m) => el('li', { class: m.ready ? 'ok' : '' }, `${m.ready ? '✓' : '…'} ${m.name}`))));
    } else if (v.state === 'over') this.result(v);
  }
  private result(v: MatchView): void {
    const r = v.result!, won = r.winner === v.mine;
    if (r.void) { this.box.replaceChildren(el('h2', {}, t('matchVoid')), el('p', {}, t('matchVoidWhy')), button(t('backToTown'), this.leave, { class: 'primary' })); return; }
    const names = this.names(v), team = (side: 0 | 1) => el('div', {}, el('h3', {}, names[side === v.mine ? 0 : 1]), el('ul', { class: 'mates' }, ...v.mates.filter((m) => m.side === side).sort((a, b) => b.points - a.points).map((m) => el('li', {}, el('span', {}, m.name), el('b', {}, m.points), el('small', {}, t('findsN', { n: m.count }))))));
    const move = r.before && r.after ? rankIndex(r.after) - rankIndex(r.before) : 0, d = r.delta?.[v.mine];
    this.box.replaceChildren(
      el('h2', { class: won ? 'won' : '' }, t(r.winner === -1 ? 'draw' : won ? 'youWon' : 'youLost')),
      el('p', { class: 'final' }, `${v.score[v.mine].points} – ${v.score[1 - v.mine].points}`),
      ...(r.winner !== winnerOf(...v.score) ? [el('p', {}, t(won ? 'theyLeft' : 'weLeft'))] : []),
      ...(v.mode !== 'war' ? [el('p', { class: 'line' }, rankChip(r.after ?? null, r.after ? (move ? t(move > 0 ? 'promoted' : 'demoted') : '') : `${r.games}/${PLACEMENT}`))] : []),
      ...(d !== undefined ? [el('p', {}, t('clubPoints', { n: d > 0 ? `+${d}` : d }))] : []),
      ...(r.best ? [el('p', { class: 'best line' }, icon(findArt(r.best.type), 'pic s'), el('span', {}, `${t('bestPiece')}: `, el('b', {}, name(findType(r.best.type).name)), ` · ${r.best.player} · ${r.best.points}`))] : []),
      el('div', { class: 'pair' }, team(v.mine), team((1 - v.mine) as 0 | 1)),
      el('p', { class: 'dim' }, t('matchKeep')), button(t('backToTown'), this.leave, { class: 'primary' }));
  }
  update(now: number): void {
    const v = this.view;
    if (!v) return;
    const before = v.startsAt && now < v.startsAt, ms = !v.startsAt ? v.minutes * 60000 : before ? v.minutes * 60000 : Math.max(0, v.endsAt - now), s = Math.ceil(ms / 1000);
    const text = v.state === 'over' ? '0:00' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (this.time.textContent !== text) this.time.textContent = text;
    this.time.classList.toggle('low', s <= 60);
    const c = before ? Math.ceil((v.startsAt - now) / 1000) : v.startsAt && now - v.startsAt < 1200 && v.state !== 'over' ? 0 : -1;
    this.count.hidden = c < 0;
    if (c !== this.left) { this.left = c; if (c >= 0) { this.count.textContent = c ? String(c) : t('go'); this.beep(c === 0); } }
  }
}
