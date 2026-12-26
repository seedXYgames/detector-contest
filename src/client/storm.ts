import { hash2, valueNoise2 } from '../shared/rng';
import type { Weather } from '../shared/signal';

export const precipitation = (ms: number, snow: boolean): number =>
  0.18 + 0.72 * valueNoise2(ms / 82000, snow ? 1 : 0, 381) + 0.1 * valueNoise2(ms / 17000, 2, 634);

export function snowfall(rate: number) {
  return { density: rate * (0.32 + 0.68 * rate), radius: 0.018 + 0.019 * rate, speed: 0.78 + 0.92 * rate };
}

export function snowCover(current: number, rate: number, dt: number, preview = false): number {
  const target = 0.96 * rate;
  const seconds = preview ? (target > current ? 5 - 2 * rate : 2.4) : target > current ? 29 - 22 * rate : rate ? 38 : 22;
  return current + (target - current) * (1 - Math.exp(-dt / seconds));
}

export function previewCommand(text: string) {
  const m = /^\\meteo\s+(temporale|pioggia|neve|rain|snow|storm)(?:\s+([123]))?$/i.exec(text.trim());
  if (!m) return null;
  const level = Number(m[2] ?? 3);
  return { kind: /^(neve|snow)$/i.test(m[1]) ? 'snow' as const : 'rain' as const, level, rate: [0, 0.24, 0.6, 1][level] };
}

export function demoStage(elapsed: number) {
  const stage = Math.floor(elapsed / 15000);
  if (stage < 0 || stage >= 6) return null;
  return previewCommand(`\\meteo ${stage < 3 ? 'temporale' : 'neve'} ${stage % 3 + 1}`);
}

export class Storm {
  flash = 0;
  x = 0;
  z = 1;
  distance = 0;
  seed = 0;
  rate = 0;
  private last = -Infinity;
  private preview = 0;
  testing = false;

  reset(now = 0): void {
    this.preview = now;
    this.last = -Infinity;
    this.flash = 0;
  }

  update(ms: number, kind: Weather, forced: number, half: number, eye: { x: number; z: number }, yaw: number, soft: boolean) {
    this.flash = 0;
    this.testing = forced > 0;
    this.rate = kind === 'rain' || kind === 'snow' ? forced || precipitation(ms, kind === 'snow') : 0;
    if (kind !== 'rain') return;
    const time = this.preview ? ms - this.preview : ms;
    const id = Math.floor(time / 12000), first = this.preview && id === 0;
    const start = id * 12000 + (first ? 2600 : 900 + hash2(id, 1, 21) * 5900);
    const age = (time - start) / 1000;
    if (age < 0 || age > 0.85) return;
    const power = forced || precipitation(start, false);
    if (!first && hash2(id, 2, 21) > power * 0.97) return;
    if (id > this.last) {
      this.last = id;
      const dx = first ? Math.sin(yaw) * 570 : (2 * hash2(id, 3, 21) - 1) * half - eye.x;
      const dz = first ? Math.cos(yaw) * 570 : (2 * hash2(id, 4, 21) - 1) * half - eye.z;
      this.distance = Math.max(1, Math.hypot(dx, dz));
      this.x = dx / this.distance; this.z = dz / this.distance;
      this.seed = 83 * hash2(id, 5, 21);
      this.pulse(age, power, soft);
      return { delay: Math.max(0, Math.hypot(this.distance, 100) / 343 - age), distance: this.distance, pan: this.x * Math.cos(yaw) - this.z * Math.sin(yaw), power };
    }
    if (id === this.last) this.pulse(age, power, soft);
  }

  private pulse(age: number, power: number, soft: boolean): void {
    const echo = 0.14 + (this.seed % 1) * 0.1;
    const envelope = soft ? 0.17 * Math.sin(Math.PI * age / 0.85)
      : Math.exp(-age * 6) + (age >= echo ? power * 0.48 * Math.exp((echo - age) * 12) : 0);
    this.flash = envelope * (0.32 + power * 0.68) / (1 + this.distance / 1900);
  }
}
