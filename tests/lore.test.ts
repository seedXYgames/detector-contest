import { it, expect } from 'vitest';
import { generateWorld, TreeIndex, diggable, BURY_GAP, fishable } from '../src/shared/world';
import { createStory, proven } from '../server/chronicles';
import { generateValley, withStones } from '../server/valley';
import { clan, tablet } from '../src/shared/lore';
import { FINDS, DETECTORS, isSunk } from '../src/shared/catalog';
import { findGoodPass } from '../src/shared/signal';

it('tre tradizioni, nove popoli, cinque misteri e due vie di prova', () => {
  const peoples = new Set<number>(),
    plots = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const story = createStory(i, 'season' + i, i === 0);
    expect(story.people.map((p) => Math.floor(p / 3))).toEqual([0, 1, 2]);
    for (const id of story.people) peoples.add(id);
    plots.add(story.title.it);
    expect(story.rows).toHaveLength(20);
    for (const pair of story.rows) for (const text of pair) expect(text.it.length && text.en.length).toBeGreaterThan(0);
    expect(story.answers[story.solution]).toBeDefined();
  }
  expect(peoples.size).toBe(9);
  expect(plots.size).toBe(5);
  for (const key of FINDS.filter((f) => !isSunk(f) && f.rarity !== 'junk')) expect(clan(key.key), key.key).toBeGreaterThanOrEqual(0);
  expect(proven(new Set([13, 18]))).toBe(true);
  expect(proven(new Set([8, 16]))).toBe(true);
  expect(proven(new Set([8, 13]))).toBe(false);
});
it('le cinque storie lasciano siti, reperti, segnali e tracce verificabili', () => {
  for (let i = 0; i < 5; i++) {
    const w = generateWorld(315 + i),
      story = createStory(i, 'story' + i, i === 0);
    const v = generateValley(
      w,
      'world' + i,
      'sample',
      story.people,
      story.plot,
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    const { sites, stones, hints } = v.land;
    expect(hints).toHaveLength(20);
    for (const [kind, count] of Object.entries({ capital: 3, village: 6, temple: 3, battle: 3, crossing: 3, ford: 1 }))
      expect(sites.filter((p) => p.kind === kind)).toHaveLength(count);
    expect(new Set([...v.marked.values()].map((m) => m.variant))).toEqual(new Set(['seal', 'overstrike', 'alliance', 'scar']));
    expect(v.items).toHaveLength(20 + FINDS.reduce((a, f) => a + f.count, 0));
    expect(v.numbers.size).toBe(20);
    const field = withStones(w, stones),
      trees = new TreeIndex(field);
    for (const p of stones.filter((s) => s.h > 0.09)) expect(diggable(field, p.x, p.z, trees)).toBe(false);
    for (const t of v.items.filter((t) => t.type === tablet)) {
      expect(diggable(field, t.x, t.z, trees, BURY_GAP)).toBe(true);
      expect(findGoodPass(t, v.items, DETECTORS[0], 1, 'snow')).not.toBeNull();
    }
    for (const t of v.items.filter((t) => t.type === 'ford-helmet')) expect(fishable(w, t.x, t.z)).toBe(true);
    for (const b of sites.filter((p) => p.kind === 'battle'))
      expect(v.items.filter((t) => t.type === 'iron-scrap' && Math.hypot(t.x - b.x, t.z - b.z) < 80).length).toBeGreaterThan(120);
  }
}, 60000);
