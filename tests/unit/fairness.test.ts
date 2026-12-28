import { describe, expect, it } from 'vitest';
import type { HabitSnapshot } from '../../src/adapt/habits';
import { tuning } from '../../src/config/tuning';
import { autopilotSteer } from '../../src/core/autopilot';
import { maxLateralSpeed, speedAt } from '../../src/core/pacing';
import { Simulation } from '../../src/core/simulation';
import { MAX_BLOCKS } from '../../src/world/blockField';

const t = tuning.sim;
const SEEDS = 200;
const DISTANCE = 10_000;
const extreme = (right: number): HabitSnapshot => ({ right, wide: 1, early: 0, hard: 1, samples: 100 });

/** Holds the network at its strongest reaction whatever the player does. */
function pin(sim: Simulation, right: number): void {
  sim.habits.right = right;
  sim.habits.wide = 1;
  sim.habits.samples = 100;
}

describe('fairness under the strongest reaction of the network', () => {
  it(`autopilot survives ${DISTANCE} m on ${SEEDS} seeds`, () => {
    const crashes: string[] = [];
    const sim = new Simulation(t, 0);
    let gates = 0;
    const lanes = new Map<number, number>();
    for (let n = 0; n < SEEDS; n++) {
      const seed = n * 7919 + 1;
      const right = n % 2;
      sim.reset(t, seed, extreme(right));
      while (sim.z < DISTANCE && !sim.crashed) {
        pin(sim, right);
        const before = sim.lanesEntered;
        sim.step(autopilotSteer(sim));
        if (sim.lanesEntered > before) lanes.set(sim.lane, (lanes.get(sim.lane) ?? 0) + 1);
      }
      gates += sim.blocks.gate.reduce((a, b) => a + b, 0);
      if (sim.crashed) crashes.push(`seed ${seed} at ${sim.z.toFixed(1)} m`);
    }
    expect(crashes).toEqual([]);
    expect(gates).toBeGreaterThan(SEEDS); // the narrow gaps really were there
    // Safe and risky lanes behind prediction gates were all driven, many times.
    for (const { factor } of [t.fork.safe, ...t.fork.risks]) expect(lanes.get(factor)).toBeGreaterThan(100);
  });

  it('keeps every block off the safe path and the path within 60% of the lateral speed', () => {
    const sim = new Simulation(t, 77);
    sim.reset(t, 77, extreme(1));
    let prev = sim.paths.center(0, 0);
    while (sim.z < DISTANCE) {
      pin(sim, 1);
      sim.step(autopilotSteer(sim));
      const x = sim.paths.center(0, sim.z);
      const limit = 0.6 * maxLateralSpeed(t, speedAt(t, sim.z));
      expect(Math.abs(x - prev) / sim.dt).toBeLessThanOrEqual(limit + 0.05);
      prev = x;
      if (Math.floor(sim.z / 150) === Math.floor(sim.prevZ / 150)) continue;
      const b = sim.blocks;
      for (let i = 0; i < MAX_BLOCKS; i++) {
        if (!b.active[i]) continue;
        expect(b.x1[i]! - b.x0[i]!).toBeGreaterThanOrEqual(1);
        for (const at of [b.z0[i]!, b.z1[i]!]) {
          for (const edge of [b.x0[i]!, b.x1[i]!]) {
            const c = sim.paths.center(sim.paths.bandAt(edge), at);
            expect(Math.abs(edge - c)).toBeGreaterThanOrEqual(sim.paths.halfWidth(sim.paths.bandAt(edge), at) - 1e-6);
          }
        }
      }
    }
  });
});
