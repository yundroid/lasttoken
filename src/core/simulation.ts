import type { SimTuning } from '../config/tuning';
import { BlockField } from '../world/blockField';
import { SafePaths } from '../world/safePath';
import { maxLateralSpeed, speedAt } from './pacing';

/** Complete, rendering-free state of one run. Same seed + same inputs = same run. */
export class Simulation {
  readonly paths: SafePaths;
  readonly blocks: BlockField;
  readonly dt: number;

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

  constructor(public t: SimTuning, public seed: number) {
    this.dt = 1 / t.stepHz;
    this.paths = new SafePaths(t, seed);
    this.blocks = new BlockField(t, seed, this.paths);
    this.reset(t, seed);
  }

  reset(t: SimTuning, seed: number): void {
    this.t = t;
    this.seed = seed;
    this.x = this.z = this.prevX = this.prevZ = this.vx = this.time = 0;
    this.speed = speedAt(t, 0);
    this.crashed = false;
    this.score = this.combo = this.comboTime = this.bestCombo = this.nearMisses = 0;
    this.lastNearMissPoints = this.lastNearMissSide = 0;
    this.paths.reset(t, seed);
    this.blocks.reset(t, seed, 0);
  }

  /** Score multiplier currently applied to everything the player earns. */
  get multiplier(): number {
    return Math.max(1, this.combo);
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

    this.blocks.update(this.x, this.z);
    this.crashed = this.blocks.sweep(this.prevX, this.prevZ, this.x, this.z, this.onNearMiss);
  }

  private readonly onNearMiss = (_gap: number, side: number): void => {
    const { score } = this.t;
    this.combo = Math.min(score.comboMax, this.combo + 1);
    this.comboTime = score.comboWindow;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.nearMisses++;
    this.lastNearMissPoints = score.nearMiss * this.combo;
    this.lastNearMissSide = side;
    this.score += this.lastNearMissPoints;
  };
}
