// Suoni generati dal codice: toni del detector, pinpointer, scavo, ambiente, celebrazioni.
import type { Rarity } from '../shared/catalog';
import { toneOf } from '../shared/signal';
import { Music } from './music';
import { Nature, type Wilds } from './nature';

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  /** l'ambiente si abbassa quando lo strumento parla */
  private world!: GainNode;
  private iron!: { o: OscillatorNode; g: GainNode };
  private good!: { o: OscillatorNode; o2: OscillatorNode; g: GainNode };
  private wind!: GainNode; private rain!: GainNode;
  /** motore elettrico del caddy */
  private motor!: { o: OscillatorNode; g: GainNode };
  private noise!: AudioBuffer; private scrub!: GainNode;
  private music: Music | null = null;
  private nextPulse = 0;
  private nature: Nature | null = null;
  private volume = 0.7;

  /** I browser permettono l'audio solo dopo un gesto del giocatore. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = this.volume;
    const lim = c.createDynamicsCompressor();
    this.master.connect(lim).connect(c.destination);
    this.world = c.createGain(); this.world.connect(this.master);

    const gi = c.createGain(); gi.gain.value = 0;
    const oi = c.createOscillator(); oi.type = 'sawtooth'; oi.frequency.value = 110;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    oi.connect(lp).connect(gi).connect(this.master); oi.start();
    this.iron = { o: oi, g: gi };
    const gg = c.createGain(); gg.gain.value = 0;
    const og = c.createOscillator(); og.type = 'triangle';
    const o2 = c.createOscillator(); o2.type = 'sine';
    const h = c.createGain(); h.gain.value = 0.25;
    og.connect(gg); o2.connect(h).connect(gg); gg.connect(this.master); og.start(); o2.start();
    this.good = { o: og, o2, g: gg };

    const gm = c.createGain(); gm.gain.value = 0;
    const om = c.createOscillator(); om.type = 'sawtooth'; om.frequency.value = 60;
    const lm = c.createBiquadFilter(); lm.type = 'lowpass'; lm.frequency.value = 420;
    om.connect(lm).connect(gm).connect(this.world); om.start();
    this.motor = { o: om, g: gm };

    const n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.music = new Music(c, this.master, n); this.nature = new Nature(c, this.world, n);
    const loop = (type: BiquadFilterType, f: number, q: number) => {
      const s = c.createBufferSource(); s.buffer = n; s.loop = true;
      const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(b).connect(g).connect(this.world); s.start();
      return g;
    };
    this.wind = loop('lowpass', 320, 0.4);
    this.rain = loop('bandpass', 3200, 0.3); this.scrub = loop('bandpass', 760, 0.9);
  }
  setVolume(v: number): void { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }

  /** Lettura del detector: ferro e tono buono possono sovrapporsi. */
  signal(id: number, strength: number, good: number, at = 0): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const s = Math.min(1, strength * 1.1) ** 0.6;
    // il tono di una fascia si sente solo se la sua quota conta davvero
    const gg = strength > 0 && good > 0.15 ? s * good : 0, gi = strength > 0 && good < 0.85 ? s * (1 - good) : 0;
    if (id > 35) { const f = toneOf(id); this.good.o.frequency.setTargetAtTime(f, t, 0.006); this.good.o2.frequency.setTargetAtTime(f * 2, t, 0.006); }
    else if (id > 0) this.iron.o.frequency.setTargetAtTime(toneOf(id), t, 0.006);
    this.good.g.gain.setTargetAtTime(gg * 0.32, t, 0.008);
    this.iron.g.gain.setTargetAtTime(gi * 0.3, t, 0.008);
  }
  quiet(): void { this.signal(0, 0, 0); }

  /** Impulsi del pinpointer: più vicino, più rapidi. Restituisce true a ogni impulso. */
  pin(v: number): boolean {
    const t = performance.now();
    if (v < 0.02) { this.nextPulse = 0; return false; }
    if (t < this.nextPulse) return false;
    this.nextPulse = t + 560 * (1 - v) ** 1.4 + 55;
    this.blip(620 + 700 * v, 0.045, 0.16, 'square');
    return true;
  }

  private blip(f: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, to = this.master): void {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(f: number, dur: number, vol: number, at = 0): void {
    const c = this.ctx; if (!c) return;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = this.noise; b.type = 'lowpass'; b.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(b).connect(g).connect(this.world); s.start(t, Math.random()); s.stop(t + dur);
  }
  thunder(distance: number, delay: number, pan: number, power: number, inside: boolean): void {
    const c = this.ctx;
    if (!c) return;
    const near = 1 / (1 + distance / 700), level = (.34 + power * .66) * (inside ? .46 : 1);
    const start = c.currentTime + delay;
    const layer = (offset: number, hz: number, endHz: number, gain: number, width: number, envelope: number[]) => {
      const t = start + offset, source = c.createBufferSource(), low = c.createBiquadFilter();
      const high = c.createBiquadFilter(), amp = c.createGain(), stereo = c.createStereoPanner();
      source.buffer = this.noise; source.loop = true;
      source.playbackRate.setValueAtTime(.8 + Math.random() * .28, t);
      source.playbackRate.exponentialRampToValueAtTime(.53, t + width);
      high.type = 'highpass'; high.frequency.value = 32;
      low.type = 'lowpass'; low.Q.value = 1.8;
      low.frequency.setValueAtTime(hz * (inside ? .64 : 1), t);
      low.frequency.exponentialRampToValueAtTime(endHz, t + width);
      stereo.pan.setValueAtTime(pan * .72, t);
      stereo.pan.linearRampToValueAtTime(pan * .18 + Math.random() * .54 - .27, t + width);
      amp.gain.setValueCurveAtTime(Float32Array.from(envelope, v => v * gain * level), t, width);
      source.connect(high).connect(low).connect(amp).connect(stereo).connect(this.world);
      source.start(t, Math.random() * 1.9); source.stop(t + width);
    };
    layer(0, 220 + 3800 * near ** 2, 120, .82 * near ** 1.4, .19, [0,1,.52,.33,.41,.22,.11,.08,.04,0]);
    layer(.025, 510 + 500 * near, 76, .9 * near, 1.35, [0,1,.69,.85,.58,.51,.28,.31,.16,.07,0]);
    layer(.05, 165, 49, .54 + near, 4.7, [0,.9,1,.65,.87,.61,.41,.55,.44,.49,.3,.2,.29,.12,.08,.04,0]);
    layer(.33, 235, 65, .34 + near * .28, 5.8, [0,.54,.27,.68,.46,.38,.55,.28,.13,.19,.09,.04,0]);
  }

  dig(): void { this.burst(900, 0.16, 0.5); this.burst(2600, 0.22, 0.14, 0.09); }
  /** Corda che fischia, tonfo in acqua, ferro contro ferro, corda che scorre, scricchiola e molla. */
  throwLine(): void { this.burst(1800, 0.3, 0.16, 0.24); this.burst(3200, 0.24, 0.07, 0.34); }
  splash(k = 1): void { this.burst(420, 0.3, 0.6 * k); this.burst(2600, 0.42, 0.3 * k, 0.03); for (let i = 0; i < 4; i++) this.blip(500 + Math.random() * 700, 0.07, 0.03 * k, 'sine', 0.2 + i * 0.09); }
  clank(k: number): void { this.burst(3800, 0.05, 0.5 * k); [1, 2.31, 3.9].forEach((m, i) => this.blip((k < 1 ? 210 : 640) * m, 0.4 - i * 0.1, 0.12 / (i + 1), i ? 'sine' : 'triangle')); }
  reel(): void { this.burst(1500, 0.06, 0.07); }
  creak(k: number): void { this.blip(120 + 90 * k, 0.09, 0.035 + 0.04 * k, 'sawtooth'); }
  slip(): void { this.blip(520, 0.12, 0.1, 'triangle'); this.blip(260, 0.24, 0.1, 'triangle', 0.08); this.burst(600, 0.25, 0.3, 0.05); }
  /** La punta del pinpointer contro la terra. */
  prod(k: number): void { this.burst(420 + 300 * k, 0.07, 0.1 + 0.2 * k); this.burst(2400, 0.04, 0.05 * k, 0.012); }
  cover(): void { for (let i = 0; i < 3; i++) this.burst(700, 0.2, 0.35, i * 0.14); }
  step(): void { this.burst(500, 0.07, 0.07); }
  /** Ronzio del caddy secondo la velocità, 0..1; null = a piedi. */
  drive(v: number | null): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.motor.o.frequency.setTargetAtTime(58 + 190 * (v ?? 0), t, 0.08); this.motor.g.gain.setTargetAtTime(v === null ? 0 : 0.012 + 0.07 * v, t, 0.08);
  }
  bump(k = 1): void { this.burst(260, 0.18, 0.5 * k); this.burst(1900, 0.09, 0.3 * k, 0.01); this.blip(92, 0.16, 0.2 * k, 'triangle', 0, this.world); }
  /** Caddy che appare o svanisce. */
  puff(k = 1): void { if (k < 0.02) return; this.burst(480, 0.34, 0.9 * k); this.burst(1700, 0.5, 0.3 * k, 0.03); this.blip(190, 0.2, 0.12 * k, 'sine', 0, this.world); this.blip(640, 0.14, 0.05 * k, 'sine', 0.06, this.world); }
  /** Fiasco: singhiozzo, tonfo e russata, più piano da lontano. */
  drunk(what: 'hic' | 'thud' | 'snore', k: number): void {
    if (k < 0.02) return;
    if (what === 'thud') { this.burst(210, 0.26, 0.75 * k); this.burst(1200, 0.12, 0.22 * k, 0.02); this.blip(74, 0.2, 0.26 * k, 'triangle', 0, this.world); this.blip(1900, 0.12, 0.03 * k, 'sine', 0.05, this.world); }
    else if (what === 'hic') { this.blip(250, 0.06, 0.11 * k, 'triangle', 0, this.world); this.blip(410, 0.09, 0.13 * k, 'triangle', 0.045, this.world); this.burst(1500, 0.05, 0.1 * k, 0.04); }
    else { this.burst(300, 0.85, 0.3 * k); this.blip(82, 0.7, 0.07 * k, 'sawtooth', 0, this.world); this.burst(900, 0.5, 0.06 * k, 1.1); }
  }
  /** Gomme che strisciano sulla terra, 0..1. */
  skid(k: number): void { if (this.ctx) this.scrub.gain.setTargetAtTime(0.42 * k, this.ctx.currentTime, k ? 0.03 : 0.09); }
  /** Clacson a due note, più piano da lontano. */
  horn(k = 1): void {
    const c = this.ctx; if (!c || k < 0.02) return;
    const g = c.createGain(), f = c.createBiquadFilter(), t = c.currentTime; f.type = 'lowpass'; f.frequency.value = 900 + 1900 * k; f.Q.value = 1.4;
    for (const at of [0, 0.17]) { const end = at ? 0.5 : 0.11; g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(0.2 * k, t + at + 0.012); g.gain.setValueAtTime(0.2 * k, t + at + end - 0.05); g.gain.linearRampToValueAtTime(0.0001, t + at + end); }
    for (const [hz, kind] of [[415, 'sawtooth'], [523, 'square']] as const) { const o = c.createOscillator(); o.type = kind; o.frequency.setValueAtTime(hz * 0.97, t); o.frequency.linearRampToValueAtTime(hz, t + 0.03); o.connect(f); o.start(t); o.stop(t + 0.75); }
    f.connect(g).connect(this.master);
  }
  /** Vecchio televisore che si spegne: scatto, tonfo del tubo, fischio che precipita e statica che svanisce. */
  switchOff(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    this.burst(9000, 0.03, 0.8); this.burst(7000, 0.5, 0.3, 0.02); this.burst(200, 0.32, 0.9, 0.03);
    const fall = (type: OscillatorType, from: number, to: number, at: number, dur: number, vol: number) => {
      const o = c.createOscillator(), g = c.createGain(), s = t + at; o.type = type; o.frequency.setValueAtTime(from, s); o.frequency.exponentialRampToValueAtTime(to, s + dur);
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(vol, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, s + dur); o.connect(g).connect(this.world); o.start(s); o.stop(s + dur + 0.02);
    };
    fall('sine', 130, 34, 0.02, 0.42, 0.5); fall('sawtooth', 5200, 90, 0.02, 0.36, 0.07); fall('sine', 9800, 700, 0.04, 0.75, 0.05);
    for (let i = 0; i < 7; i++) this.burst(8200, 0.012 + Math.random() * 0.02, 0.22 * (1 - i / 8), 0.45 + i * 0.07 + Math.random() * 0.05);
  }
  /** Interruttore della torcia: due scatti metallici. */
  torch(): void { this.burst(6500, 0.018, 0.5); this.blip(3400, 0.014, 0.05, 'square'); this.burst(5200, 0.014, 0.25, 0.032); this.blip(2700, 0.012, 0.025, 'square', 0.032); }
  click(): void { this.blip(900, 0.05, 0.06, 'triangle'); }
  /** Mantice e martello del fabbro: ogni colpo suona un po' più acuto. */
  bellows(): void { this.burst(520, 0.55, 0.32); this.burst(1500, 0.45, 0.1, 0.05); }
  hammer(i: number): void {
    const f = 430 + i * 70;
    this.burst(5200, 0.05, 0.7); this.burst(240, 0.14, 0.7);
    [1, 2.76, 5.4, 8.93].forEach((k, n) => this.blip(f * k, [0.75, 0.5, 0.28, 0.14][n], [0.13, 0.09, 0.05, 0.03][n], n ? 'sine' : 'triangle'));
  }
  /** Riuscito: accordo che sale, più ricco ai livelli alti. */
  forged(level: number): void {
    const root = 330 * 2 ** (Math.min(level, 9) / 24), notes = [0, 4, 7, 12, 16, 19, 24].slice(0, 4 + Math.ceil(level / 3));
    this.burst(6800, 0.5, 0.22);
    notes.forEach((n, i) => { const f = root * 2 ** (n / 12); this.blip(f, 0.55, 0.12, 'triangle', i * 0.075); this.blip(f * 2, 0.4, 0.04, 'sine', i * 0.075); });
    const end = notes.length * 0.075 + 0.06;
    for (const n of [0, 7, 12, 16]) this.blip(root * 2 ** (n / 12), 1.5, 0.085, 'triangle', end);
    for (let i = 0; i < 3 + level; i++) this.blip(root * 2 ** ([24, 28, 31, 36][i % 4] / 12), 0.35, 0.028, 'sine', end + 0.1 + i * 0.07);
  }
  /** Fallito: lo schianto, tre note che scendono, il vapore. */
  cracked(): void {
    this.burst(7000, 0.09, 0.9); this.burst(170, 0.55, 0.95); this.burst(2400, 0.2, 0.4, 0.07);
    [233, 196, 147].forEach((f, i) => { this.blip(f, 0.42, 0.075, 'sawtooth', 0.18 + i * 0.2); this.blip(f / 2, 0.5, 0.1, 'triangle', 0.18 + i * 0.2); });
    this.burst(9000, 1.3, 0.2, 0.16);
  }
  coins(): void { [1200, 1600, 2100].forEach((f, i) => this.blip(f, 0.18, 0.09, 'triangle', i * 0.06)); }

  /** Rottami e comuni: due note appena raccolti. Dal non comune in su una musica sempre più grande. */
  celebrate(r: Rarity, level = 1): void {
    if (r === 'junk' || r === 'common') (r === 'junk' ? [180, 150] : [523, 659]).forEach((f, i) => this.blip(f, 0.3, 0.08, 'triangle', i * 0.09));
    else this.music?.play(r === 'lore' ? 'unique' : r, level);
  }

  ambience(w: Wilds, talking: boolean): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    this.world.gain.setTargetAtTime(talking ? 0.35 : 1, t, 0.15);
    this.music?.duck(talking);
    this.wind.gain.setTargetAtTime(0.03 + w.wind * 0.22, t, 1);
    this.rain.gain.setTargetAtTime(w.rain * 0.12, t, 1);
    this.nature?.update(w);
  }
}
