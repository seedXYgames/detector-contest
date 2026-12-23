// Distintivi del rango: una piastra di metal detector attorno a una moneta incisa. Il metallo dice il rango, le tacche la divisione.
import type { Badge } from '../shared/protocol';
import { TIERS, type Rank, type Tier } from '../shared/rank';
import { el, icon } from './dom';
import { t } from './i18n';

const METAL: Record<Tier, [string, string]> = {
  iron: ['#8a8078', '#4d4640'], bronze: ['#c98a52', '#74431f'], silver: ['#d5dde0', '#75838a'], gold: ['#f0c548', '#946510'], platinum: ['#9fe0da', '#2f7f86'],
  emerald: ['#57cf8b', '#1b6b45'], diamond: ['#a9c6ff', '#3f57a8'], master: ['#d39bff', '#66309a'], grandmaster: ['#ff8f7a', '#9c2b24'], challenger: ['#ffe9a3', '#1f5a62'],
};
/** Incisione della moneta, diversa per ogni rango: si riconosce anche in scala di grigi. */
const MARK: Record<Tier, string> = {
  iron: '<path d="M20 26v12M20 26h-4M20 26h4"/>', bronze: '<path d="M15 32h10M20 27v10"/>', silver: '<path d="M15 35l5-8 5 8z"/>', gold: '<path d="M20 26l2 4 4 .6-3 3 .8 4.4-3.8-2-3.8 2 .8-4.4-3-3 4-.6z"/>',
  platinum: '<path d="M14 32c3-6 9-6 12 0c-3 6-9 6-12 0z"/><circle cx="20" cy="32" r="1.6"/>', emerald: '<path d="M16 27h8l3 5-3 5h-8l-3-5z"/><path d="M16 27l2 5-2 5M24 27l-2 5 2 5"/>', diamond: '<path d="M14 30l3-4h6l3 4-6 8z"/><path d="M14 30h12"/>',
  master: '<path d="M14 36l-1-8 4 3 3-5 3 5 4-3-1 8z"/>', grandmaster: '<path d="M14 37l-1-8 4 3 3-6 3 6 4-3-1 8z"/><path d="M14 39.500h12"/>', challenger: '<path d="M13 30c4 0 5-3 7-3s3 3 7 3c-2 3-5 3-7 8c-2-5-5-5-7-8z"/><circle cx="20" cy="31" r="1.3"/>',
};
export function rankSvg(r: Rank | null): string {
  const [a, b] = r ? METAL[r.tier] : ['#cfd6d2', '#6d7a76'], n = r?.div ? 5 - r.div : 0, top = r ? TIERS.indexOf(r.tier) >= 7 : false;
  const ticks = Array.from({ length: n }, (_, i) => `<rect x="${20 - n * 3 + i * 6 + 0.8}" y="2" width="4.400" height="7" rx="1.500" fill="${a}" stroke="#12313a" stroke-width="1.200"/>`).join('');
  const wings = top ? `<path d="M7 26C1 22 1 14 4 10c1 5 4 7 8 8M33 26c6-4 6-12 3-16c-1 5-4 7-8 8" fill="${a}" stroke="#12313a" stroke-width="1.500"/>` : '';
  return `<svg viewBox="0 0 40 46" aria-hidden="true">${wings}${ticks}<ellipse cx="20" cy="29" rx="15.500" ry="14.500" fill="${b}" stroke="#12313a" stroke-width="2"/><ellipse cx="20" cy="29" rx="12" ry="11" fill="none" stroke="${a}" stroke-width="2.200"/><circle cx="20" cy="29" r="8.300" fill="${a}" stroke="#12313a" stroke-width="1.200"/><g transform="translate(0 -3)" fill="none" stroke="#12313a" stroke-width="1.400" stroke-linejoin="round" stroke-linecap="round">${r ? MARK[r.tier] : '<path d="M17 30c0-4 6-4 6 0c0 2-3 2-3 4.500M20 37.200v.2"/>'}</g></svg>`;
}
export const rankName = (r: Rank | null): string => (r ? `${t(`t_${r.tier}`)}${r.div ? ` ${['', 'I', 'II', 'III', 'IV'][r.div]}` : ''}` : t('placement'));
export const rankChip = (r: Rank | null, extra = ''): HTMLElement => el('span', { class: `rank ${r?.tier ?? 'none'}` }, icon(rankSvg(r)), el('b', {}, rankName(r)), extra && el('small', {}, extra));
export const badgeText = (b: Badge): string => `${t(b.mode === 'r1' ? 'm1' : 'm5')} · ${rankName(b.rank)}`;
