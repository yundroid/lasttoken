import { describe, expect, it } from 'vitest';
import { Habits, NO_HABITS, type Dodge, type HabitSnapshot } from '../../src/adapt/habits';
import { analyse } from '../../src/adapt/insight';
import { Pressure } from '../../src/adapt/pressure';
import { tuning } from '../../src/config/tuning';
import { Simulation } from '../../src/core/simulation';
import { analysisText, possessive } from '../../src/i18n/strings';
import { MAX_BLOCKS } from '../../src/world/blockField';
import { playThrough, type Style } from './bots';

const t = tuning.sim;
const dodge = (side: 1 | -1, wide: 0 | 1 | null = null): Dodge => ({ side, wide, early: 0.5, hard: 0.5 });
const ALWAYS_RIGHT: HabitSnapshot = { right: 1, wide: 1, early: 0.5, hard: 0.5, samples: 50 };

/** Plays several seeds and measures the world that was built around the player. */
function study(style: Style) {
  let right = 0, left = 0, path = 0, points = 0, predictability = 0, novelty = 0, narrow = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const sim = new Simulation(t, seed);
    let step = 0;
    playThrough(sim, style, 4000, () => {
      if (step++ % 120 !== 0 || sim.z < 1200) return;
      const band = sim.paths.bandAt(sim.x);
      path += sim.paths.center(band, sim.z) - band * t.path.bandWidth;
      points++;
      predictability += sim.habits.predictability ?? 0;
      novelty += sim.novelty;
      const b = sim.blocks;
      for (let i = 0; i < MAX_BLOCKS; i++) {
        if (!b.active[i] || b.z0[i]! < sim.z + 60 || Math.abs(b.x0[i]! - sim.x) > 60) continue;
        if (b.x0[i]! > sim.x) right++;
        else left++;
      }
    });
    narrow += sim.narrowGaps;
  }
  return { ratio: right / left, path: path / points, predictability: predictability / points, novelty: novelty / points, narrow };
}

describe('the network builds a different world for different players', () => {
  const right = study('right');
  const left = study('left');
  const balanced = study('balanced');

  it('is denser on the side a player keeps dodging to', () => {
    expect(right.ratio).toBeGreaterThan(1.4);
    expect(left.ratio).toBeLessThan(0.7);
    expect(balanced.ratio).toBeGreaterThan(0.85);
    expect(balanced.ratio).toBeLessThan(1.15);
  });

  it('moves the safe path to the other side', () => {
    expect(right.path).toBeLessThan(-4);
    expect(left.path).toBeGreaterThan(4);
    expect(Math.abs(balanced.path)).toBeLessThan(4);
  });

  it('predicts the habitual player and pays the unpredictable one', () => {
    expect(right.predictability).toBeGreaterThan(0.85);
    expect(balanced.predictability).toBeLessThan(0.5);
    expect(right.novelty).toBeLessThan(1.02);
    expect(balanced.novelty).toBeGreaterThan(1.1);
  });

  it('offers rewarded narrow gaps to players who always take the wide one', () => {
    expect(study('wide').narrow).toBeGreaterThan(balanced.narrow);
  });

  it('adapts within seconds after a change of habit', () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 21; seed++) {
      const sim = new Simulation(t, seed);
      playThrough(sim, 'right', 1500);
      expect(sim.habits.sideBias).toBeGreaterThan(0.3); // clearly learned before it changes
      const from = sim.time;
      let flipped = Infinity;
      playThrough(sim, 'left', 3500, () => {
        if (flipped === Infinity && sim.habits.sideBias < 0) flipped = sim.time - from;
      });
      times.push(flipped);
    }
    times.sort((a, b) => a - b);
    expect(times[10]).toBeLessThan(11);
    expect(times[20]).toBeLessThan(Infinity);
  });
});

describe('limits of the network', () => {
  const blocksUpTo = (sim: Simulation, z: number) =>
    Array.from(sim.blocks.x0).filter((_, i) => sim.blocks.active[i] && sim.blocks.z1[i]! < z);

  it('changes nothing during the first 15 seconds, even with known habits', () => {
    const plain = new Simulation(t, 8);
    const known = new Simulation(t, 8);
    known.reset(t, 8, ALWAYS_RIGHT);
    const { startZ } = known.pressure;
    while (known.time < 14.9) {
      for (const sim of [plain, known]) {
        sim.step(0);
        sim.crashed = false;
      }
      expect(known.networkActive).toBe(false);
    }
    expect(blocksUpTo(known, startZ)).toEqual(blocksUpTo(plain, startZ));
    expect(blocksUpTo(known, Infinity)).not.toEqual(blocksUpTo(plain, Infinity));
  });

  it('never shifts density by more than 35%', () => {
    const pressure = new Pressure(t);
    const habits = new Habits(t);
    habits.right = 1;
    habits.samples = 100;
    pressure.reset(t);
    pressure.update(habits, 0, 1000);
    // Only the newest stretches are kept, so look close to the frontier.
    expect(pressure.densityAt(5, 1100)).toBeCloseTo(1.35);
    expect(pressure.densityAt(-5, 1100)).toBeCloseTo(0.65);
    expect(t.adapt.maxDensityShift).toBeLessThanOrEqual(0.35);
  });

  it('stays deterministic, and looking at the world does not change it', () => {
    const run = (peek: boolean) => {
      const sim = new Simulation(t, 21);
      sim.reset(t, 21, ALWAYS_RIGHT);
      playThrough(sim, 'right', 2500, () => {
        if (peek) sim.paths.center(sim.paths.bandAt(sim.x), sim.z + t.blocks.viewDistance);
      });
      return [sim.x, sim.score, sim.insights, ...blocksUpTo(sim, Infinity)];
    };
    expect(run(false)).toEqual(run(false));
    expect(run(true)).toEqual(run(false));
  });

  it('unlearns remembered habits quickly', () => {
    const h = new Habits(t);
    h.reset(t, ALWAYS_RIGHT);
    expect(h.samples).toBe(t.adapt.carrySamples);
    expect(h.dodges).toBe(0);
    for (let i = 0; i < 8; i++) h.learn(dodge(-1));
    expect(h.sideBias).toBeLessThan(0);
  });
});

describe('what the player is told', () => {
  it('says nothing about predictability before it has seen enough', () => {
    const h = new Habits(t);
    h.reset(t, NO_HABITS);
    expect(h.predictability).toBeNull();
    expect(h.novelty).toBe(1);
  });

  it('only claims to have known the side when it really predicted it', () => {
    const sim = new Simulation(t, 5);
    let seen = 0;
    playThrough(sim, 'right', 3000, () => {
      if (sim.insights === seen) return;
      seen = sim.insights;
      expect(sim.networkActive).toBe(true);
      expect(sim.insight).toBe('knewRight');
    });
    expect(seen).toBeGreaterThan(1);
  });

  it('sums a run up in one true sentence', () => {
    const h = new Habits(t);
    expect(analyse(t, h).kind).toBe('unknown');
    for (let i = 0; i < 9; i++) h.learn(dodge(i < 7 ? 1 : -1));
    expect(analysisText(analyse(t, h))).toBe("Kaçışlarının %78'i sağa. Ağ seni çözdü.");
    const even = new Habits(t);
    for (let i = 0; i < 10; i++) even.learn(dodge(i % 2 ? 1 : -1, 1));
    expect(analyse(t, even).kind).toBe('wide');
  });

  it('uses correct Turkish suffixes', () => {
    const expected = ["65'i", "66'sı", "67'si", "68'i", "69'u", "70'i", "72'si", "73'ü", "74'ü", "80'i", "81'i", "90'ı", "100'ü"];
    expect(expected.map((s) => possessive(parseInt(s, 10)))).toEqual(expected);
  });
});
