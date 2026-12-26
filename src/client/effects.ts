// Gli effetti di luce che si possono spegnere uno per uno con \grafica. La qualità decide quali partono accesi.
export const EFFECTS = ['aces', 'rumore', 'rilievo', 'rugosita', 'ao', 'ombre', 'controluce', 'bordo', 'riflessi', 'caustiche', 'nebbia', 'bloom'] as const;
export type Effect = (typeof EFFECTS)[number];
/** Nomi con cui si chiamano in chat, nelle due lingue: il primo è quello scritto nel pannello. */
export const CALLED: Record<Effect, { it: string[]; en: string[] }> = {
  aces: { it: ['ACES', 'hdr'], en: ['ACES', 'hdr'] },
  rumore: { it: ['Rumore', 'noise'], en: ['Noise'] },
  rilievo: { it: ['Rilievo', 'normali'], en: ['Relief', 'normal', 'normals'] },
  rugosita: { it: ['Rugosità', 'rugosita'], en: ['Roughness'] },
  ao: { it: ['Occlusione', 'ao', 'ssao'], en: ['Occlusion', 'ao', 'ssao'] },
  ombre: { it: ['Ombre'], en: ['Shadows', 'shadow'] },
  controluce: { it: ['Controluce', 'scattering'], en: ['Backlight', 'scattering'] },
  bordo: { it: ['Bordo', 'rim'], en: ['Rim', 'fresnel'] },
  riflessi: { it: ['Riflessi', 'acqua'], en: ['Reflections', 'water'] },
  caustiche: { it: ['Caustiche'], en: ['Caustics'] },
  nebbia: { it: ['Nebbia'], en: ['Fog'] },
  bloom: { it: ['Bagliore', 'bloom'], en: ['Bloom', 'glow'] },
};
export const effectNamed = (word: string): Effect | undefined => {
  const w = word.trim().toLowerCase();
  return EFFECTS.find((e) => e === w || [...CALLED[e].it, ...CALLED[e].en].some((n) => n.toLowerCase() === w));
};
/** 1 = acceso. Gli shader leggono questi numeri a ogni fotogramma: accendere e spegnere non ricompila i materiali. */
export const on = Object.fromEntries(EFFECTS.map((e) => [e, 1])) as Record<Effect, number>;
/** Cosa la qualità scelta sa fare: con la Bassa la nebbia resta quella disegnata dai materiali. */
export const has = { fog: 0 };
