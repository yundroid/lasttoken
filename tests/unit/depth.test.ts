import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { autopilotSteer } from '../../src/core/autopilot';
import { Simulation } from '../../src/core/simulation';
import { Tutorial, tutorialTuning } from '../../src/core/tutorial';
import { MAX_BLOCKS } from '../../src/world/blockField';
import { playThrough } from './bots';

const t = tuning.sim;

describe('hallucinations', () => {
  it('are passed through, pay once and never count as a near miss', () => {
    const only = structuredClone(t);
    only.hallucination = { from: 0, chance: 0, dreamChance: 0, certainFrom: 0, certainTo: 1e9 };
    const sim = new Simulation(only, 4);
    let last = 0;
    while (sim.z < 2000) {
      sim.step(0);
      if (sim.hallucinations > last) expect(sim.hallucinations).toBe(last + 1);
      last = sim.hallucinations;
    }
    expect(sim.crashed).toBe(false);
    expect(sim.hallucinations).toBeGreaterThan(5);
    expect(sim.nearMisses).toBe(0);
    expect(sim.score).toBeGreaterThan(sim.hallucinations * t.score.hallucination);
  });

  it('are rare, start late and never stand beside a rewarded narrow gap', () => {
    const sim = new Simulation(t, 12);
    let fake = 0;
    let all = 0;
    playThrough(sim, 'wide', 6000, () => {
      if (Math.floor(sim.z / 200) === Math.floor(sim.prevZ / 200)) return;
      const b = sim.blocks;
      for (let i = 0; i < MAX_BLOCKS; i++) {
        if (!b.active[i]) continue;
        all++;
        fake += b.fake[i]!;
        if (b.fake[i]) expect(b.z1[i]!).toBeGreaterThan(t.hallucination.from - 10);
        if (b.gate[i]) expect(b.fake[i]).toBe(0);
      }
    });
    expect(fake / all).toBeGreaterThan(0.03);
    expect(fake / all).toBeLessThan(0.1);
  });
});

describe('prediction gates', () => {
  it('leave a free run-up and make risky lanes denser than safe ones', () => {
    let risky = 0;
    let safe = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const sim = new Simulation(t, seed);
      const { fork } = t;
      while (sim.z < fork.first - 60) sim.step(autopilotSteer(sim));
      const b = sim.blocks;
      for (let i = 0; i < MAX_BLOCKS; i++) {
        if (!b.active[i]) continue;
        const mid = (b.z0[i]! + b.z1[i]!) / 2;
        const inRunUp = b.z1[i]! > fork.first - 50 && b.z0[i]! < fork.first;
        expect(inRunUp).toBe(false);
        const lane = sim.forks.laneAt(sim.paths.bandAt((b.x0[i]! + b.x1[i]!) / 2), mid);
        if (lane) {
          if (lane.factor > 1) risky++;
          else safe++;
        }
      }
    }
    expect(risky / safe).toBeGreaterThan(1.4);
  });

  it('pay the factor only while the player stays in the risky lane', () => {
    const sim = new Simulation(t, 2);
    while (sim.lane === 0) {
      sim.step(autopilotSteer(sim));
    }
    const band = sim.paths.bandAt(sim.x);
    const other = sim.forks.laneAt(band + 1, sim.z)!.factor;
    expect(new Set([sim.lane, other]).has(1)).toBe(true);
    expect(Math.max(sim.lane, other)).toBeGreaterThan(1);
    sim.x = (band + 1) * t.path.bandWidth;
    sim.step(0);
    expect(sim.lane).toBe(other);
    expect(sim.multiplier).toBeGreaterThanOrEqual(other);
  });

  it('come at a readable pace', () => {
    const sim = new Simulation(t, 2);
    const entered: number[] = [];
    let last = 0;
    while (sim.z < 5000) {
      sim.step(autopilotSteer(sim));
      if (sim.lane > 0 && last === 0) entered.push(sim.time);
      last = sim.lane;
    }
    expect(entered[0]).toBeGreaterThan(20);
    for (let i = 1; i < entered.length; i++) expect(entered[i]! - entered[i - 1]!).toBeGreaterThan(20);
  });
});

describe('focus', () => {
  it('needs a full charge, lasts 2.5 real seconds and slows the world', () => {
    const sim = new Simulation(t, 1);
    expect(sim.activateFocus()).toBe(false);
    const pass = () => (sim as unknown as { onNearMiss(g: number, s: number): void }).onNearMiss(0.1, 1);
    for (let i = 0; i < 4; i++) pass();
    expect(sim.activateFocus()).toBe(false);
    pass();
    expect(sim.energy).toBe(1);
    expect(sim.activateFocus()).toBe(true);
    expect(sim.activateFocus()).toBe(false);
    const from = sim.time;
    let real = 0;
    while (sim.focusLeft > 0) {
      real += sim.dt / sim.timeScale;
      sim.step(0);
    }
    expect(real).toBeCloseTo(t.focus.duration, 1);
    expect(sim.time - from).toBeLessThan(t.focus.duration * 0.65);
    expect(sim.timeScale).toBe(1);
  });
});

describe('tutorial', () => {
  const lesson = (steer: (step: string) => number) => {
    const sim = new Simulation(tutorialTuning(t), 1);
    const tutorial = new Tutorial();
    const steps = [tutorial.step];
    let time = 0;
    let focused = false;
    while (tutorial.step !== 'done' && time < 60) {
      time += sim.dt;
      const input = steer(tutorial.step);
      sim.step(input);
      if (sim.crashed) tutorial.forgive(sim);
      if (tutorial.update(sim.dt, sim, input)) steps.push(tutorial.step);
      if (tutorial.step === 'focus') focused = sim.activateFocus() || focused;
    }
    return { sim, steps, time, focused };
  };

  it('goes through every step in 20 seconds and offers focus', () => {
    const { sim, steps, time, focused } = lesson((s) => (s === 'right' ? 1 : s === 'left' ? -1 : 0));
    expect(steps).toEqual(['right', 'left', 'dodge', 'fake', 'focus', 'done']);
    expect(time).toBeCloseTo(20, 0);
    expect(focused).toBe(true);
    expect(sim.lanesEntered).toBe(0);
  });

  it('ends even when the player does nothing', () => {
    expect(lesson(() => 0).time).toBeCloseTo(20, 0);
  });
});
