import type { SimTuning } from '../config/tuning';
import { lerp, speedAt } from '../core/pacing';
import { hash01 } from '../core/rng';

const RING = 8;
const SALT_PARITY = 41;
const SALT_RISK = 42;

export interface Lane {
  /** 0..1, shown on the gate as "80% safe". */
  safety: number;
  /** Score factor while the player stays in this lane. */
  factor: number;
}

/**
 * Prediction gates. At a fork every lateral band becomes a lane, alternately safe and
 * risky. Each band already has its own safe path, so both choices stay passable. The
 * lane under the player decides the score factor: leaving a risky lane ends its bonus.
 */
export class Forks {
  private readonly start = new Float64Array(RING);
  private readonly end = new Float64Array(RING);
  private count = 0;

  constructor(private t: SimTuning, private seed: number) {}

  reset(t: SimTuning, seed: number): void {
    this.t = t;
    this.seed = seed;
    this.count = 0;
  }

  /** Index of the fork whose run-up or lanes contain z, or -1. */
  private find(z: number): number {
    while (this.count === 0 || this.end[(this.count - 1) % RING]! <= z + 1) this.grow();
    for (let i = this.count - 1; i >= Math.max(0, this.count - RING); i--) {
      if (z < this.end[i % RING]! && z >= this.start[i % RING]! - this.runUp(this.start[i % RING]!)) return i;
    }
    return -1;
  }

  private grow(): void {
    const { fork } = this.t;
    const previous = this.count === 0 ? 0 : this.end[(this.count - 1) % RING]!;
    const start = this.count === 0 ? fork.first : previous + fork.pause * speedAt(this.t, previous);
    this.start[this.count % RING] = start;
    this.end[this.count % RING] = start + fork.duration * speedAt(this.t, start);
    this.count++;
  }

  /** End of the nth fork. Only the last few are remembered. */
  endOf(n: number): number {
    while (this.count <= n) this.grow();
    return this.end[n % RING]!;
  }

  private runUp(start: number): number {
    return Number.isFinite(start) ? this.t.fork.runUp * speedAt(this.t, start) : 0;
  }

  /** Start of the fork that z belongs to (including its run-up), or -1. */
  startNear(z: number): number {
    const i = this.find(z);
    return i < 0 ? -1 : this.start[i % RING]!;
  }

  endNear(z: number): number {
    const i = this.find(z);
    return i < 0 ? -1 : this.end[i % RING]!;
  }

  /** The lane at a place, or null outside of forks and in their run-up. */
  laneAt(band: number, z: number): Lane | null {
    const i = this.find(z);
    return i < 0 || z < this.start[i % RING]! ? null : this.lane(i, band);
  }

  /** The lane a gate leads to, already during the run-up. */
  laneBehindGate(band: number, z: number): Lane | null {
    const i = this.find(z);
    return i < 0 ? null : this.lane(i, band);
  }

  private lane(fork: number, band: number): Lane {
    const { safe, risks } = this.t.fork;
    const parity = hash01(this.seed, SALT_PARITY, fork) < 0.5 ? 0 : 1;
    if (Math.abs(band + parity) % 2 === 0) return safe;
    return risks[Math.floor(hash01(this.seed, SALT_RISK, fork) * risks.length)]!;
  }

  densityFactor(band: number, z: number): number {
    const lane = this.laneAt(band, z);
    return lane ? lerp(this.t.fork.densityRisky, this.t.fork.densitySafe, lane.safety) : 1;
  }

  widthFactor(band: number, z: number): number {
    const lane = this.laneAt(band, z);
    return lane ? lerp(this.t.fork.widthRisky, this.t.fork.widthSafe, lane.safety) : 1;
  }

  /** If a row at z would stand in the free space around a gate, where to continue instead. */
  skipClearing(z: number): number {
    const start = this.startNear(z);
    return start >= 0 && z < start + this.t.fork.clearAfter ? start + this.t.fork.clearAfter : z;
  }
}
