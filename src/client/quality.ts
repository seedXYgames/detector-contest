// Preset grafici: raggi del dettaglio (m), ombre, particelle, levigatura dei bordi e densità massima dei pixel.
export type Quality = 'low' | 'medium' | 'high';
export interface Look {
  /** Entro `tree` tutte le fronde, entro `near` gli stessi alberi con meno facce, oltre un quadro per albero. */
  tree: number; near: number; plants: number; grass: number;
  shadowMap: number; shadowRange: number; /** cascate del sole e bordi che si ammorbidiscono allontanandosi da chi fa ombra */ cascades: number; contact: boolean; samples: number; pixels: number;
  /** Occlusione nelle fessure: campioni per punto (0 = spenta). */ ssao: number;
  /** Riflessi dell'acqua: lato rispetto allo schermo (0 = spenti) e portata degli oggetti riflessi. */ mirror: number; mirrorRange: number;
  /** Nebbia volumetrica: passi lungo lo sguardo (0 = spenta) e lato rispetto allo schermo. */ fog: number; fogSize: number;
  fx: { rain: number; snow: number; debris: number; motes: number };
}
export const LOOKS: Record<Quality, Look> = {
  low: { tree: 18, near: 60, plants: 26, grass: 18, shadowMap: 0, shadowRange: 0, cascades: 0, contact: false, samples: 1, pixels: 1, ssao: 0, mirror: 0, mirrorRange: 0, fog: 0, fogSize: 0.25, fx: { rain: 1400, snow: 900, debris: 60, motes: 0 } },
  medium: { tree: 30, near: 90, plants: 42, grass: 32, shadowMap: 1024, shadowRange: 60, cascades: 2, contact: false, samples: 4, pixels: 1.25, ssao: 7, mirror: 0.5, mirrorRange: 45, fog: 10, fogSize: 0.25, fx: { rain: 3000, snow: 2000, debris: 120, motes: 0 } },
  high: { tree: 45, near: 125, plants: 60, grass: 46, shadowMap: 2048, shadowRange: 110, cascades: 4, contact: true, samples: 4, pixels: 1.5, ssao: 12, mirror: 0.5, mirrorRange: 120, fog: 18, fogSize: 0.5, fx: { rain: 4500, snow: 3000, debris: 180, motes: 0 } },
};
