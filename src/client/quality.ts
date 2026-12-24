// Preset grafici: raggi del dettaglio (m), ombre, particelle, levigatura dei bordi e densità massima dei pixel.
export type Quality = 'low' | 'medium' | 'high';
export interface Look {
  /** Entro `tree` tutte le fronde, entro `near` alberi alleggeriti, oltre un quadro per albero. */
  tree: number; near: number; plants: number; grass: number;
  shadowMap: number; shadowRange: number; samples: number; pixels: number;
  fx: { rain: number; snow: number; debris: number; motes: number };
}
export const LOOKS: Record<Quality, Look> = {
  low: { tree: 14, near: 45, plants: 18, grass: 15, shadowMap: 0, shadowRange: 0, samples: 1, pixels: 1, fx: { rain: 1400, snow: 900, debris: 60, motes: 0 } },
  medium: { tree: 24, near: 75, plants: 30, grass: 26, shadowMap: 1024, shadowRange: 36, samples: 4, pixels: 1.25, fx: { rain: 3000, snow: 2000, debris: 120, motes: 0 } },
  high: { tree: 36, near: 110, plants: 44, grass: 38, shadowMap: 2048, shadowRange: 48, samples: 4, pixels: 1.5, fx: { rain: 4500, snow: 3000, debris: 180, motes: 0 } },
};
