import { DodgeObserver } from '../adapt/dodgeObserver';
import { Habits, NO_HABITS, type HabitSnapshot } from '../adapt/habits';
import { Commentator, type Insight } from '../adapt/insight';
import { Pressure } from '../adapt/pressure';
import type { SimTuning } from '../config/tuning';
import { BlockField } from '../world/blockField';
import { WorldEvents, type EventKind } from '../world/events';
import { Forks } from '../world/forks';
import { SafePaths } from '../world/safePath';
import { layersPassed, lerp, maxLateralSpeed, speedAt } from './pacing';

/** Complete, rendering-free state of one run. Same seed + same starting habits + same inputs = same run. */
export class Simulation {
  readonly forks: Forks;
  readonly events: WorldEvents;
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
  hallucinations = 0;
  lastHallucinationPoints = 0;
  /** Score factor of the current lane behind a prediction gate; 0 = not in a lane. */
  lane = 0;
  /** Counts lanes entered, including changes between lanes. */
  lanesEntered = 0;
  /** The running event and the one being announced. */
  event: EventKind | null = null;
  announced: EventKind | null = null;
  /** World layers entered after the first one. */
  layersEntered = 0;
  /** Crashes that can still be forgiven, how many were, and seconds left of passing through blocks. */
  rescues = 0;
  rescued = 0;
  ghost = 0;
  /** Focus energy 0..1 and the real seconds of focus left. */
  energy = 0;
  focusLeft = 0;
  /** Latest remark of the network; `insights` counts them so the UI notices new ones. */
  insight: Insight | null = null;
  insights = 0;

  constructor(public t: SimTuning, public seed: number) {
    this.dt = 1 / t.stepHz;
    this.habits = new Habits(t);
    this.pressure = new Pressure(t);
    this.forks = new Forks(t, seed);
    this.events = new WorldEvents(t, seed, this.forks);
    this.paths = new SafePaths(t, seed, this.pressure, this.forks, this.events);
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
    this.hallucinations = this.lastHallucinationPoints = 0;
    this.lane = this.lanesEntered = this.focusLeft = 0;
    this.energy = t.focus.startEnergy;
    this.event = this.announced = null;
    this.layersEntered = this.rescued = this.ghost = 0;
    this.rescues = t.rescue.count;
    this.forks.reset(t, seed);
    this.events.reset(t, seed);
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
    return Math.max(1, this.combo) * Math.max(1, this.lane) * this.novelty * (this.event === 'overheat' ? this.t.events.overheatScore : 1);
  }

  /** Game seconds per real second. The caller slows the loop; the step itself stays fixed. */
  get timeScale(): number {
    if (this.focusLeft <= 0) return 1;
    const { duration, timeScale, easeIn, easeOut } = this.t.focus;
    const k = Math.min(1, (duration - this.focusLeft) / easeIn, this.focusLeft / easeOut);
    return lerp(1, timeScale, k);
  }

  /** Needs a full charge. Returns false when nothing happened. */
  activateFocus(): boolean {
    if (this.crashed || this.energy < 1 || this.focusLeft > 0) return false;
    this.energy = 0;
    this.focusLeft = this.t.focus.duration;
    return true;
  }

  /** Advances one fixed step. `steer` is -1 (full left) to 1 (full right). */
  step(steer: number): void {
    if (this.crashed) return;
    const { dt, t } = this;
    const input = Math.min(1, Math.max(-1, steer));
    this.time += dt;
    if (this.focusLeft > 0) this.focusLeft = Math.max(0, this.focusLeft - dt / this.timeScale);
    this.prevX = this.x;
    this.prevZ = this.z;

    this.event = this.events.at(this.z);
    this.announced = this.events.announcedAt(this.z);
    this.layersEntered = layersPassed(t, this.z);
    this.speed = speedAt(t, this.z) * this.events.speedFactor(this.z);
    const target = input * maxLateralSpeed(t, this.speed);
    this.vx += (target - this.vx) * (1 - Math.exp(-dt / t.player.lateralResponse));
    this.x += this.vx * dt;
    this.z += this.speed * dt;

    if (this.comboTime > 0) {
      this.comboTime -= dt;
      if (this.comboTime <= 0) this.combo = this.comboTime = 0;
    }
    const lane = this.forks.laneAt(this.paths.bandAt(this.x), this.z)?.factor ?? 0;
    if (lane !== this.lane) {
      this.lane = lane;
      if (lane > 0) this.lanesEntered++;
    }
    this.score += (this.z - this.prevZ) * t.score.perMetre * this.multiplier;

    this.pressure.update(this.habits, this.x, this.z);
    this.blocks.update(this.x, this.z);
    const hit = this.blocks.sweep(this.prevX, this.prevZ, this.x, this.z, this.onNearMiss, this.onFake);
    // Never ends inside a block: a hit keeps the protection alive until the way is free.
    if (this.ghost > 0 && (!hit || this.ghost > dt)) this.ghost = Math.max(0, this.ghost - dt);
    else if (hit && this.ghost <= 0) this.collide();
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

  private collide(): void {
    if (this.rescues <= 0) {
      this.crashed = true;
      return;
    }
    this.rescues--;
    this.rescued++;
    this.ghost = this.t.rescue.ghost;
    this.combo = this.comboTime = 0;
  }

  private readonly onNearMiss = (_gap: number, side: number): void => {
    if (this.ghost > 0) return;
    const { score } = this.t;
    this.combo = Math.min(score.comboMax, this.combo + 1);
    this.comboTime = score.comboWindow;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.nearMisses++;
    if (this.focusLeft <= 0) this.energy = Math.min(1, this.energy + this.t.focus.perNearMiss + 1e-9);
    this.lastNearMissPoints = score.nearMiss * this.multiplier;
    this.lastNearMissSide = side;
    this.score += this.lastNearMissPoints;
  };

  private readonly onFake = (): void => {
    this.hallucinations++;
    this.lastHallucinationPoints = this.t.score.hallucination * this.multiplier;
    this.score += this.lastHallucinationPoints;
  };
}
