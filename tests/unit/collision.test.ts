import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { FixedLoop } from '../../src/core/loop';
import { Simulation } from '../../src/core/simulation';
import { segmentBoxDistance } from '../../src/world/geometry';

const t = tuning.sim;

/** A run with an otherwise empty world and one hand-placed block in the next row. */
function withBlock(x0: number, x1: number, z0 = 30, z1 = 32): Simulation {
  const empty = structuredClone(t);
  empty.blocks.densityEasy = empty.blocks.densityHard = 0;
  empty.blocks.clearStart = z0 + 1;
  const sim = new Simulation(empty, 1);
  place(sim, x0, x1, z0, z1, Math.floor(x0 / t.blocks.slotWidth));
  return sim;
}

function place(sim: Simulation, x0: number, x1: number, z0: number, z1: number, slot: number): void {
  const i = ((slot % 64) + 64) % 64;
  const b = sim.blocks;
  b.active[i] = 1;
  b.x0[i] = x0;
  b.x1[i] = x1;
  b.z0[i] = z0;
  b.z1[i] = z1;
  (b as unknown as { gap: Float64Array }).gap[i] = Infinity;
}

const drive = (sim: Simulation, until: number) => {
  while (sim.z < until && !sim.crashed) sim.step(0);
};

describe('segmentBoxDistance', () => {
  it('is zero when a long step jumps straight through a box', () => {
    expect(segmentBoxDistance(0, 0, 0, 100, -1, 1, 50, 51)).toBe(0);
  });
  it('measures side and corner distance', () => {
    expect(segmentBoxDistance(0, 0, 0, 10, 2, 3, 4, 5)).toBeCloseTo(2);
    expect(segmentBoxDistance(0, 0, 1, 0, 4, 5, 4, 5)).toBeCloseTo(5);
  });
});

describe('collision', () => {
  it('hits just inside the radius and passes just outside it', () => {
    const hit = withBlock(t.player.radius - 0.01, 3);
    drive(hit, 40);
    expect(hit.crashed).toBe(true);
    const pass = withBlock(t.player.radius + 0.01, 3);
    drive(pass, 40);
    expect(pass.crashed).toBe(false);
    expect(pass.nearMisses).toBe(1);
    expect(pass.lastNearMissSide).toBe(1);
  });

  it('ignores blocks beyond the near-miss distance', () => {
    const sim = withBlock(t.player.radius + t.score.nearMissDistance + 0.01, 4);
    drive(sim, 40);
    expect(sim.nearMisses).toBe(0);
  });
});

describe('combo', () => {
  const pass = (sim: Simulation) =>
    (sim as unknown as { onNearMiss(g: number, s: number): void }).onNearMiss(0.1, 1);

  it('grows to x8, multiplies points and expires after two seconds', () => {
    const sim = withBlock(20, 22);
    pass(sim);
    expect(sim.multiplier).toBe(1);
    pass(sim);
    expect(sim.multiplier).toBe(2);
    expect(sim.lastNearMissPoints).toBe(t.score.nearMiss * 2);
    for (let i = 0; i < 20; i++) pass(sim);
    expect(sim.multiplier).toBe(8);
    for (let i = 0; i < 1.9 * t.stepHz; i++) sim.step(0);
    expect(sim.multiplier).toBe(8);
    for (let i = 0; i < 0.2 * t.stepHz; i++) sim.step(0);
    expect(sim.combo).toBe(0);
  });
});

describe('FixedLoop', () => {
  it('runs the same number of steps for any frame rate and caps long frames', () => {
    const count = (fps: number) => {
      let n = 0;
      const loop = new FixedLoop(120, 0.1, () => n++);
      for (let i = 0; i < fps * 10; i++) loop.advance(1 / fps);
      return n;
    };
    expect(Math.abs(count(30) - count(144))).toBeLessThanOrEqual(1);
    let n = 0;
    new FixedLoop(120, 0.1, () => n++).advance(60);
    expect(n).toBeLessThanOrEqual(12);
  });
});
