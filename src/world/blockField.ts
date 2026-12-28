import type { Pressure } from '../adapt/pressure';
import type { SimTuning } from '../config/tuning';
import { difficultyAt, DREAM, layerAt, lerp, speedAt } from '../core/pacing';
import { hash01 } from '../core/rng';
import { segmentBoxDistance } from './geometry';
import type { SafePaths } from './safePath';

export const ROWS = 32;
export const SLOTS = 64;
export const MAX_BLOCKS = ROWS * SLOTS;

const SALT_FILL = 21;
const SALT_WIDE = 22;
const SALT_WIDTH = 23;
const SALT_OFFSET = 24;
const SALT_DEPTH = 25;
const SALT_JITTER = 26;
const SALT_HEIGHT = 27;
const SALT_SHIFT = 28;
const SALT_NARROW = 29;
const SALT_FAKE = 30;
const SALT_DRIFT = 31;
/** Extra clear length in front of and behind a block when carving the path. */
const PATH_MARGIN = 0.5;

/**
 * Pooled obstacle field: a ring of rows, each a ring of lateral slots. A block is a
 * pure function of (seed, row, slot) and the network's frozen reaction at that distance.
 */
export class BlockField {
  readonly active = new Uint8Array(MAX_BLOCKS);
  readonly x0 = new Float64Array(MAX_BLOCKS);
  readonly x1 = new Float64Array(MAX_BLOCKS);
  readonly z0 = new Float64Array(MAX_BLOCKS);
  readonly z1 = new Float64Array(MAX_BLOCKS);
  readonly height = new Float64Array(MAX_BLOCKS);
  readonly tint = new Float64Array(MAX_BLOCKS);
  /** 1 = the gap to the right of this block is a rewarded narrow gap. */
  readonly gate = new Uint8Array(MAX_BLOCKS);
  /** 1 = hallucination: looks unstable and can be passed through. */
  readonly fake = new Uint8Array(MAX_BLOCKS);
  /** Retraining: sideways offset the block is drawn with while still far away. Collision ignores it. */
  readonly drift = new Float64Array(MAX_BLOCKS);
  /** Smallest gap to the player while passing; -1 once the pass was reported. */
  private readonly gap = new Float64Array(MAX_BLOCKS);

  private readonly rowZ = new Float64Array(ROWS);
  private readonly rowIndex = new Int32Array(ROWS);
  private newest = -1;
  private lowSlot = 0;
  /** Changes whenever any block changes, so the renderer knows when to upload. */
  revision = 0;

  constructor(
    private t: SimTuning,
    private seed: number,
    private readonly paths: SafePaths,
    private readonly pressure: Pressure,
  ) {}

  reset(t: SimTuning, seed: number, x: number): void {
    this.t = t;
    this.seed = seed;
    this.active.fill(0);
    this.rowIndex.fill(-1);
    this.newest = -1;
    this.lowSlot = this.lowSlotFor(x);
    this.update(x, 0);
    this.revision++;
  }

  update(x: number, z: number): void {
    this.slide(this.lowSlotFor(x));
    for (;;) {
      const next = this.newest + 1;
      const ring = next % ROWS;
      const wantedZ = this.newest < 0
        ? this.t.blocks.clearStart
        : this.rowZ[this.newest % ROWS]! + this.rowSpacing(this.rowZ[this.newest % ROWS]!);
      const nextZ = this.paths.forks.skipClearing(wantedZ);
      if (nextZ > z + this.t.blocks.viewDistance) return;
      // Never recycle a row that can still be seen.
      if (this.rowIndex[ring]! >= 0 && this.rowZ[ring]! > z - this.t.blocks.keepBehind) return;
      this.rowIndex[ring] = next;
      this.rowZ[ring] = nextZ;
      this.newest = next;
      for (let s = this.lowSlot; s < this.lowSlot + SLOTS; s++) this.fill(ring, s);
      this.markGates(ring, this.lowSlot, this.lowSlot + SLOTS);
      this.revision++;
    }
  }

  rowSpacing(z: number): number {
    const { rowTimeEasy, rowTimeHard } = this.t.blocks;
    return lerp(rowTimeEasy, rowTimeHard, difficultyAt(this.t, z)) * speedAt(this.t, z);
  }

  /**
   * Tests a movement step. Returns true on a hit; `onNearMiss` receives the gap of
   * every block that was just passed closely, `onFake` every hallucination passed through.
   */
  sweep(
    ax: number, az: number, bx: number, bz: number,
    onNearMiss: (gap: number, side: number) => void,
    onFake: () => void,
  ): boolean {
    const { radius } = this.t.player;
    const reach = this.t.blocks.maxDepth + this.rowSpacing(bz) * this.t.blocks.rowJitter + 2;
    const slot = Math.floor(bx / this.t.blocks.slotWidth);
    let hit = false;
    for (let r = 0; r < ROWS; r++) {
      if (this.rowIndex[r]! < 0 || Math.abs(this.rowZ[r]! - bz) > reach) continue;
      // A block may be two slots wide and its row shifted by up to one more.
      for (let s = slot - 3; s <= slot + 2; s++) {
        const i = r * SLOTS + mod(s, SLOTS);
        if (!this.active[i]) continue;
        const z0 = this.z0[i]!;
        const z1 = this.z1[i]!;
        if (bz < z0 - radius || az > z1 + radius) {
          if (az > z1 && this.gap[i]! >= 0) {
            const gap = this.gap[i]!;
            this.gap[i] = -1;
            if (!this.fake[i] && gap < this.t.score.nearMissDistance) onNearMiss(gap, this.x0[i]! > bx ? 1 : -1);
          }
          continue;
        }
        const gap = segmentBoxDistance(ax, az, bx, bz, this.x0[i]!, this.x1[i]!, z0, z1) - radius;
        if (this.fake[i]) {
          if (gap <= 0 && this.gap[i]! >= 0) onFake();
          if (gap <= 0) this.gap[i] = -1;
          continue;
        }
        if (gap <= 0) hit = true;
        if (this.gap[i]! >= 0) this.gap[i] = Math.min(this.gap[i]!, Math.max(gap, 0));
      }
    }
    return hit;
  }

  /** Nearest block straight ahead of x within `reach`, or -1. */
  findAhead(x: number, z: number, reach: number): number {
    const { radius } = this.t.player;
    const slot = Math.floor(x / this.t.blocks.slotWidth);
    let best = -1;
    let bestZ = z + reach;
    for (let r = 0; r < ROWS; r++) {
      if (this.rowIndex[r]! < 0) continue;
      for (let s = slot - 3; s <= slot + 2; s++) {
        const i = r * SLOTS + mod(s, SLOTS);
        if (!this.active[i] || this.z0[i]! <= z || this.z0[i]! >= bestZ) continue;
        if (x < this.x0[i]! - radius || x > this.x1[i]! + radius) continue;
        best = i;
        bestZ = this.z0[i]!;
      }
    }
    return best;
  }

  /** Free width directly beside a block in its own row, capped at two slots. */
  gapBeside(block: number, side: 1 | -1): number {
    const row = Math.floor(block / SLOTS) * SLOTS;
    let gap = 2 * this.t.blocks.slotWidth;
    for (let n = 1; n <= 4; n++) {
      const i = row + mod((block % SLOTS) + side * n, SLOTS);
      if (!this.active[i]) continue;
      const free = side > 0 ? this.x0[i]! - this.x1[block]! : this.x0[block]! - this.x1[i]!;
      if (free > 0) gap = Math.min(gap, free);
    }
    return gap;
  }

  /** True when the step from az to bz went through a rewarded gap. Each pays once. */
  takeGate(x: number, az: number, bz: number): boolean {
    const slot = Math.floor(x / this.t.blocks.slotWidth);
    for (let r = 0; r < ROWS; r++) {
      if (this.rowIndex[r]! < 0 || this.rowZ[r]! <= az || this.rowZ[r]! > bz) continue;
      for (let s = slot - 3; s <= slot + 1; s++) {
        const i = r * SLOTS + mod(s, SLOTS);
        if (!this.gate[i] || x <= this.x1[i]! || x >= this.x0[r * SLOTS + mod(s + 1, SLOTS)]!) continue;
        this.gate[i] = 0;
        this.revision++;
        return true;
      }
    }
    return false;
  }

  private lowSlotFor(x: number): number {
    return Math.floor(x / this.t.blocks.slotWidth) - SLOTS / 2;
  }

  private slide(target: number): void {
    if (target === this.lowSlot) return;
    const from = target > this.lowSlot ? Math.max(this.lowSlot + SLOTS, target) : target;
    const to = target > this.lowSlot ? target + SLOTS : Math.min(this.lowSlot, target + SLOTS);
    this.lowSlot = target;
    for (let r = 0; r < ROWS; r++) {
      if (this.rowIndex[r]! < 0) continue;
      for (let s = from; s < to; s++) this.fill(r, s);
      this.markGates(r, from - 1, to);
    }
    this.revision++;
  }

  private isWide(row: number, slot: number): boolean {
    return hash01(this.seed, SALT_WIDE, row, Math.floor(slot / 2)) < this.t.blocks.wideChance;
  }

  private isFilled(row: number, slot: number, rowZ: number): boolean {
    const b = this.t.blocks;
    const density = lerp(b.densityEasy, b.densityHard, difficultyAt(this.t, rowZ));
    const x = (slot + 0.5) * b.slotWidth;
    const factor = this.pressure.densityAt(x, rowZ) * this.paths.forks.densityFactor(this.paths.bandAt(x), rowZ);
    return hash01(this.seed, SALT_FILL, row, slot) < density * factor;
  }

  /** Should the gap between this slot and the next become a narrow, rewarded one? */
  private isNarrow(row: number, slot: number, rowZ: number): boolean {
    const chance = this.pressure.wideAt(rowZ) * this.t.adapt.narrowChance;
    return chance > 0
      && hash01(this.seed, SALT_NARROW, row, slot) < chance
      && !this.isWide(row, slot) && !this.isWide(row, slot + 1)
      && this.isFilled(row, slot, rowZ) && this.isFilled(row, slot + 1, rowZ);
  }

  /** A gate exists only where both neighbours survived with their full width. */
  private markGates(ring: number, from: number, to: number): void {
    const row = this.rowIndex[ring]!;
    const rowZ = this.rowZ[ring]!;
    for (let s = from; s < to; s++) {
      const i = ring * SLOTS + mod(s, SLOTS);
      const next = ring * SLOTS + mod(s + 1, SLOTS);
      const open = this.active[i] && this.active[next] && this.isNarrow(row, s, rowZ)
        && Math.abs(this.x0[next]! - this.x1[i]! - this.t.blocks.minGap) < 1e-6;
      this.gate[i] = open ? 1 : 0;
    }
  }

  private fill(ring: number, slot: number): void {
    const b = this.t.blocks;
    const row = this.rowIndex[ring]!;
    const rowZ = this.rowZ[ring]!;
    const i = ring * SLOTS + mod(slot, SLOTS);
    this.active[i] = 0;
    this.gate[i] = 0;

    // Two neighbouring slots sometimes merge into one wide block owned by the even slot.
    const even = mod(slot, 2) === 0;
    const wide = this.isWide(row, slot);
    if (wide && !even) return;
    if (!this.isFilled(row, slot, rowZ)) return;

    const room = (wide ? 2 : 1) * b.slotWidth - b.minGap;
    const width = lerp(wide ? b.slotWidth : b.minWidth, room, hash01(this.seed, SALT_WIDTH, row, slot));
    // Every row is shifted sideways, otherwise the gaps would line up into free lanes.
    const shift = hash01(this.seed, SALT_SHIFT, row) * b.slotWidth;
    const left = slot * b.slotWidth + shift + b.minGap / 2;
    let x0 = left + (room - width) * hash01(this.seed, SALT_OFFSET, row, slot);
    let x1 = x0 + width;
    // Narrow gaps grow existing blocks towards each other; they never add blocks.
    const narrowLeft = this.isNarrow(row, slot - 1, rowZ);
    const narrowRight = this.isNarrow(row, slot, rowZ);
    if (narrowLeft) x0 = left;
    if (narrowRight) x1 = left + room;
    const depth = lerp(b.minDepth, b.maxDepth, hash01(this.seed, SALT_DEPTH, row, slot));
    const aligned = narrowLeft || narrowRight ? 0 : 1;
    const jitter = aligned * (hash01(this.seed, SALT_JITTER, row, slot) * 2 - 1) * b.rowJitter * this.rowSpacing(rowZ);
    const z0 = rowZ + jitter - depth / 2;
    const z1 = z0 + depth;

    // Carve out the safe paths: keep the larger remaining side, or drop the block.
    const lastBand = this.paths.bandAt(x1);
    for (let band = this.paths.bandAt(x0); band <= lastBand; band++) {
      const half = this.paths.widestHalf(band, z0 - PATH_MARGIN, z1 + PATH_MARGIN);
      this.paths.extent(band, z0 - PATH_MARGIN, z1 + PATH_MARGIN);
      const lo = this.paths.extentLo - half;
      const hi = this.paths.extentHi + half;
      if (x1 <= lo || x0 >= hi) continue;
      if (lo - x0 >= x1 - hi) x1 = lo;
      else x0 = hi;
      if (x1 - x0 < b.minWidth) return;
    }

    this.active[i] = 1;
    this.x0[i] = x0;
    this.x1[i] = x1;
    this.z0[i] = z0;
    this.z1[i] = z1;
    this.gap[i] = Infinity;
    const h = this.t.hallucination;
    const certain = rowZ >= h.certainFrom && rowZ < h.certainTo;
    // Narrow gaps promise two real walls, so their blocks are never fake.
    const unstable = rowZ >= h.from && aligned === 1 && hash01(this.seed, SALT_FAKE, row, slot) < (layerAt(this.t, rowZ) === DREAM ? h.dreamChance : h.chance);
    this.fake[i] = certain || unstable ? 1 : 0;
    const moving = aligned === 1 && this.paths.events.at(rowZ) === 'retraining';
    this.drift[i] = moving ? (hash01(this.seed, SALT_DRIFT, row, slot) * 2 - 1) * this.t.events.drift : 0;
    const tall = hash01(this.seed, SALT_HEIGHT, row, slot);
    this.height[i] = lerp(b.minHeight, b.maxHeight, tall * tall);
    this.tint[i] = hash01(this.seed, SALT_HEIGHT, slot, row);
  }
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}
