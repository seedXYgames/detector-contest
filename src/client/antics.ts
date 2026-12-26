// Le mosse dell'ubriacone: pose chiave degli angoli di busto, gambe e braccia, in radianti.
/** In avanti: busto e testa positivi, cosce e braccia negative. Il ginocchio si piega positivo, il gomito negativo. */
export interface Pose {
  lean: number; roll: number; /** bacino avanti o indietro */ fwd: number; /** salto */ hop: number; /** giro su sé stesso */ spin: number; head: number;
  thL: number; knL: number; thR: number; knR: number;
  /** spalla avanti, in fuori, verso il centro; gomito */ aL: number; outL: number; inL: number; eL: number; aR: number; outR: number; inR: number; eR: number;
}
export type Act = 'sip' | 'toast' | 'jig' | 'doze' | 'fallF' | 'fallB';
export const STAND: Pose = { lean: 0.05, roll: 0, fwd: 0, hop: 0, spin: 0, head: 0.08, thL: -0.05, knL: 0.1, thR: -0.02, knR: 0.08, aL: -0.05, outL: 0.13, inL: 0, eL: -0.25, aR: -0.1, outR: 0.13, inR: 0, eR: -0.85 };
/** Durata di ogni mossa in secondi e istante del tonfo. */
export const LASTS: Record<Act, number> = { sip: 3.2, toast: 5, jig: 6.4, doze: 12, fallF: 6.4, fallB: 7 };
export const THUD: Partial<Record<Act, number>> = { fallF: 0.78, fallB: 0.8, doze: 1.5 };
export const falling = (a: Act | null): boolean => a === 'fallF' || a === 'fallB';

type Key = [number, Partial<Pose>];
const arms = (a: number, e: number, out: number): Partial<Pose> => ({ aL: a, aR: a, eL: e, eR: e, outL: out, outR: out });
const legs = (th: number, kn: number): Partial<Pose> => ({ thL: th, thR: th, knL: kn, knR: kn });
const DRINK: Partial<Pose> = { aR: -1.3, eR: -1.3, inR: -0.62, outR: -0.2, head: -0.3 };
const SQUAT: Partial<Pose> = { lean: 0.75, ...legs(-2.05, 1.9), ...arms(-1.1, -0.5, 0.25), head: -0.3 };
const HALF: Partial<Pose> = { lean: 0.5, thL: -1, knL: 1, thR: -0.8, knR: 0.8, ...arms(-0.7, -0.5, 0.45), head: -0.2 };
const SEAT: Partial<Pose> = { lean: -0.08, thL: -1.45, knL: 0.2, thR: -1.8, knR: 0.95, aL: 0.35, eL: -0.05, outL: 0.35, aR: -0.35, eR: -0.7, fwd: -0.35 };
/** Ogni pose parte da quella in piedi: si scrive solo ciò che cambia. */
const MOVES: Record<Exclude<Act, 'jig'>, Key[]> = {
  sip: [[0, {}], [0.7, DRINK], [1.4, { ...DRINK, head: -0.42 }], [2.2, DRINK], [2.7, { eR: -0.9, head: 0.12, lean: 0.12 }], [3.2, {}]],
  // brinda alla luna con la bottiglia in alto, poi beve
  toast: [[0, {}], [0.6, { aR: -2.75, eR: -0.15, outR: 0.2, aL: -0.5, outL: 1, eL: -0.3, head: -0.35, lean: -0.08, roll: 0.06 }], [1.4, { aR: -2.6, eR: -0.35, outR: 0.35, aL: -0.4, outL: 1.15, eL: -0.3, head: -0.3, lean: -0.05, roll: -0.09 }], [2.2, { aR: -2.8, eR: -0.1, outR: 0.15, aL: -0.6, outL: 0.9, eL: -0.3, head: -0.4, lean: -0.1, roll: 0.08 }], [2.9, DRINK], [4, { ...DRINK, head: -0.42 }], [5, {}]],
  // inciampa, cade lungo, resta lì, si tira su carponi e poi su un ginocchio
  fallF: [[0, {}],
    [0.24, { lean: 0.32, thL: -0.6, knL: 0.3, thR: 0.45, knR: 0.9, ...arms(-1.2, -0.4, 0.55), head: -0.25, fwd: 0.1 }],
    [0.6, { lean: 0.95, thL: 0, knL: 0.5, thR: 0.3, knR: 0.6, ...arms(-2.1, -0.4, 0.4), head: -0.45, fwd: 0.45 }],
    [0.78, { lean: 1.53, ...legs(0, 0.15), ...arms(-2.7, -0.4, 0.45), head: -0.3, fwd: 0.75 }],
    [0.98, { lean: 1.46, ...legs(0, 1), ...arms(-2.6, -0.6, 0.6), head: -0.5, fwd: 0.78 }],
    [1.3, { lean: 1.55, ...legs(0, 0.05), ...arms(-2.65, -0.5, 0.6), head: -0.25, fwd: 0.78 }],
    [1.9, { lean: 1.55, thL: 0, knL: 0.9, thR: 0, knR: 0.1, ...arms(-2.65, -0.5, 0.6), head: -0.25, fwd: 0.78 }],
    [2.4, { lean: 1.55, thL: 0, knL: 0.1, thR: 0, knR: 0.7, ...arms(-2.4, -0.8, 0.6), head: -0.2, fwd: 0.78 }],
    [2.8, { lean: 1.52, ...legs(0, 0.1), ...arms(-1.5, -1.5, 0.4), head: -0.4, fwd: 0.75 }],
    [3.4, { lean: 1.15, ...legs(-0.05, 0.25), ...arms(-1.3, -0.2, 0.15), head: -0.55, fwd: 0.65 }],
    [4, { lean: 1.25, ...legs(-1.25, 1.55), ...arms(-1.3, -0.1, 0.12), head: -0.6, fwd: 0.55 }],
    [4.7, { lean: 0.55, thL: -1.95, knL: 1.45, thR: -0.45, knR: 1.5, aL: -1.05, eL: -0.35, aR: -0.3, eR: -0.8, head: -0.2, fwd: 0.5 }],
    [5.3, { ...HALF, fwd: 0.3 }], [5.8, { lean: -0.14, ...legs(-0.12, 0.2), ...arms(-0.5, -0.4, 0.95), head: 0.2, fwd: 0.12 }], [6.4, {}]],
  // vola all'indietro, gambe all'aria; da sdraiato si concede un sorso
  fallB: [[0, {}],
    [0.25, { lean: -0.25, thL: -0.95, knL: 0.5, thR: -0.1, knR: 0.3, ...arms(-1.6, -0.3, 0.9), head: 0.25, fwd: -0.1 }],
    [0.58, { lean: -0.35, ...legs(-1.1, 0.9), ...arms(-1.7, -0.3, 0.8), head: 0.3, fwd: -0.3 }],
    [0.8, { lean: -0.45, ...legs(-1.25, 0.35), ...arms(-1.2, -0.3, 1), head: 0.35, fwd: -0.45 }],
    [1.15, { lean: -1.48, ...legs(-0.95, 0.5), ...arms(-0.5, -0.3, 1.25), head: 0.3, fwd: -0.5 }],
    [1.65, { lean: -1.52, thL: -0.05, knL: 0.1, thR: -0.6, knR: 1.1, ...arms(-0.1, -0.2, 1.2), head: 0.1, fwd: -0.5 }],
    [2.2, { lean: -1.52, thL: -0.05, knL: 0.1, thR: -0.65, knR: 1.2, ...arms(-0.1, -0.2, 1.1), head: 0.1, fwd: -0.5 }],
    [2.8, { lean: -1.45, thL: -0.05, knL: 0.1, thR: -0.65, knR: 1.2, aL: -0.1, outL: 1.1, eL: -0.2, ...DRINK, head: 0.35, fwd: -0.5 }],
    [3.5, { lean: -1.45, thL: -0.05, knL: 0.1, thR: -0.65, knR: 1.2, aL: -0.1, outL: 1.1, eL: -0.2, ...DRINK, head: 0.25, fwd: -0.5 }],
    [4, { lean: -1.3, ...legs(-0.4, 0.5), ...arms(0.2, -0.6, 0.6), head: 0.45, fwd: -0.5 }],
    [4.6, { ...SEAT, aR: 0.35, eR: -0.1, outR: 0.4, fwd: -0.45 }], [5.4, { ...SQUAT, fwd: -0.35 }], [6, { ...HALF, fwd: -0.18 }], [6.4, { lean: 0.28, ...legs(-0.25, 0.35), ...arms(-0.6, -0.4, 0.8), roll: 0.12 }], [7, {}]],
  // si siede, la testa ciondola, si sveglia di soprassalto
  doze: [[0, {}], [0.8, { ...SQUAT, fwd: -0.15 }], [1.5, SEAT], [2.6, { ...SEAT, head: 0.3 }], [4.2, { ...SEAT, lean: 0.14, head: 0.62, aL: 0 }], [5.4, { ...SEAT, lean: 0.06, head: 0.5, aL: 0 }], [6.6, { ...SEAT, lean: 0.17, head: 0.66, aL: 0 }], [7.8, { ...SEAT, lean: 0.07, head: 0.52, aL: 0 }], [9, { ...SEAT, lean: 0.2, head: 0.7, aL: 0 }],
    [9.2, { ...SEAT, lean: -0.22, head: -0.25, ...arms(-1.2, -0.6, 0.8) }], [10, { ...SEAT, head: 0 }], [10.8, { ...SQUAT, fwd: -0.25 }], [11.4, { ...HALF, fwd: -0.1 }], [12, {}]],
};
const NAMES = Object.keys(STAND) as (keyof Pose)[];
export function blend(a: Pose, b: Pose, k: number): Pose { const o = { ...a }; for (const n of NAMES) o[n] = a[n] + (b[n] - a[n]) * k; return o; }

/** Quattro passi di ballo: calci alternati, saltelli e una giravolta. */
function jig(t: number): Pose {
  const beat = t / 0.4, n = Math.floor(beat), u = beat - n, up = Math.sin(u * Math.PI), left = n % 2 === 0, k = Math.min(1, t * 2, (LASTS.jig - t) * 2), s = Math.sin((beat * Math.PI) / 2);
  const p: Pose = { ...STAND, lean: -0.04, roll: 0.09 * s * k, hop: 0.1 * up * k, head: -0.1, ...arms(-0.9 - 0.4 * up, -0.9, 0.9), aL: -0.9 - 0.5 * s, aR: -0.9 + 0.5 * s };
  Object.assign(p, left ? { thL: -1.05 * up, knL: 0.55 * up + 0.1, knR: 0.12 } : { thR: -1.05 * up, knR: 0.55 * up + 0.1, knL: 0.12 });
  const w = Math.max(0, Math.min(1, (t - 2.4) / 1.6)); p.spin = 2 * Math.PI * w * w * (3 - 2 * w);
  return blend(STAND, p, k);
}
/** Posa della mossa dopo `t` secondi. */
export function posed(act: Act, t: number): Pose {
  if (act === 'jig') return jig(t);
  const keys = MOVES[act]; let i = 1; while (i < keys.length - 1 && keys[i][0] < t) i++;
  const [a, from] = keys[i - 1], [b, to] = keys[i], u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  // verso terra si accelera, il resto parte e arriva dolce
  return blend({ ...STAND, ...from }, { ...STAND, ...to }, falling(act) && b < 0.9 ? u * (0.5 + 0.5 * u) : u * u * (3 - 2 * u));
}
