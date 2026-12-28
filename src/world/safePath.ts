import type { Pressure } from '../adapt/pressure';
import type { SimTuning } from '../config/tuning';
import type { WorldEvents } from './events';
import type { Forks } from './forks';
import { difficultyAt, lerp, maxLateralSpeed, speedAt } from '../core/pacing';
import { hash01 } from '../core/rng';

const NODES = 64;
const BANDS = 16;
const SALT_TIME = 11;
const SALT_HOLD = 12;
const SALT_SIDE = 13;
const SALT_REACH = 14;
/** Peak slope of smoothstep relative to its average slope. */
const SMOOTHSTEP_PEAK = 1.5;

/**
 * Endless safe paths. The plane is split into lateral bands and each band has its
 * own path, so there is a guaranteed way through no matter how far the player
 * drifts. A path is a chain of nodes joined with smoothstep curves.
 */
export class SafePaths {
  private readonly bandOf = new Int32Array(BANDS);
  private readonly head = new Int32Array(BANDS);
  private readonly nodeZ = new Float64Array(BANDS * NODES);
  private readonly nodeX = new Float64Array(BANDS * NODES);
  /** Result of the last `extent` call; avoids allocating. */
  extentLo = 0;
  extentHi = 0;

  constructor(
    private t: SimTuning,
    private seed: number,
    private readonly pressure: Pressure,
    readonly forks: Forks,
    readonly events: WorldEvents,
  ) {
    this.reset(t, seed);
  }

  reset(t: SimTuning, seed: number): void {
    this.t = t;
    this.seed = seed;
    this.head.fill(-1);
  }

  bandAt(x: number): number {
    return Math.round(x / this.t.path.bandWidth);
  }

  /** Free width beside the path centre. Risky lanes are narrower, but never below the hard limit. */
  halfWidth(band: number, z: number): number {
    return Math.max(this.t.path.halfWidthHard, this.normalHalfWidth(z) * this.forks.widthFactor(band, z));
  }

  /** Width that is enough everywhere between z0 and z1, also across the end of a lane. */
  widestHalf(band: number, z0: number, z1: number): number {
    const factor = Math.max(this.forks.widthFactor(band, z0), this.forks.widthFactor(band, z1));
    return Math.max(this.t.path.halfWidthHard, this.normalHalfWidth(z0) * factor);
  }

  normalHalfWidth(z: number): number {
    return lerp(this.t.path.halfWidthEasy, this.t.path.halfWidthHard, difficultyAt(this.t, z));
  }

  /** Largest |dx/dz| a path may have at z. */
  slopeLimit(z: number): number {
    const v = speedAt(this.t, z) * this.events.speedFactor(z);
    return (this.t.path.maxLateralShare * maxLateralSpeed(this.t, v)) / v;
  }

  center(band: number, z: number): number {
    const s = this.slot(band, z);
    const i = this.segment(s, z);
    return this.evaluate(s, i, z);
  }

  /** Writes the lateral range the path centre covers between z0 and z1. */
  extent(band: number, z0: number, z1: number): void {
    const s = this.slot(band, z1);
    const i0 = this.segment(s, z0);
    const i1 = this.segment(s, z1);
    const a = this.evaluate(s, i0, z0);
    const b = this.evaluate(s, i1, z1);
    let lo = Math.min(a, b);
    let hi = Math.max(a, b);
    // Each segment is monotonic, so only nodes in between can extend the range.
    for (let i = i0 + 1; i <= i1; i++) {
      const x = this.nodeX[s * NODES + (i % NODES)]!;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    this.extentLo = lo;
    this.extentHi = hi;
  }

  private slot(band: number, z: number): number {
    const s = ((band % BANDS) + BANDS) % BANDS;
    if (this.head[s]! < 0 || this.bandOf[s] !== band) {
      this.bandOf[s] = band;
      this.head[s] = 0;
      this.nodeZ[s * NODES] = 0;
      this.nodeX[s * NODES] = band * this.t.path.bandWidth;
    }
    while (this.nodeZ[s * NODES + (this.head[s]! % NODES)]! <= z) this.grow(s, band);
    return s;
  }

  private grow(s: number, band: number): void {
    const { path } = this.t;
    const i = this.head[s]!;
    const from = s * NODES + (i % NODES);
    const z0 = this.nodeZ[from]!;
    const x0 = this.nodeX[from]!;
    const time = lerp(path.segmentTimeMin, path.segmentTimeMax, hash01(this.seed, SALT_TIME, band, i));
    const z1 = z0 + time * speedAt(this.t, z0);
    let x1 = x0;
    if (hash01(this.seed, SALT_HOLD, band, i) >= path.holdChance) {
      // The limit shrinks with speed. A segment is shorter than any event, so one of its ends is strictest.
      const reach = (Math.min(this.slopeLimit(z0), this.slopeLimit(z1)) * (z1 - z0)) / SMOOTHSTEP_PEAK;
      const amount = reach * lerp(0.35, 1, hash01(this.seed, SALT_REACH, band, i));
      // The path leans away from the side the player keeps dodging to.
      const leftShare = 0.5 + this.pressure.sideAt(z0) * this.t.adapt.pathShift;
      const dx = hash01(this.seed, SALT_SIDE, band, i) < leftShare ? -amount : amount;
      const mid = band * path.bandWidth;
      const limit = path.bandWidth / 2 - path.halfWidthEasy - 1;
      x1 = Math.abs(x0 + dx - mid) > limit ? x0 - dx : x0 + dx;
      x1 = Math.min(mid + limit, Math.max(mid - limit, x1));
    }
    const to = s * NODES + ((i + 1) % NODES);
    this.nodeZ[to] = z1;
    this.nodeX[to] = x1;
    this.head[s] = i + 1;
  }

  /** Index of the node at or before z. */
  private segment(s: number, z: number): number {
    const head = this.head[s]!;
    const oldest = Math.max(0, head - NODES + 1);
    let i = head - 1;
    while (i > oldest && this.nodeZ[s * NODES + (i % NODES)]! > z) i--;
    return i;
  }

  private evaluate(s: number, i: number, z: number): number {
    const a = s * NODES + (i % NODES);
    const b = s * NODES + ((i + 1) % NODES);
    const z0 = this.nodeZ[a]!;
    const k = Math.min(1, Math.max(0, (z - z0) / (this.nodeZ[b]! - z0)));
    return lerp(this.nodeX[a]!, this.nodeX[b]!, k * k * (3 - 2 * k));
  }
}
