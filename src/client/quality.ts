// Preset grafici: raggi del dettaglio (m), ombre, particelle, levigatura dei bordi e densità massima dei pixel.
// Gli alberi veri arrivano alla stessa distanza in ogni qualità e i bordi sono sempre levigati: avvicinandosi nulla deve cambiare forma.
export type Quality = 'low' | 'medium' | 'high';
export interface Look {
  /** Entro `tree` tutte le fronde, entro `near` gli stessi alberi con meno facce, oltre un quadro per albero. */
  tree: number; near: number; plants: number; grass: number;
  shadowMap: number; shadowRange: number; samples: number; pixels: number;
  fx: { rain: number; snow: number; debris: number; motes: number };
}
export const LOOKS: Record<Quality, Look> = {
  low: { tree: 18, near: 125, plants: 26, grass: 18, shadowMap: 0, shadowRange: 0, samples: 4, pixels: 1.25, fx: { rain: 1400, snow: 900, debris: 60, motes: 0 } },
  medium: { tree: 30, near: 125, plants: 42, grass: 32, shadowMap: 1024, shadowRange: 36, samples: 4, pixels: 1.25, fx: { rain: 3000, snow: 2000, debris: 120, motes: 0 } },
  high: { tree: 45, near: 125, plants: 60, grass: 46, shadowMap: 2048, shadowRange: 48, samples: 4, pixels: 1.5, fx: { rain: 4500, snow: 3000, debris: 180, motes: 0 } },
};
