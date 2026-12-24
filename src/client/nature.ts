// Versi e fondo del bosco, sintetizzati: le stesse ricette di The Dark Seed (gufo, uccelli notturni, volpe, capriolo, rane, grilli).
// Nessun respiro del cercatore: qui non c'è.
const EPS = 0.0001;
const rnd = (a = 1, b = 0): number => b + Math.random() * (a - b);
const pick = (n: number): number => Math.floor(Math.random() * (n + 1));
type Voice = (c: AudioContext, out: AudioNode, t: number, pitch: number, noise: AudioBuffer) => void;

const gain = (c: AudioContext, v: number, out: AudioNode): GainNode => { const g = c.createGain(); g.gain.value = v; g.connect(out); return g; };
function filter(c: AudioContext, type: BiquadFilterType, f: number, q: number, out: AudioNode): BiquadFilterNode {
  const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b;
}
function envelope(g: AudioParam, t: number, dur: number, peak: number, attack: number, hold = 0): void {
  g.setValueAtTime(EPS, t); g.linearRampToValueAtTime(peak, t + attack);
  if (hold) g.setValueAtTime(peak, t + attack + hold);
  g.exponentialRampToValueAtTime(EPS, t + dur);
}
function osc(c: AudioContext, type: OscillatorType, f: number, t: number, dur: number, out: AudioNode | AudioParam): OscillatorNode {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (out instanceof AudioParam) o.connect(out); else o.connect(out);
  o.start(t); o.stop(t + dur + 0.02); return o;
}
interface Note { type?: OscillatorType; f: number; f2: number; dur: number; peak: number; attack: number; hold?: number; vib?: [number, number] }
/** Nota che scivola da f a f2, con vibrato facoltativo. */
function note(c: AudioContext, out: AudioNode, t: number, o: Note): void {
  const g = gain(c, 0, out); envelope(g.gain, t, o.dur, o.peak, o.attack, o.hold);
  const v = osc(c, o.type ?? 'sine', o.f, t, o.dur, g); v.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
  if (o.vib) { const d = c.createGain(); d.gain.value = o.vib[1]; d.connect(v.frequency); osc(c, 'sine', o.vib[0], t, o.dur, d); }
}
function hiss(c: AudioContext, out: AudioNode, t: number, noise: AudioBuffer, o: { dur: number; peak: number; attack: number; f: number; f2?: number; q: number }): void {
  const g = gain(c, 0, out); envelope(g.gain, t, o.dur, o.peak, o.attack);
  const b = filter(c, 'bandpass', o.f, o.q, g), s = c.createBufferSource();
  if (o.f2) { b.frequency.setValueAtTime(o.f, t); b.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur); }
  s.buffer = noise; s.loop = true; s.connect(b); s.start(t, Math.random()); s.stop(t + o.dur + 0.02);
}
/** Verso con "voce": dente di sega raschiato attraverso una formante. */
function call(c: AudioContext, out: AudioNode, t: number, pitch: number, noise: AudioBuffer, o: { f: number; mid?: number; f2: number; dur: number; peak: number; formant: number; q: number; rasp: number; breath: number }): void {
  const g = gain(c, 0, out); envelope(g.gain, t, o.dur, o.peak, o.dur * 0.15, o.dur * 0.3);
  const body = gain(c, 0.6, g), depth = c.createGain(); depth.gain.value = 0.4; depth.connect(body.gain);
  osc(c, 'sawtooth', o.rasp, t, o.dur, depth);
  const v = osc(c, 'sawtooth', o.f * pitch, t, o.dur, filter(c, 'bandpass', o.formant * pitch, o.q, body));
  if (o.mid) v.frequency.linearRampToValueAtTime(o.mid * pitch, t + o.dur * 0.35);
  v.frequency.linearRampToValueAtTime(o.f2 * pitch, t + o.dur);
  hiss(c, body, t, noise, { dur: o.dur, peak: o.breath, attack: o.dur * 0.2, f: o.formant * 1.4 * pitch, q: 1 });
}

const owl: Voice = (c, out, t, pitch, noise) => {
  // "hu… hu-hu… huuu"
  const base = rnd(380, 330) * pitch, lp = filter(c, 'lowpass', 900, 0.7, out);
  for (const [at, dur] of [[0, 0.28], [0.55, 0.16], [0.78, 0.18], [1.2, 0.55]]) {
    note(c, lp, t + at, { type: 'triangle', f: base * 1.04, f2: base * 0.93, dur, peak: 0.6, attack: dur * 0.3, hold: dur * 0.2, vib: [5, 4] });
    hiss(c, lp, t + at, noise, { dur, peak: 0.04, attack: dur * 0.3, f: base, q: 4 });
  }
};
const nightbird: Voice = (c, out, t, pitch) => {
  const lp = filter(c, 'lowpass', 2600, 0.7, out), base = rnd(1000, 760) * pitch;
  for (let i = 0, at = 0, n = 2 + pick(2); i < n; i++) {
    const dur = rnd(0.72, 0.42), f = base * (1 - i * 0.07);
    note(c, lp, t + at, { f: f * 1.22, f2: f * 0.72, dur, peak: 0.5, attack: dur * 0.12, hold: dur * 0.25, vib: [rnd(23, 17), 28] });
    at += dur + rnd(0.49, 0.14);
  }
};
const screech: Voice = (c, out, t, pitch, noise) => {
  const dur = rnd(1.6, 0.9);
  call(c, out, t, pitch, noise, { f: 1500, mid: rnd(2400, 2100), f2: 1700, dur, peak: 0.42, formant: 2600, q: 1.6, rasp: 95, breath: 0.5 });
  hiss(c, out, t, noise, { dur, peak: 0.16, attack: dur * 0.2, f: 3000 * pitch, f2: 3900 * pitch, q: 2.5 });
};
const fox: Voice = (c, out, t, pitch, noise) => {
  for (let i = 0, at = 0, n = 1 + pick(2); i < n; i++) {
    const dur = rnd(0.65, 0.4);
    call(c, out, t + at, pitch, noise, { f: 650, mid: rnd(1350, 1150), f2: 560, dur, peak: 0.6, formant: 1600, q: 2.5, rasp: 65, breath: 0.15 });
    at += dur + rnd(0.75, 0.25);
  }
};
const deer: Voice = (c, out, t, pitch, noise) => {
  for (let i = 0, n = 1 + pick(1); i < n; i++) call(c, out, t + i * 1.3, pitch, noise, { f: 250, f2: 165, dur: 0.24, peak: 0.7, formant: 620, q: 2, rasp: 38, breath: 0.2 });
};
const crows: Voice = (c, out, t, pitch, noise) => {
  for (let i = 0, at = 0, n = 4 + pick(3); i < n; i++) {
    const dur = rnd(0.27, 0.17), f = rnd(490, 400);
    call(c, out, t + at, pitch, noise, { f, mid: f * 1.12, f2: f * 0.8, dur, peak: rnd(0.7, 0.45), formant: rnd(1650, 1350), q: 2.2, rasp: 75, breath: 0.12 });
    at += dur + rnd(0.36, 0.06);
  }
};
const frog: Voice = (c, out, t, k) => {
  const pitch = k * rnd(1.2, 0.85);
  for (let i = 0, n = 1 + pick(1); i < n; i++) {
    const dur = rnd(0.32, 0.2), at = t + i * 0.42, g = gain(c, 0, out); envelope(g.gain, at, dur, 0.6, 0.03, dur * 0.5);
    const a = gain(c, 0.5, g), d = c.createGain(); d.gain.value = 0.5; d.connect(a.gain); osc(c, 'square', 25, at, dur, d);
    const v = osc(c, 'sawtooth', 105 * pitch, at, dur, filter(c, 'bandpass', 1050 * pitch, 5, a)); v.frequency.exponentialRampToValueAtTime(92 * pitch, at + dur);
    v.connect(filter(c, 'bandpass', 2300 * pitch, 6, gain(c, 0.4, a)));
  }
};
const chirp: Voice = (c, out, t, pitch) => {
  const base = rnd(4600, 2200) * pitch, trill = Math.random() < 0.3;
  for (let i = 0, at = 0, n = 2 + pick(4); i < n; i++) {
    const dur = trill ? 0.05 : rnd(0.16, 0.06), f = base * (trill ? 1 : rnd(1.3, 0.8));
    note(c, out, t + at, { f, f2: f * rnd(1.3, 0.8), dur, peak: 0.4, attack: dur * 0.25 });
    at += dur + (trill ? 0.02 : rnd(0.12, 0.03));
  }
};

/** Quanto è presente ogni gruppo di suoni adesso, 0..1. */
export interface Wilds { day: number; wind: number; rain: number; /** metri dall'acqua più vicina, chiesti solo quando servono */ water: () => number; snow: boolean; /** metri dalla fontana della piazza */ fountain?: number }

export class Nature {
  private crickets: GainNode; private leaves: GainNode; private stream: GainNode;
  private last = 0;
  constructor(private c: AudioContext, private out: AudioNode, private noise: AudioBuffer) {
    this.crickets = gain(c, 0, out); this.leaves = gain(c, 0, out); this.stream = gain(c, 0, out);
    const drone = (type: OscillatorType, f: number, to: AudioNode | AudioParam): void => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; if (to instanceof AudioParam) o.connect(to); else o.connect(to); o.start(); };
    const sway = (f: number, depth: number, to: AudioParam): void => { const g = c.createGain(); g.gain.value = depth; g.connect(to); drone('sine', f, g); };
    const wash = (rate: number, to: AudioNode): void => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random()); };
    // grilli: treni di impulsi su portanti acute, leggermente scordati fra loro
    for (let i = 0; i < 5; i++) {
      const pan = c.createStereoPanner(); pan.pan.value = i * 0.4 - 0.8; pan.connect(gain(c, rnd(0.55, 0.3), this.crickets));
      const gate = gain(c, 0.45, pan), depth = c.createGain(); depth.gain.value = 0.45; depth.connect(gate.gain);
      const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 14; soft.connect(depth); drone('square', rnd(1.35, 0.45), soft);
      const pulse = gain(c, 0.5, gate), f = rnd(5400, 3900); sway(rnd(38, 24), 0.5, pulse.gain); drone('sine', f, pulse); drone('sine', f * 2.01, gain(c, 0.12, pulse));
    }
    const lv = gain(c, 0.5, this.leaves); wash(1.13, filter(c, 'highpass', 2600, 0.5, lv)); sway(0.127, 0.3, lv.gain); sway(0.31, 0.15, lv.gain);
    const gurgle = filter(c, 'bandpass', 1500, 1.2, gain(c, 0.35, this.stream)); wash(1.07, gurgle); sway(0.37, 500, gurgle.frequency);
    wash(0.6, filter(c, 'lowpass', 700, 0.5, gain(c, 0.35, this.stream)));
  }

  /** Un verso da un punto qualsiasi attorno, più cupo e debole se lontano. */
  private play(v: Voice, vol: number, near: number, far: number): void {
    const d = rnd(far, near), c = this.c, pan = c.createStereoPanner();
    pan.pan.value = rnd(0.85, -0.85); pan.connect(this.out);
    v(c, filter(c, 'lowpass', 9000 / (1 + d / 28), 0.5, gain(c, (vol * 14) / (14 + d), pan)), c.currentTime + 0.03, rnd(1.12, 0.9), this.noise);
  }

  update(w: Wilds): void {
    const now = this.c.currentTime;
    if (now - this.last < 0.25) return;
    const dt = Math.min(1, now - this.last); this.last = now;
    const night = 1 - w.day, dry = (1 - 0.92 * w.rain) * (w.snow ? 0 : 1), bank = Math.max(0, 1 - w.water() / 60);
    this.crickets.gain.setTargetAtTime(0.028 * night * dry * (1 - 0.35 * w.wind), now, 2);
    this.leaves.gain.setTargetAtTime(0.05 * w.wind ** 0.9, now, 2);
    this.stream.gain.setTargetAtTime(Math.max(0.09 * bank * bank, 0.11 * Math.max(0, 1 - (w.fountain ?? 99) / 16) ** 2), now, 0.6);
    const often = (perMinute: number): boolean => Math.random() < (perMinute / 60) * dt, calm = (1 - 0.75 * w.rain) * (1 - 0.55 * w.wind);
    if (often(3 * night * calm)) this.play(owl, 0.42, 25, 90);
    if (often(0.9 * night * calm)) this.play(nightbird, 0.3, 30, 100);
    if (often(0.5 * night * calm)) this.play(screech, 0.24, 40, 110);
    if (often(0.7 * (0.25 + 0.75 * night) * calm)) this.play(fox, 0.3, 40, 110);
    if (often(0.5 * calm)) this.play(deer, 0.34, 40, 110);
    if (often(0.9 * w.day * calm)) this.play(crows, 0.26, 40, 120);
    if (often(26 * w.day * calm)) this.play(chirp, 0.16, 8, 45);
    if (often(40 * bank * night * dry)) this.play(frog, 0.26, 8, 40);
  }
}
