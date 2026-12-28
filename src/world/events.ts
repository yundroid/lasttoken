import type { SimTuning } from '../config/tuning';
import { lerp, speedAt } from '../core/pacing';
import { hash01 } from '../core/rng';
import type { Forks } from './forks';

export const EVENT_KINDS = ['contextLoss', 'noise', 'retraining', 'overheat'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

const RING = 8;
const SALT_KIND = 51;

/**
 * Timetable of world events. The first comes early, every other one sits in the pause
 * after a prediction gate, so an event never overlaps a gate. Only `overheat` changes the
 * simulation (speed and score); the safe path knows about its speed in advance.
 */
export class WorldEvents {
  private readonly start = new Float64Array(RING);
  private readonly end = new Float64Array(RING);
  private readonly kind = new Uint8Array(RING);
  private count = 0;

  constructor(private t: SimTuning, private seed: number, private readonly forks: Forks) {}

  reset(t: SimTuning, seed: number): void {
    this.t = t;
    this.seed = seed;
    this.count = 0;
  }

  /** Index of the event that is running or comes next at z, or -1 when it is long over. */
  private find(z: number): number {
    const { events } = this.t;
    while (this.count === 0 || this.end[(this.count - 1) % RING]! <= z) {
      const i = this.count;
      const after = i === 0 ? 0 : this.forks.endOf(i - 1);
      const start = i === 0 ? events.first : after + events.afterFork * speedAt(this.t, after);
      const previous = i === 0 ? 0 : this.kind[(i - 1) % RING]!;
      const roll = hash01(this.seed, SALT_KIND, i);
      this.start[i % RING] = start;
      this.end[i % RING] = start + events.duration * speedAt(this.t, start);
      // Never the same event twice in a row.
      this.kind[i % RING] = i === 0 ? Math.floor(roll * 4) : (previous + 1 + Math.floor(roll * 3)) % 4;
      this.count++;
    }
    let found = -1;
    for (let i = this.count - 1; i >= Math.max(0, this.count - RING); i--) {
      if (z < this.end[i % RING]!) found = i;
    }
    return found;
  }

  at(z: number): EventKind | null {
    const i = this.find(z);
    return i >= 0 && z >= this.start[i % RING]! ? EVENT_KINDS[this.kind[i % RING]!]! : null;
  }

  /** The event that is about to start, during its warning time. */
  announcedAt(z: number): EventKind | null {
    const i = this.find(z);
    if (i < 0) return null;
    const start = this.start[i % RING]!;
    const lead = this.t.events.warning * speedAt(this.t, z);
    return z < start && z >= start - lead ? EVENT_KINDS[this.kind[i % RING]!]! : null;
  }

  /** 0..1: fades in and out at the borders of the event. */
  strengthAt(kind: EventKind, z: number): number {
    const i = this.find(z);
    if (i < 0 || EVENT_KINDS[this.kind[i % RING]!] !== kind || z < this.start[i % RING]!) return 0;
    const ramp = this.t.events.ramp * speedAt(this.t, z);
    return Math.min(1, (z - this.start[i % RING]!) / ramp, (this.end[i % RING]! - z) / ramp);
  }

  speedFactor(z: number): number {
    return lerp(1, this.t.events.overheatSpeed, this.strengthAt('overheat', z));
  }
}
