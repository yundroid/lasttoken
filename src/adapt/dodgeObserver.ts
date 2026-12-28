import type { SimTuning } from '../config/tuning';
import type { BlockField } from '../world/blockField';
import type { Dodge } from './habits';

/** Turns raw movement into decisions: which block was in the way and how it was avoided. */
export class DodgeObserver {
  private block = -1;
  private blockZ = 0;
  private startX = 0;
  private early = -1;
  private hard = 0;
  private cooldown = 0;
  private readonly dodge: Dodge = { side: 1, wide: null, early: 0, hard: 0 };

  reset(): void {
    this.block = -1;
    this.cooldown = 0;
  }

  /** Returns the finished dodge of this step, if any. The object is reused. */
  step(t: SimTuning, field: BlockField, x: number, z: number, speed: number, steer: number): Dodge | null {
    const a = t.adapt;
    const { radius } = t.player;
    if (this.cooldown > 0) {
      this.cooldown -= 1 / t.stepHz;
      return null;
    }
    const gone = this.block >= 0 && (!field.active[this.block] || field.z0[this.block] !== this.blockZ || z > this.blockZ);
    if (this.block < 0 || gone) {
      this.block = field.findAhead(x, z, a.lookTime * speed);
      if (this.block < 0) return null;
      this.blockZ = field.z0[this.block]!;
      this.startX = x;
      this.early = -1;
      this.hard = 0;
    }

    this.hard = Math.max(this.hard, Math.abs(steer));
    if (this.early < 0 && Math.abs(x - this.startX) > a.moveThreshold) {
      this.early = Math.min(1, (this.blockZ - z) / speed / a.lookTime);
    }
    const x0 = field.x0[this.block]!;
    const x1 = field.x1[this.block]!;
    if (x >= x0 - radius && x <= x1 + radius) return null;

    const d = this.dodge;
    d.side = x > x1 ? 1 : -1;
    d.early = this.early < 0 ? 1 : this.early;
    d.hard = Math.min(1, this.hard);
    const taken = field.gapBeside(this.block, d.side);
    const other = field.gapBeside(this.block, d.side > 0 ? -1 : 1);
    d.wide = taken > other * a.wideRatio ? 1 : other > taken * a.wideRatio ? 0 : null;
    this.block = -1;
    this.cooldown = a.dodgeCooldown;
    return d;
  }
}
