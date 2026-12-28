import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { autopilotSteer } from '../../src/core/autopilot';
import { maxLateralSpeed, speedAt } from '../../src/core/pacing';
import { Simulation } from '../../src/core/simulation';
import { MAX_BLOCKS, ROWS, SLOTS } from '../../src/world/blockField';

const t = tuning.sim;
const SEEDS = 200;
const DISTANCE = 10_000;

describe('fair generation', () => {
  it(`autopilot survives ${DISTANCE} m on ${SEEDS} seeds`, () => {
    const crashes: string[] = [];
    const sim = new Simulation(t, 0);
    for (let n = 0; n < SEEDS; n++) {
      const seed = n * 7919 + 1;
      sim.reset(t, seed);
      while (sim.z < DISTANCE && !sim.crashed) sim.step(autopilotSteer(sim));
      if (sim.crashed) crashes.push(`seed ${seed} at ${sim.z.toFixed(1)} m`);
    }
    expect(crashes).toEqual([]);
  });

  it('detects a player who ignores the obstacles', () => {
    let crashed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const sim = new Simulation(t, seed);
      while (sim.z < 3000 && !sim.crashed) sim.step(0);
      if (sim.crashed) crashed++;
    }
    expect(crashed).toBe(20);
  });

  it('has no straight lane that stays free forever', () => {
    const sim = new Simulation(t, 1);
    for (let start = -12; start <= 12; start += 0.5) {
      sim.reset(t, 1234);
      sim.x = sim.prevX = start;
      while (sim.z < 3000 && !sim.crashed) sim.step(0);
      expect(sim.crashed).toBe(true);
    }
  });

  it('path never demands more than 60% of the lateral speed, in any band', () => {
    const sim = new Simulation(t, 42);
    for (const band of [-3, 0, 5]) {
      let prev = sim.paths.center(band, 0);
      for (let z = 1; z < DISTANCE; z++) {
        const x = sim.paths.center(band, z);
        const speed = speedAt(t, z) * sim.events.speedFactor(z);
        const lateral = Math.abs(x - prev) * speed;
        expect(lateral).toBeLessThanOrEqual(0.6 * maxLateralSpeed(t, speed) + 0.05);
        prev = x;
      }
    }
  });

  it('path width narrows but respects its lower limit', () => {
    const sim = new Simulation(t, 1);
    let prev = Infinity;
    for (let z = 0; z < 50_000; z += 100) {
      const w = sim.paths.normalHalfWidth(z);
      for (const band of [0, 1]) expect(sim.paths.halfWidth(band, z)).toBeGreaterThanOrEqual(t.path.halfWidthHard);
      expect(w).toBeLessThanOrEqual(prev);
      expect(w).toBeGreaterThanOrEqual(t.path.halfWidthHard);
      prev = w;
    }
  });

  it('blocks never touch a safe path, are wide enough and leave gaps everywhere', () => {
    const sim = new Simulation(t, 77);
    let checked = 0;
    for (let z = 0; z < DISTANCE; z += 150) {
      // Wander far sideways as well: every place on the plane must stay fair.
      const x = Math.sin(z / 900) * 400;
      sim.blocks.update(x, z);
      const b = sim.blocks;
      for (let i = 0; i < MAX_BLOCKS; i++) {
        if (!b.active[i]) continue;
        checked++;
        expect(b.x1[i]! - b.x0[i]!).toBeGreaterThanOrEqual(1);
        for (let k = 0; k <= 4; k++) {
          const at = b.z0[i]! + ((b.z1[i]! - b.z0[i]!) * k) / 4;
          for (const edge of [b.x0[i]!, b.x1[i]!]) {
            const band = sim.paths.bandAt(edge);
            const c = sim.paths.center(band, at);
            const half = sim.paths.halfWidth(band, at);
            expect(Math.abs(edge - c)).toBeGreaterThanOrEqual(half - 1e-6);
          }
        }
      }
      for (let r = 0; r < ROWS; r++) {
        const row: [number, number][] = [];
        for (let s = 0; s < SLOTS; s++) {
          const i = r * SLOTS + s;
          if (b.active[i]) row.push([b.x0[i]!, b.x1[i]!]);
        }
        row.sort((p, q) => p[0] - q[0]);
        for (let k = 1; k < row.length; k++) {
          expect(row[k]![0] - row[k - 1]![1]).toBeGreaterThanOrEqual(t.blocks.minGap - 1e-6);
        }
      }
    }
    expect(checked).toBeGreaterThan(10_000);
  });
});

describe('simulation', () => {
  const run = (seed: number) => {
    const sim = new Simulation(t, seed);
    for (let i = 0; i < 6000 && !sim.crashed; i++) sim.step(Math.sin(i / 90) * 0.7);
    return [sim.x, sim.z, sim.score, sim.nearMisses, sim.time];
  };

  it('is deterministic for a seed and differs between seeds', () => {
    expect(run(5)).toEqual(run(5));
    expect(run(5)).not.toEqual(run(6));
  });

  it('a reused simulation behaves like a fresh one', () => {
    const sim = new Simulation(t, 9);
    for (let i = 0; i < 3000; i++) sim.step(1);
    sim.reset(t, 5);
    for (let i = 0; i < 6000 && !sim.crashed; i++) sim.step(Math.sin(i / 90) * 0.7);
    expect([sim.x, sim.z, sim.score, sim.nearMisses, sim.time]).toEqual(run(5));
  });

  it('does not depend on the route when building the world', () => {
    const a = new Simulation(t, 3);
    const b = new Simulation(t, 3);
    b.blocks.update(700, 0);
    b.blocks.update(0, 0);
    expect(Array.from(b.blocks.active)).toEqual(Array.from(a.blocks.active));
    const edges = (s: Simulation) => Array.from(s.blocks.x0).filter((_, i) => s.blocks.active[i]);
    expect(edges(b)).toEqual(edges(a));
  });

  it('speed rises quickly first, then slower, up to a cap', () => {
    const gain1 = speedAt(t, 1000) - speedAt(t, 0);
    const gain2 = speedAt(t, 5000) - speedAt(t, 4000);
    expect(gain1).toBeGreaterThan(gain2);
    expect(speedAt(t, 1e9)).toBeLessThanOrEqual(t.speed.max);
  });
});
