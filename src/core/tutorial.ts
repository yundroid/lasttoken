import type { SimTuning } from '../config/tuning';
import { tuning } from '../config/tuning';
import type { Simulation } from './simulation';

export type TutorialStep = 'right' | 'left' | 'dodge' | 'fake' | 'focus' | 'done';

/** A gentle world: constant low speed, few blocks, then a stretch where every block is fake. */
export function tutorialTuning(base: SimTuning): SimTuning {
  const { speed, density, steer, dodge, fake } = tuning.tutorial;
  const t = structuredClone(base);
  t.speed.start = t.speed.max = speed;
  t.blocks.densityEasy = t.blocks.densityHard = density;
  t.blocks.clearStart = steer * speed;
  t.hallucination.chance = 0;
  t.hallucination.certainFrom = (steer + dodge) * speed;
  t.hallucination.certainTo = (steer + dodge + fake) * speed;
  t.fork.first = Infinity;
  t.events.first = Infinity;
  t.layers.start = 0;
  t.adapt.strength = 0;
  return t;
}

/** Learning by playing. Runs on real time, so it always ends after about 20 seconds. */
export class Tutorial {
  step: TutorialStep = 'right';
  private time = 0;
  private held = 0;
  private hitPause = 0;

  /** Returns true when the step changed. */
  update(dt: number, sim: Simulation, steer: number): boolean {
    const before = this.step;
    const { steer: steerTime, dodge, fake, focus, hold } = tuning.tutorial;
    this.time += dt;
    this.hitPause = Math.max(0, this.hitPause - dt);
    if (this.step === 'right' || this.step === 'left') {
      const wanted = this.step === 'right' ? 1 : -1;
      this.held = steer * wanted > 0.3 ? this.held + dt : 0;
      if (this.held >= hold) {
        this.held = 0;
        this.step = this.step === 'right' ? 'left' : 'dodge';
      }
    }
    if (this.time >= steerTime + dodge + fake + focus) this.step = 'done';
    else if (this.time >= steerTime + dodge + fake) {
      if (this.step !== 'focus') sim.energy = 1;
      this.step = 'focus';
    } else if (this.time >= steerTime + dodge) this.step = 'fake';
    else if (this.time >= steerTime) this.step = 'dodge';
    return this.step !== before;
  }

  /** Hits do not end the lesson. Returns true when this one is worth mentioning. */
  forgive(sim: Simulation): boolean {
    sim.crashed = false;
    if (this.hitPause > 0) return false;
    this.hitPause = tuning.tutorial.hitPause;
    return true;
  }
}
