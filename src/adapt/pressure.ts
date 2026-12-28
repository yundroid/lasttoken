import type { SimTuning } from '../config/tuning';
import { speedAt } from '../core/pacing';
import type { Habits } from './habits';

const BUCKETS = 64;

/**
 * How the network leans on the world ahead. The world is cut into short stretches and
 * the reaction for each is frozen once, before anything there is built. Later queries,
 * even from debug views, therefore always see the same world.
 */
export class Pressure {
  private readonly index = new Int32Array(BUCKETS);
  private readonly side = new Float64Array(BUCKETS);
  private readonly wide = new Float64Array(BUCKETS);
  private readonly refX = new Float64Array(BUCKETS);
  private next = 0;
  /** Distance the player reaches when the warm-up ends. */
  startZ = 0;

  constructor(private t: SimTuning) {}

  reset(t: SimTuning): void {
    this.t = t;
    this.index.fill(-1);
    this.next = 0;
    this.startZ = 0;
    const dt = 1 / t.stepHz;
    for (let time = 0; time < t.adapt.warmup; time += dt) this.startZ += speedAt(t, this.startZ) * dt;
  }

  /** Freezes every stretch that is about to be built. */
  update(habits: Habits, x: number, z: number): void {
    const { stretch, lead, strength } = this.t.adapt;
    while (this.next * stretch <= z + this.t.blocks.viewDistance + lead) {
      const i = this.next % BUCKETS;
      const on = this.next * stretch >= this.startZ ? strength : 0;
      this.index[i] = this.next;
      this.side[i] = habits.sideBias * on;
      this.wide[i] = habits.wideBias * on;
      this.refX[i] = x;
      this.next++;
    }
  }

  /** -1..1, positive = the player keeps dodging right. */
  sideAt(z: number): number {
    const i = this.find(z);
    return i < 0 ? 0 : this.side[i]!;
  }

  /** 0..1, how strongly the player prefers wide gaps. */
  wideAt(z: number): number {
    const i = this.find(z);
    return i < 0 ? 0 : this.wide[i]!;
  }

  /** Density factor at a place: denser on the favourite side, thinner on the other. */
  densityAt(x: number, z: number): number {
    const i = this.find(z);
    if (i < 0) return 1;
    return 1 + Math.sign(x - this.refX[i]!) * this.side[i]! * this.t.adapt.maxDensityShift;
  }

  private find(z: number): number {
    const n = Math.max(0, Math.floor(z / this.t.adapt.stretch));
    const i = n % BUCKETS;
    return this.index[i] === n ? i : -1;
  }
}
