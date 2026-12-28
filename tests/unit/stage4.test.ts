import { describe, expect, it } from 'vitest';
import { LOOKS, PERKS } from '../../src/config/shop';
import { tuning } from '../../src/config/tuning';
import { autopilotSteer } from '../../src/core/autopilot';
import { layerAt, maxLateralSpeed, speedAt } from '../../src/core/pacing';
import { applyPerks, buyPerk, canBuyAnything, chooseLook, newProgress, nextPrice } from '../../src/core/shop';
import { Simulation } from '../../src/core/simulation';
import { preferredLocale } from '../../src/i18n/strings';
import { SHAPES } from '../../src/render/blockGeometry';
import { parseSave } from '../../src/storage/storage';
import { MAX_BLOCKS } from '../../src/world/blockField';
import { EVENT_KINDS, type EventKind } from '../../src/world/events';

const t = tuning.sim;
const drive = (sim: Simulation, until: number, each: () => void = () => undefined) => {
  while (sim.z < until && !sim.crashed) {
    sim.step(autopilotSteer(sim));
    each();
  }
  expect(sim.crashed).toBe(false);
};

describe('world events', () => {
  it('are announced, last 6 to 8 s, come every 20 to 35 s and never overlap a gate', () => {
    const seen = new Set<EventKind>();
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new Simulation(t, seed);
      let begin = -1;
      let last: EventKind | null = null;
      let previous: EventKind | null = null;
      let warned = 0;
      drive(sim, 9000, () => {
        if (sim.announced) warned += sim.dt;
        if (sim.event && !last) {
          expect(warned).toBeGreaterThan(1.7);
          expect(sim.event).not.toBe(previous);
          if (begin >= 0) {
            expect(sim.time - begin).toBeGreaterThan(20);
            expect(sim.time - begin).toBeLessThan(35);
          }
          begin = sim.time;
          warned = 0;
          previous = sim.event;
          seen.add(sim.event);
        }
        if (!sim.event && last) {
          expect(sim.time - begin).toBeGreaterThan(5.9);
          expect(sim.time - begin).toBeLessThan(8);
        }
        if (sim.event) expect(sim.forks.startNear(sim.z)).toBe(-1);
        last = sim.event;
      });
    }
    expect([...seen].sort()).toEqual([...EVENT_KINDS].sort());
  });

  it('overheat speeds up, doubles points and keeps the path within 60% of the lateral speed', () => {
    let fastest = 0;
    let doubled = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new Simulation(t, seed);
      const band = sim.paths.bandAt(0);
      drive(sim, 6000, () => {
        fastest = Math.max(fastest, sim.speed / speedAt(t, sim.z));
        const slope = Math.abs(sim.paths.center(band, sim.z + 0.05) - sim.paths.center(band, sim.z)) / 0.05;
        expect(slope * sim.speed).toBeLessThanOrEqual(0.6 * maxLateralSpeed(t, sim.speed) + 0.1);
        if (sim.event === 'overheat') {
          doubled++;
          expect(sim.multiplier).toBeGreaterThanOrEqual(2);
        }
      });
    }
    expect(doubled).toBeGreaterThan(0);
    expect(fastest).toBeGreaterThan(1.2);
    expect(fastest).toBeLessThanOrEqual(t.events.overheatSpeed + 0.001);
  });

  it('retraining only moves the picture: collision boxes stay, narrow gaps stand still', () => {
    let moving = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const sim = new Simulation(t, seed);
      drive(sim, 4000, () => {
        if (Math.floor(sim.z / 100) === Math.floor(sim.prevZ / 100)) return;
        const b = sim.blocks;
        for (let i = 0; i < MAX_BLOCKS; i++) {
          if (!b.active[i] || b.drift[i] === 0) continue;
          moving++;
          expect(Math.abs(b.drift[i]!)).toBeLessThanOrEqual(t.events.drift);
          expect(b.gate[i]).toBe(0);
        }
      });
    }
    expect(moving).toBeGreaterThan(100);
  });
});

describe('layers', () => {
  it('follow each other, repeat, and start where the player chose', () => {
    expect([0, 899, 900, 2500, 4100, 5700].map((z) => layerAt(t, z))).toEqual([0, 0, 1, 2, 3, 0]);
    const later = structuredClone(t);
    later.layers.start = 2;
    expect([0, 900, 2500].map((z) => layerAt(later, z))).toEqual([2, 3, 0]);
  });

  it('have shapes whose lowest part fills the collision box and that never reach beyond it sideways', () => {
    for (const parts of SHAPES) {
      expect(parts[0]).toMatchObject({ w: 1, d: 1, y0: 0 });
      // The lowest block is 4 m high: the full part must rise above the eye.
      expect(parts[0]!.y1 * t.blocks.minHeight).toBeGreaterThan(tuning.camera.eyeHeight);
      for (const { x = 0, w } of parts) expect(Math.abs(x) + w / 2).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });
});

describe('workshop', () => {
  it('buys only what the balance covers and takes the exact price', () => {
    const p = newProgress();
    expect(canBuyAnything(p)).toBe(false);
    expect(buyPerk(p, 'readyMind')).toBe(false);
    p.points = 1500;
    expect(canBuyAnything(p)).toBe(true);
    expect(buyPerk(p, 'readyMind')).toBe(true);
    expect(p).toMatchObject({ points: 500, perks: { readyMind: 1 } });
    expect(chooseLook(p, 'ring')).toBe(false);
    expect(p.look).toBe('dot');
    p.points = 800;
    expect(chooseLook(p, 'ring')).toBe(true);
    expect(p.points).toBe(0);
    expect(chooseLook(p, 'dot') && chooseLook(p, 'ring')).toBe(true); // owned looks are free
  });

  it('stops at the last level', () => {
    const p = newProgress();
    p.points = 1e6;
    for (const { id, prices } of PERKS) {
      for (let i = 0; i < prices.length; i++) expect(buyPerk(p, id)).toBe(true);
      expect(nextPrice(p, id)).toBeNull();
      expect(buyPerk(p, id)).toBe(false);
    }
  });

  it('changes the run: energy, combo, focus and one forgiven crash', () => {
    const perks = { readyMind: 3, longFlow: 1, deepFocus: 3, secondThought: 1 };
    const boosted = applyPerks(structuredClone(t), perks);
    expect(applyPerks(structuredClone(t), newProgress().perks)).toEqual(t);
    expect(boosted.score.comboWindow).toBe(2.4);
    const sim = new Simulation(boosted, 7);
    expect(sim.activateFocus()).toBe(true);
    expect(sim.focusLeft).toBe(4);

    const plain = new Simulation(t, 7);
    while (!plain.crashed) plain.step(0);
    sim.reset(boosted, 7);
    while (sim.rescued === 0) sim.step(0);
    expect(sim.z).toBeCloseTo(plain.z, 5);
    expect(sim.crashed).toBe(false);
    const saved = sim.time;
    const passes = sim.nearMisses;
    while (sim.ghost > 0) sim.step(0);
    expect(sim.nearMisses).toBe(passes);
    expect(sim.time - saved).toBeGreaterThanOrEqual(t.rescue.ghost - 0.02);
    while (!sim.crashed) sim.step(0);
    expect(sim.rescued).toBe(1);
  });

  it('protection never ends inside a block', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const boosted = applyPerks(structuredClone(t), { readyMind: 0, longFlow: 0, deepFocus: 0, secondThought: 1 });
      boosted.rescue.ghost = 0.02; // much shorter than any block
      const sim = new Simulation(boosted, seed);
      while (sim.rescued === 0) sim.step(0);
      const from = sim.z;
      while (sim.ghost > 0) sim.step(0);
      expect(sim.crashed).toBe(false);
      expect(sim.z - from).toBeGreaterThan(t.blocks.minDepth);
    }
  });
});

describe('save and language', () => {
  it('keeps old saves and repairs impossible progress', () => {
    const old = parseSave(JSON.stringify({ version: 1, bestScore: 900, tutorialDone: true }));
    expect(old).toMatchObject({ bestScore: 900, tutorialDone: true, progress: newProgress(), startLayer: 0 });
    const odd = parseSave(JSON.stringify({
      version: 1, reachedLayer: 1, startLayer: 3,
      progress: { points: -5, looks: ['ring', 'nope'], look: 'twin', perks: { deepFocus: 99 } },
    }));
    expect(odd.startLayer).toBe(1);
    expect(odd.progress).toMatchObject({ points: 0, looks: ['dot', 'ring'], look: 'dot', perks: { deepFocus: 3, readyMind: 0 } });
    const good = { ...newProgress(), points: 42, looks: LOOKS.map((l) => l.id), look: 'ember' as const };
    expect(parseSave(JSON.stringify({ version: 1, progress: good })).progress).toEqual(good);
  });

  it('speaks Turkish on Turkish devices and English elsewhere', () => {
    expect(preferredLocale(['tr-TR', 'en'])).toBe('tr');
    expect(preferredLocale(['de-DE', 'tr'])).toBe('en');
    expect(preferredLocale([])).toBe('en');
  });
});
