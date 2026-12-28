import type { SimTuning } from '../config/tuning';

/** One dodge as seen by the observer. */
export interface Dodge {
  /** 1 = to the right, -1 = to the left. */
  side: 1 | -1;
  /** 1 = took the clearly wider gap, 0 = the narrower one, null = no real difference. */
  wide: 0 | 1 | null;
  /** 0 = moved at the last moment, 1 = as early as the block could be noticed. */
  early: number;
  /** Hardest steering during the dodge, 0..1. */
  hard: number;
}

/** What is remembered between runs. All values are shares in 0..1; 0.5 means "no habit". */
export interface HabitSnapshot {
  right: number;
  wide: number;
  early: number;
  hard: number;
  samples: number;
}

export const NO_HABITS: Readonly<HabitSnapshot> = { right: 0.5, wide: 0.5, early: 0.5, hard: 0.5, samples: 0 };

/**
 * The "network": plain exponential averages of the player's choices, recent ones
 * weighing most. Runs on the device and is simple enough to explain in one sentence.
 */
export class Habits implements HabitSnapshot {
  right = 0.5;
  wide = 0.5;
  early = 0.5;
  hard = 0.5;
  samples = 0;
  /** Plain counts of this run, for the analysis on the result screen. */
  dodges = 0;
  dodgesRight = 0;
  gapChoices = 0;
  gapChoicesWide = 0;

  constructor(private t: SimTuning) {}

  /** Starts a run. Remembered habits count as only a few samples, so they are quickly unlearned. */
  reset(t: SimTuning, from: Readonly<HabitSnapshot>): void {
    this.t = t;
    this.right = from.right;
    this.wide = from.wide;
    this.early = from.early;
    this.hard = from.hard;
    this.samples = Math.min(from.samples, t.adapt.carrySamples);
    this.dodges = this.dodgesRight = this.gapChoices = this.gapChoicesWide = 0;
  }

  learn(d: Dodge): void {
    const k = this.t.adapt.learnRate;
    this.right += ((d.side > 0 ? 1 : 0) - this.right) * k;
    this.early += (d.early - this.early) * k;
    this.hard += (d.hard - this.hard) * k;
    if (d.wide !== null) {
      this.wide += (d.wide - this.wide) * k;
      this.gapChoices++;
      this.gapChoicesWide += d.wide;
    }
    this.samples++;
    this.dodges++;
    if (d.side > 0) this.dodgesRight++;
  }

  /** 0..1: how much has been seen compared with what is needed for a judgement. */
  get confidence(): number {
    return Math.min(1, this.samples / this.t.adapt.confidentAfter);
  }

  /** -1 = always left, 1 = always right. Weak tendencies are treated as chance. */
  get sideBias(): number {
    return this.beyondChance(this.right * 2 - 1) * this.confidence;
  }

  /** 0..1: how strongly the player sticks to wide gaps. */
  get wideBias(): number {
    return Math.max(0, this.beyondChance(this.wide * 2 - 1)) * this.confidence;
  }

  /** 0..1, or null while the network has not seen enough. */
  get predictability(): number | null {
    if (this.confidence < 1) return null;
    const side = Math.abs(this.right * 2 - 1);
    const gap = Math.abs(this.wide * 2 - 1);
    return 1 - (1 - side) * (1 - gap * this.t.adapt.gapWeight);
  }

  /** Extra score factor for being hard to predict, 1 .. 1 + noveltyBonus. */
  get novelty(): number {
    const p = this.predictability;
    const { noveltyBelow, noveltyBonus } = this.t.adapt;
    if (p === null || p >= noveltyBelow) return 1;
    return 1 + noveltyBonus * (1 - p / noveltyBelow);
  }

  snapshot(): HabitSnapshot {
    const { right, wide, early, hard, samples } = this;
    return { right, wide, early, hard, samples };
  }

  private beyondChance(v: number): number {
    const { deadBand } = this.t.adapt;
    return (Math.sign(v) * Math.max(0, Math.abs(v) - deadBand)) / (1 - deadBand);
  }
}
