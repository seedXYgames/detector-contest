// Gli effetti di luce che si possono spegnere uno per uno con \grafica. Se ne aggiunge uno alla volta.
export const EFFECTS = ['bloom', 'noise'] as const;
export type Effect = (typeof EFFECTS)[number];
/** Nomi con cui si chiamano in chat, nelle due lingue: il primo è quello scritto nel pannello. */
export const CALLED: Record<Effect, { it: string[]; en: string[] }> = {
  bloom: { it: ['Bagliore', 'bloom'], en: ['Bloom', 'glow'] },
  noise: { it: ['Rumore', 'rocce'], en: ['Noise', 'rocks'] },
};
export const effectNamed = (word: string): Effect | undefined => {
  const w = word.trim().toLowerCase();
  return EFFECTS.find((e) => e === w || [...CALLED[e].it, ...CALLED[e].en].some((n) => n.toLowerCase() === w));
};
/** 1 = acceso. Accendere e spegnere non ricompila i materiali. */
export const on = Object.fromEntries(EFFECTS.map((e) => [e, 1])) as Record<Effect, number>;
