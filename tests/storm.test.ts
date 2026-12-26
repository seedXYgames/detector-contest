import { expect, it } from 'vitest';
import { demoStage, precipitation, previewCommand, snowCover, snowfall, Storm } from '../src/client/storm';

it('il comando seleziona tre intensità e rifiuta livelli non previsti', () => {
  for (const [name, kind] of [['neve', 'snow'], ['temporale', 'rain']]) {
    const rates = [1, 2, 3].map(n => previewCommand(`\\meteo ${name} ${n}`)!);
    expect(rates.map(x => x.kind)).toEqual([kind, kind, kind]);
    expect(rates[0].rate).toBeLessThan(rates[1].rate);
    expect(rates[1].rate).toBeLessThan(rates[2].rate);
    expect(previewCommand(`\\meteo ${name} 4`)).toBeNull();
  }
});

it('la neve varia con il tempo, si accumula più rapidamente se fitta e poi si scioglie', () => {
  const values = Array.from({ length: 60 }, (_, i) => precipitation(i * 17000, true));
  expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.35);
  expect(snowCover(0, 1, 5)).toBeGreaterThan(snowCover(0, 0.24, 5) * 5);
  expect(snowCover(0, 1, 300)).toBeGreaterThan(0.9);
  expect(snowCover(0, 0.24, 300)).toBeLessThan(0.25);
  expect(snowCover(0.8, 0, 10)).toBeLessThan(0.8);
});

it('il fulmine è condiviso, il tuono arriva una volta con ritardo legato alla distanza', () => {
  const a = new Storm(), b = new Storm(), eye = { x: 0, z: 0 };
  for (let ms = 0; ms < 120000; ms += 40) {
    const hit = a.update(ms, 'rain', 0, 933, eye, 0, false);
    if (!hit) continue;
    const other = b.update(ms, 'rain', 0, 933, { x: -a.x * 343, z: -a.z * 343 }, 0, false)!;
    expect(other.delay - hit.delay).toBeCloseTo((Math.hypot(other.distance, 100) - Math.hypot(hit.distance, 100)) / 343);
    expect(b.seed).toBe(a.seed);
    expect(a.update(ms + 20, 'rain', 0, 933, eye, 0, false)).toBeUndefined();
    expect(a.update(ms + 30, 'snow', 0, 933, eye, 0, false)).toBeUndefined();
    expect(a.flash).toBe(0);
    return;
  }
  throw Error('Nessun fulmine');
});

it('la prova genera il primo fulmine davanti al giocatore anche con lampi attenuati', () => {
  const s = new Storm();
  s.reset(10000);
  const event = s.update(12700, 'rain', 1, 933, { x: 2, z: 3 }, 0, true)!;
  expect(event.pan).toBeCloseTo(0);
  expect(event.delay).toBeGreaterThan(1);
  expect(s.flash).toBeGreaterThan(0);
  expect(s.flash).toBeLessThan(0.18);
});

it('la prova completa percorre i sei livelli e termina dopo novanta secondi', () => {
  const sequence = Array.from({ length: 6 }, (_, i) => demoStage(i * 15000)!);
  expect(sequence.map(x => x.kind)).toEqual(['rain', 'rain', 'rain', 'snow', 'snow', 'snow']);
  expect(sequence.map(x => x.level)).toEqual([1, 2, 3, 1, 2, 3]);
  expect(demoStage(90000)).toBeNull();
});

it('i livelli di neve cambiano densità, dimensione e velocità dei fiocchi', () => {
  const rates = [1, 2, 3].map(n => previewCommand(`\\meteo neve ${n}`)!.rate);
  const [light, medium, heavy] = rates.map(snowfall);
  expect(light.density).toBeLessThan(0.13);
  expect(medium.density).toBeCloseTo(0.437, 2);
  expect(heavy.density).toBe(1);
  expect(light.speed).toBeLessThan(medium.speed);
  expect(medium.speed).toBeLessThan(heavy.speed);
  expect(light.radius).toBeLessThan(heavy.radius);
  expect(snowCover(.96, rates[0], 10, true)).toBeLessThan(.26);
  expect(snowCover(0, rates[2], 10, true)).toBeGreaterThan(.9);
});
