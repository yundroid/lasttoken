import './debugPanel.css';
import type { Habits } from '../adapt/habits';
import { tuning } from '../config/tuning';
import { h } from './dom';

export interface DebugInfo {
  fps: number;
  resolution: number;
  seed: number;
  speed: number;
  time: number;
  tiltAngle: number;
  steer: number;
  habits: Habits;
  /** Side reaction built into the world at the player's position. */
  pressure: number;
}

export interface DebugOptions {
  autopilot: boolean;
  showPath: boolean;
}

type Slider = [label: string, group: Record<string, unknown>, key: string, min: number, max: number, step: number];

/** Developer tool for ?debug=1. Labels stay in English: players never see it. */
export class DebugPanel {
  readonly options: DebugOptions = { autopilot: false, showPath: true };
  private readonly readout = h('pre');
  private nextUpdate = 0;

  constructor(root: HTMLElement) {
    const { sim } = tuning;
    const group = (o: object) => o as Record<string, unknown>;
    const live: Slider[] = [
      ['dead zone °', group(tuning.tilt), 'deadZone', 0, 6, 0.1],
      ['full tilt °', group(tuning.tilt), 'fullTilt', 8, 45, 1],
      ['tilt curve', group(tuning.tilt), 'exponent', 1, 2.5, 0.05],
      ['smoothing s', group(tuning.tilt), 'smoothing', 0, 0.2, 0.005],
      ['camera roll °', group(tuning.camera), 'roll', 0, 40, 1],
      ['camera yaw °', group(tuning.camera), 'yaw', 0, 20, 1],
      ['camera fov °', group(tuning.camera), 'fov', 45, 80, 1],
      ['eye height', group(tuning.camera), 'eyeHeight', 0.6, 3, 0.05],
    ];
    const nextRun: Slider[] = [
      ['start speed', group(sim.speed), 'start', 10, 50, 1],
      ['max speed', group(sim.speed), 'max', 40, 120, 1],
      ['speed ramp m', group(sim.speed), 'rampDistance', 500, 8000, 100],
      ['difficulty m', group(sim.difficulty), 'rampDistance', 500, 8000, 100],
      ['lateral base', group(sim.player), 'lateralBase', 4, 25, 0.5],
      ['lateral/speed', group(sim.player), 'lateralPerSpeed', 0, 0.6, 0.01],
      ['response s', group(sim.player), 'lateralResponse', 0.02, 0.3, 0.01],
      ['density easy', group(sim.blocks), 'densityEasy', 0.1, 0.9, 0.01],
      ['density hard', group(sim.blocks), 'densityHard', 0.1, 0.95, 0.01],
      ['path easy', group(sim.path), 'halfWidthEasy', 1.5, 6, 0.1],
      ['path hard', group(sim.path), 'halfWidthHard', 0.8, 3, 0.1],
      ['network', group(sim.adapt), 'strength', 0, 1, 0.1],
      ['net warm-up s', group(sim.adapt), 'warmup', 0, 30, 1],
      ['learn rate', group(sim.adapt), 'learnRate', 0.05, 0.5, 0.01],
      ['near miss m', group(sim.score), 'nearMissDistance', 0.2, 1.5, 0.05],
    ];

    const copy = h('button', '', 'copy values');
    copy.addEventListener('click', () => {
      const json = JSON.stringify(tuning, null, 1);
      void navigator.clipboard?.writeText(json).then(
        () => (copy.textContent = 'copied'),
        () => window.prompt('tuning', json),
      );
    });

    root.append(h(
      'aside', 'debug',
      this.readout,
      this.checkbox('show safe path', 'showPath'),
      this.checkbox('autopilot', 'autopilot'),
      copy,
      h('details', '', h('summary', '', 'live tuning'), ...live.map(slider)),
      h('details', '', h('summary', '', 'next run tuning'), ...nextRun.map(slider)),
    ));
  }

  update(now: number, info: DebugInfo): void {
    if (now < this.nextUpdate) return;
    this.nextUpdate = now + 150;
    this.readout.textContent = [
      `fps ${info.fps.toFixed(0)}  res ${info.resolution.toFixed(2)}`,
      `seed ${info.seed}`,
      `speed ${info.speed.toFixed(1)} m/s  time ${info.time.toFixed(1)} s`,
      `tilt ${info.tiltAngle.toFixed(1)}°  steer ${info.steer.toFixed(2)}`,
      `right ${pct(info.habits.right)}  wide ${pct(info.habits.wide)}  samples ${info.habits.samples}`,
      `early ${pct(info.habits.early)}  hard ${pct(info.habits.hard)}`,
      `bias ${info.habits.sideBias.toFixed(2)}  here ${info.pressure.toFixed(2)}`,
    ].join('\n');
  }

  private checkbox(label: string, key: keyof DebugOptions): HTMLElement {
    const box = h('input');
    box.type = 'checkbox';
    box.checked = this.options[key];
    box.addEventListener('change', () => (this.options[key] = box.checked));
    return h('label', '', label, box);
  }
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function slider([label, target, key, min, max, step]: Slider): HTMLElement {
  const input = h('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(target[key]);
  const value = h('output', '', String(target[key]));
  input.addEventListener('input', () => {
    target[key] = Number(input.value);
    value.textContent = input.value;
  });
  return h('label', '', label, input, value);
}
