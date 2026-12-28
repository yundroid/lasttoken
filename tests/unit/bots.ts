import type { Simulation } from '../../src/core/simulation';
import { maxLateralSpeed } from '../../src/core/pacing';

export type Style = 'right' | 'left' | 'balanced' | 'wide';

/**
 * Virtual player who only reacts to the block straight ahead, like a person would.
 * 'right' / 'left' always dodge to that side, 'balanced' takes the shorter way,
 * 'wide' picks the wider gap. Returns a steering function for one run.
 */
export function createPlayer(style: Style): (sim: Simulation) => number {
  let block = -1;
  let blockZ = 0;
  let target = 0;
  return (sim) => {
    const b = sim.blocks;
    const ahead = b.findAhead(sim.x, sim.z, sim.speed * 1.2);
    if (ahead >= 0 && (ahead !== block || b.z0[ahead] !== blockZ)) {
      block = ahead;
      blockZ = b.z0[ahead]!;
      const left = b.x0[ahead]!;
      const right = b.x1[ahead]!;
      let side: number;
      if (style === 'right') side = 1;
      else if (style === 'left') side = -1;
      else if (style === 'wide' && b.gapBeside(ahead, 1) !== b.gapBeside(ahead, -1)) {
        side = b.gapBeside(ahead, 1) > b.gapBeside(ahead, -1) ? 1 : -1;
      } else side = right - sim.x < sim.x - left ? 1 : -1;
      target = side > 0 ? right + 0.8 : left - 0.8;
    }
    if (block < 0 || sim.z > blockZ + 1) return 0;
    const wanted = (target - sim.x - sim.vx * 0.07) * 8;
    return Math.max(-1, Math.min(1, wanted / maxLateralSpeed(sim.t, sim.speed)));
  };
}

/** Plays on after hits, so that long habits can be studied. */
export function playThrough(sim: Simulation, style: Style, distance: number, each?: () => void): void {
  const steer = createPlayer(style);
  while (sim.z < distance) {
    sim.step(steer(sim));
    sim.crashed = false;
    each?.();
  }
}
