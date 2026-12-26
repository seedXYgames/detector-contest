// Musiche dei ritrovamenti, generate dal codice: più il pezzo è raro, più l'orchestra cresce.
import type { Rarity } from '../shared/catalog';

type Tune = Exclude<Rarity, 'junk' | 'common' | 'lore'>;
/** [nota MIDI, battuta d'inizio, durata in battute] */
type Note = [number, number, number];
interface Score {
  /** secondi per battuta */
  beat: number;
  /** accordi tenuti da archi e, nei brani maggiori, coro */
  chords: [number[], number, number][];
  brass?: Note[]; bells?: Note[]; drums?: Note[];
  /** crescendo di piatti: inizio e colpo finale */
  swells?: [number, number][];
  choir?: boolean;
  /** battute totali, senza la coda */
  end: number;
}

// Re maggiore: gli stessi accordi tornano nei quattro brani, sempre più larghi
const D = [50, 57, 62, 66], G = [43, 50, 59, 62], A = [45, 52, 61, 64], Bm = [47, 54, 59, 62], Em = [52, 55, 59, 64];
/** Timpani su una battuta di quattro: accento, risposta, rincorsa. */
const march = (root: number, at: number): Note[] => [[root, at, 1.2], [root, at + 2, 0.7], [root, at + 3, 0.5], [root, at + 3.5, 0.5]];
const THEME: Note[] = [[71, 0, 1.5], [74, 1.5, 0.5], [78, 2, 2], [76, 4, 1], [74, 5, 1], [71, 6, 2], [69, 8, 1], [74, 9, 1], [78, 10, 2], [76, 12, 1], [73, 13, 1], [81, 14, 2]];
const later = (l: Note[], by: number, up = 0): Note[] => l.map(([m, at, d]) => [m + up, at + by, d]);

const SCORES: Record<Tune, Score> = {
  // un arpeggio luminoso
  uncommon: { beat: 0.13, chords: [[[62, 66, 69], 0, 8]], bells: [[74, 0, 5], [78, 1, 5], [81, 2, 5], [86, 3, 7]], end: 9 },
  // squillo di ottoni con timpani
  rare: {
    beat: 0.22, chords: [[D, 0, 4], [G, 4, 2], [D, 6, 6]], end: 12,
    brass: [[69, 0, 1], [69, 1, 0.5], [69, 1.5, 0.5], [74, 2, 2], [78, 4, 2], [81, 6, 5]],
    bells: [[86, 6, 5], [90, 7, 5], [93, 8, 5]], drums: [[38, 2, 1.5], [43, 4, 1.5], [38, 6, 3]], swells: [[3, 6]],
  },
  // marcia con archi, coro e tema completo
  exceptional: {
    beat: 0.24, choir: true, end: 24, chords: [[Bm, 0, 4], [G, 4, 4], [D, 8, 4], [A, 12, 4], [[38, ...D, 74], 16, 8]],
    brass: [...THEME, [86, 16, 7], [78, 16, 7]], bells: [[86, 16, 6], [90, 17, 6], [93, 18, 6], [98, 19, 6]],
    drums: [...march(35, 0), ...march(43, 4), ...march(38, 8), ...march(45, 12), [38, 16, 4]], swells: [[12, 16]],
  },
  // rullo, tema, risposta che sale e finale a piena orchestra
  unique: {
    beat: 0.25, choir: true, end: 48,
    chords: [[[38, 45], 0, 4], [Bm, 4, 4], [G, 8, 4], [D, 12, 4], [A, 16, 4], [Em, 20, 4], [G, 24, 4], [A, 28, 4], [[...A, 69, 73], 32, 4], [[38, ...D, 74, 78], 36, 12]],
    brass: [...later(THEME, 4), ...later(THEME, 4, -12), [79, 20, 2], [78, 22, 1], [76, 23, 1], [74, 24, 1], [79, 25, 1], [83, 26, 2], [81, 28, 2], [85, 30, 2], [88, 32, 2], [85, 34, 1], [81, 35, 1], [71, 20, 4], [74, 26, 2], [73, 28, 4], [76, 32, 4], [86, 36, 11], [81, 36, 11], [78, 36, 11]],
    bells: [[86, 36, 8], [90, 37, 8], [93, 38, 8], [98, 39, 8], [93, 40, 8], [98, 41, 8], [102, 42, 8]],
    drums: [...Array.from({ length: 16 }, (_, i): Note => [38, i / 4, 0.4]), ...march(35, 4), ...march(43, 8), ...march(38, 12), ...march(45, 16), ...march(40, 20), ...march(43, 24), ...march(45, 28), ...march(45, 32), [38, 36, 4], [38, 38, 2], [38, 40, 5]],
    swells: [[0, 4], [16, 20], [30, 36]],
  },
};
const RANK: Tune[] = ['uncommon', 'rare', 'exceptional', 'unique'];
const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export class Music {
  private hall: ConvolverNode;
  private now: { bus: GainNode; rank: number; until: number; level: number } | null = null;

  constructor(private c: AudioContext, private out: AudioNode, private noise: AudioBuffer) {
    // riverbero di una grande sala
    const n = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    this.hall = c.createConvolver(); this.hall.buffer = b;
    const wet = c.createGain(); wet.gain.value = 0.35;
    this.hall.connect(wet).connect(out);
  }

  /** Un brano alla volta: uno più raro interrompe quello in corso, gli altri aspettano il prossimo ritrovamento. */
  play(r: Tune, volume = 1): void {
    const c = this.c, t = c.currentTime + 0.03, rank = RANK.indexOf(r), s = SCORES[r], level = volume * 0.7;
    if (this.now && t < this.now.until) { if (this.now.rank >= rank) return; this.now.bus.gain.setTargetAtTime(0, t, 0.08); }
    const bus = c.createGain(), end = t + s.end * s.beat;
    bus.gain.value = level; bus.connect(this.out); bus.connect(this.hall);
    this.now = { bus, rank, until: end, level };
    setTimeout(() => bus.disconnect(), (s.end * s.beat + 3) * 1000);
    const at = (b: number) => t + b * s.beat;
    for (const [notes, b, d] of s.chords) for (const m of notes) { this.pad(bus, hz(m), at(b), d * s.beat, 0.028, 900 + 350 * rank); if (s.choir) this.choir(bus, hz(m + 12), at(b), d * s.beat, 0.012 + 0.005 * rank); }
    for (const [m, b, d] of s.brass ?? []) this.brass(bus, hz(m), at(b), d * s.beat, 0.05);
    for (const [m, b, d] of s.bells ?? []) this.bell(bus, hz(m), at(b), d * s.beat, 0.06);
    for (const [m, b, d] of s.drums ?? []) this.drum(bus, hz(m), at(b), d * s.beat, d < 0.5 ? 0.12 + 0.05 * b : 0.38);
    for (const [a, b] of s.swells ?? []) this.cymbal(bus, at(a), at(b), 0.05 + 0.02 * rank);
  }
  /** Mentre il detector parla la musica si abbassa. */
  duck(talking: boolean): void { if (this.now && this.c.currentTime < this.now.until) this.now.bus.gain.setTargetAtTime(this.now.level * (talking ? 0.4 : 1), this.c.currentTime, 0.15); }

  /** Inviluppo: salita, tenuta, coda. */
  private env(to: AudioNode, t: number, d: number, vol: number, up: number, down: number): GainNode {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(up, d * 0.6)); g.gain.setValueAtTime(vol, t + Math.max(d, up)); g.gain.setTargetAtTime(0, t + Math.max(d, up), down / 3);
    g.connect(to);
    return g;
  }
  private osc(type: OscillatorType, f: number, detune: number, t: number, stop: number, to: AudioNode): OscillatorNode {
    const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.connect(to); o.start(t); o.stop(stop);
    return o;
  }
  private filter(type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }

  private pad(to: AudioNode, f: number, t: number, d: number, vol: number, bright: number): void {
    const lp = this.filter('lowpass', bright, 0.5, this.env(to, t, d, vol, 0.18, 0.7));
    for (const c of [-7, 7]) this.osc('sawtooth', f, c, t, t + d + 1.2, lp);
  }
  private brass(to: AudioNode, f: number, t: number, d: number, vol: number): void {
    const lp = this.filter('lowpass', f * 1.4, 0.9, this.env(to, t, d * 0.92, vol, 0.035, 0.3));
    // il suono si apre all'attacco, come uno squillo
    lp.frequency.setValueAtTime(f * 1.4, t); lp.frequency.linearRampToValueAtTime(Math.min(9000, f * 6), t + 0.07); lp.frequency.setTargetAtTime(Math.min(7000, f * 3.4), t + 0.09, 0.2);
    for (const c of [-5, 4]) this.osc('sawtooth', f, c, t, t + d + 0.6, lp);
    this.osc('triangle', f / 2, 0, t, t + d + 0.6, lp);
  }
  /** Voci: due formanti della «a» su un'onda ricca, con un filo di vibrato. */
  private choir(to: AudioNode, f: number, t: number, d: number, vol: number): void {
    const g = this.env(to, t, d, vol, 0.3, 0.9), wob = this.c.createGain(); wob.gain.value = 9;
    this.osc('sine', 5.2, 0, t, t + d + 1.4, wob);
    for (const [form, q] of [[760, 5], [1150, 7]]) { const b = this.filter('bandpass', form, q, g); for (const c of [-9, 8]) wob.connect(this.osc('sawtooth', f, c, t, t + d + 1.4, b).detune); }
  }
  private bell(to: AudioNode, f: number, t: number, d: number, vol: number): void {
    for (const [k, v] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
      const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + d / k + 0.3); g.connect(to);
      this.osc('sine', f * k, 0, t, t + d / k + 0.35, g);
    }
  }
  private drum(to: AudioNode, f: number, t: number, d: number, vol: number): void {
    const len = Math.max(0.25, d), g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + len + 0.3); g.connect(to);
    const o = this.osc('sine', f * 1.9, 0, t, t + len + 0.35, g); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    this.hiss(t, 0.09, this.filter('lowpass', 700, 0.5, this.env(to, t, 0.02, vol * 0.7, 0.004, 0.09)));
  }
  private cymbal(to: AudioNode, from: number, hit: number, vol: number): void {
    const g = this.c.createGain(); g.gain.setValueAtTime(0.0004, from); g.gain.exponentialRampToValueAtTime(vol, hit); g.gain.setValueAtTime(vol * 1.5, hit + 0.005); g.gain.exponentialRampToValueAtTime(0.0004, hit + 1.8); g.connect(to);
    this.hiss(from, hit - from + 1.8, this.filter('highpass', 5200, 0.4, g));
  }
  private hiss(t: number, d: number, to: AudioNode): void { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.connect(to); s.start(t, Math.random()); s.stop(t + d + 0.1); }
}
