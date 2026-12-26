// Gli effetti di luce che si possono spegnere uno per uno con \grafica. Se ne aggiunge uno alla volta.
export const EFFECTS = ['bloom', 'noise', 'relief', 'gloss', 'contact', 'rim', 'mirror', 'caustics', 'fog', 'rays'] as const;
export type Effect = (typeof EFFECTS)[number];
/** Nomi con cui si chiamano in chat, nelle due lingue: il primo è quello scritto nel pannello. */
export const CALLED: Record<Effect, { it: string[]; en: string[] }> = {
  bloom: { it: ['Bagliore', 'bloom'], en: ['Bloom', 'glow'] },
  noise: { it: ['Rumore', 'rocce'], en: ['Noise', 'rocks'] },
  relief: { it: ['Rilievo', 'graffi'], en: ['Relief', 'scratches'] },
  gloss: { it: ['Lucentezza', 'lucido'], en: ['Gloss', 'shine'] },
  contact: { it: ['Fessure', 'contatto'], en: ['Crevices', 'contact'] },
  rim: { it: ['Bordo', 'contorno'], en: ['Rim light', 'edge'] },
  mirror: { it: ['Riflessi', 'specchio'], en: ['Reflections', 'mirror'] },
  caustics: { it: ['Caustiche', 'fondale'], en: ['Caustics', 'seabed'] },
  fog: { it: ['Nebbia', 'foschia'], en: ['Fog', 'mist'] },
  rays: { it: ['Raggi', 'sole'], en: ['Sun rays', 'rays'] },
};
export const effectNamed = (word: string): Effect | undefined => {
  const w = word.trim().toLowerCase();
  return EFFECTS.find((e) => e === w || [...CALLED[e].it, ...CALLED[e].en].some((n) => n.toLowerCase() === w));
};
/** 1 = acceso. Accendere e spegnere non ricompila i materiali. */
export const on = Object.fromEntries(EFFECTS.map((e) => [e, 1])) as Record<Effect, number>;
const turned = new Map<Effect, (() => void)[]>();
/** Per ciò che non legge `on` a ogni fotogramma. */
export function whenTurned(e: Effect, f: () => void): void { turned.set(e, [...(turned.get(e) ?? []), f]); }
export function turn(e: Effect, v: number): void { if (on[e] === v) return; on[e] = v; turned.get(e)?.forEach((f) => f()); }
