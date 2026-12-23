// Suoni generati dal codice: toni del detector, pinpointer, scavo, ambiente, celebrazioni.
import type { Rarity } from '../shared/catalog';
import { toneOf } from '../shared/signal';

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
  private noise!: AudioBuffer;
  private nextPulse = 0;
  private nextBird = 0;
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
    const loop = (type: BiquadFilterType, f: number, q: number) => {
      const s = c.createBufferSource(); s.buffer = n; s.loop = true;
      const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(b).connect(g).connect(this.world); s.start();
      return g;
    };
    this.wind = loop('lowpass', 320, 0.4);
    this.rain = loop('bandpass', 3200, 0.3);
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
  dig(): void { this.burst(900, 0.16, 0.5); this.burst(2600, 0.22, 0.14, 0.09); }
  cover(): void { for (let i = 0; i < 3; i++) this.burst(700, 0.2, 0.35, i * 0.14); }
  step(): void { this.burst(500, 0.07, 0.07); }
  /** Ronzio del caddy secondo la velocità, 0..1; null = a piedi. */
  drive(v: number | null): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.motor.o.frequency.setTargetAtTime(58 + 190 * (v ?? 0), t, 0.08); this.motor.g.gain.setTargetAtTime(v === null ? 0 : 0.012 + 0.07 * v, t, 0.08);
  }
  bump(): void { this.burst(260, 0.18, 0.5); }
  /** Interruttore della torcia: due scatti metallici. */
  torch(): void { this.burst(6500, 0.018, 0.5); this.blip(3400, 0.014, 0.05, 'square'); this.burst(5200, 0.014, 0.25, 0.032); this.blip(2700, 0.012, 0.025, 'square', 0.032); }
  click(): void { this.blip(900, 0.05, 0.06, 'triangle'); }
  coins(): void { [1200, 1600, 2100].forEach((f, i) => this.blip(f, 0.18, 0.09, 'triangle', i * 0.06)); }

  celebrate(r: Rarity): void {
    const tune = r === 'junk' ? [180, 150] : r === 'common' ? [523, 659] : r === 'uncommon' ? [523, 659, 784]
      : r === 'rare' ? [392, 523, 659, 784, 1047] : r === 'exceptional' ? [392, 494, 587, 784, 988, 1175] : [330, 415, 494, 659, 831, 988, 1319, 988, 1319];
    const big = tune.length > 3;
    // volume contenuto: durante la musica i segnali restano udibili
    tune.forEach((f, i) => { this.blip(f, big ? 0.9 : 0.3, big ? 0.1 : 0.08, 'triangle', i * (big ? 0.17 : 0.09)); if (big) this.blip(f / 2, 1, 0.05, 'sine', i * 0.17); });
  }

  ambience(wind: number, rain: number, day: number, talking: boolean): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    this.world.gain.setTargetAtTime(talking ? 0.35 : 1, t, 0.15);
    this.wind.gain.setTargetAtTime(0.03 + wind * 0.22, t, 1);
    this.rain.gain.setTargetAtTime(rain * 0.12, t, 1);
    const now = performance.now();
    if (now > this.nextBird) {
      this.nextBird = now + 1500 + Math.random() * 5000;
      if (rain > 0.2) return;
      if (day > 0.5) { const f = 2200 + Math.random() * 1600; for (let i = 0; i < 2 + Math.random() * 3; i++) this.blip(f * (1 + 0.12 * Math.sin(i * 2)), 0.09, 0.018, 'sine', i * 0.12, this.world); }
      else for (let i = 0; i < 6; i++) this.blip(4300, 0.035, 0.008, 'sine', i * 0.06, this.world);
    }
  }
}
