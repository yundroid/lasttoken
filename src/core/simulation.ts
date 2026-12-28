import { DodgeObserver } from '../adapt/dodgeObserver';
import { Habits, NO_HABITS, type HabitSnapshot } from '../adapt/habits';
import { Commentator, type Insight } from '../adapt/insight';
import { Pressure } from '../adapt/pressure';
import type { SimTuning } from '../config/tuning';
import { BlockField } from '../world/blockField';
import { SafePaths } from '../world/safePath';
import { maxLateralSpeed, speedAt } from './pacing';

/** Complete, rendering-free state of one run. Same seed + same starting habits + same inputs = same run. */
export class Simulation {
  readonly paths: SafePaths;
  readonly blocks: BlockField;
  readonly habits: Habits;
  readonly pressure: Pressure;
  readonly dt: number;
  private readonly observer = new DodgeObserver();
  private readonly commentator = new Commentator();

  x = 0;
  z = 0;
  prevX = 0;
  prevZ = 0;
  vx = 0;
  speed = 0;
  time = 0;
  crashed = false;

  score = 0;
  /** 0 = no combo running, otherwise the multiplier (1..comboMax). */
  combo = 0;
  comboTime = 0;
  bestCombo = 0;
  nearMisses = 0;
  lastNearMissPoints = 0;
  /** 1 = block was on the right, -1 = on the left. */
  lastNearMissSide = 0;
  narrowGaps = 0;
  lastNarrowPoints = 0;
  /** Latest remark of the network; `insights` counts them so the UI notices new ones. */
  insight: Insight | null = null;
  insights = 0;

  constructor(public t: SimTuning, public seed: number) {
    this.dt = 1 / t.stepHz;
    this.habits = new Habits(t);
    this.pressure = new Pressure(t);
    this.paths = new SafePaths(t, seed, this.pressure);
    this.blocks = new BlockField(t, seed, this.paths, this.pressure);
    this.reset(t, seed);
  }

  reset(t: SimTuning, seed: number, habits: Readonly<HabitSnapshot> = NO_HABITS): void {
    this.t = t;
    this.seed = seed;
    this.x = this.z = this.prevX = this.prevZ = this.vx = this.time = 0;
    this.speed = speedAt(t, 0);
    this.crashed = false;
    this.score = this.combo = this.comboTime = this.bestCombo = this.nearMisses = 0;
    this.lastNearMissPoints = this.lastNearMissSide = 0;
    this.narrowGaps = this.lastNarrowPoints = this.insights = 0;
    this.insight = null;
    this.habits.reset(t, habits);
    this.observer.reset();
    this.commentator.reset();
    this.pressure.reset(t);
    this.pressure.update(this.habits, 0, 0);
    this.paths.reset(t, seed);
    this.blocks.reset(t, seed, 0);
  }

  /** False during the warm-up at the start of a run. */
  get networkActive(): boolean {
    return this.t.adapt.strength > 0 && this.z >= this.pressure.startZ;
  }

  /** Bonus factor for unpredictable play. */
  get novelty(): number {
    return this.networkActive ? this.habits.novelty : 1;
  }

  /** Score multiplier currently applied to everything the player earns. */
  get multiplier(): number {
    return Math.max(1, this.combo) * this.novelty;
  }

  /** Advances one fixed step. `steer` is -1 (full left) to 1 (full right). */
  step(steer: number): void {
    if (this.crashed) return;
    const { dt, t } = this;
    const input = Math.min(1, Math.max(-1, steer));
    this.time += dt;
    this.prevX = this.x;
    this.prevZ = this.z;

    this.speed = speedAt(t, this.z);
    const target = input * maxLateralSpeed(t, this.speed);
    this.vx += (target - this.vx) * (1 - Math.exp(-dt / t.player.lateralResponse));
    this.x += this.vx * dt;
    this.z += this.speed * dt;

    if (this.comboTime > 0) {
      this.comboTime -= dt;
      if (this.comboTime <= 0) this.combo = this.comboTime = 0;
    }
    this.score += (this.z - this.prevZ) * t.score.perMetre * this.multiplier;

    this.pressure.update(this.habits, this.x, this.z);
    this.blocks.update(this.x, this.z);
    this.crashed = this.blocks.sweep(this.prevX, this.prevZ, this.x, this.z, this.onNearMiss);
    if (this.crashed) return;

    if (this.blocks.takeGate(this.x, this.prevZ, this.z)) {
      this.narrowGaps++;
      this.lastNarrowPoints = t.score.narrowGap * this.multiplier;
      this.score += this.lastNarrowPoints;
    }
    this.commentator.tick(dt);
    const dodge = this.observer.step(t, this.blocks, this.x, this.z, this.speed, input);
    if (dodge) {
      const remark = this.commentator.comment(t, this.habits, dodge, this.networkActive);
      this.habits.learn(dodge);
      if (remark) {
        this.insight = remark;
        this.insights++;
      }
    }
  }

  private readonly onNearMiss = (_gap: number, side: number): void => {
    const { score } = this.t;
    this.combo = Math.min(score.comboMax, this.combo + 1);
    this.comboTime = score.comboWindow;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.nearMisses++;
    this.lastNearMissPoints = score.nearMiss * this.multiplier;
    this.lastNearMissSide = side;
    this.score += this.lastNearMissPoints;
  };
}
