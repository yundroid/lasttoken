import { NO_HABITS, type HabitSnapshot } from '../adapt/habits';
import { STORAGE_KEY } from '../config/app';

export type Control = 'tilt' | 'touch';

export interface Settings {
  control: Control;
  sensitivity: number;
  invert: boolean;
  reduceMotion: boolean;
  sound: boolean;
  haptics: boolean;
}

export interface SaveData {
  version: 1;
  bestScore: number;
  bestDistance: number;
  settings: Settings;
  /** What the network remembers. Stays on the device. Added in stage 2, so it may be missing. */
  habits: HabitSnapshot;
  tutorialDone: boolean;
}

export const SENSITIVITY = { min: 0.5, max: 2, step: 0.1 };

export function defaultSave(reduceMotion = false): SaveData {
  return {
    version: 1,
    bestScore: 0,
    bestDistance: 0,
    settings: { control: 'tilt', sensitivity: 1, invert: false, reduceMotion, sound: true, haptics: true },
    tutorialDone: false,
    habits: { ...NO_HABITS },
  };
}

/** Accepts anything and returns a valid save; damaged fields fall back to defaults. */
export function parseSave(raw: string | null, reduceMotion = false): SaveData {
  const save = defaultSave(reduceMotion);
  if (!raw) return save;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return save;
  }
  if (!isRecord(data) || data.version !== 1) return save;
  save.bestScore = positive(data.bestScore);
  save.bestDistance = positive(data.bestDistance);
  const s = isRecord(data.settings) ? data.settings : {};
  if (s.control === 'touch') save.settings.control = 'touch';
  if (typeof s.sensitivity === 'number' && Number.isFinite(s.sensitivity)) {
    save.settings.sensitivity = Math.min(SENSITIVITY.max, Math.max(SENSITIVITY.min, s.sensitivity));
  }
  for (const key of ['invert', 'reduceMotion', 'sound', 'haptics'] as const) {
    const value = s[key];
    if (typeof value === 'boolean') save.settings[key] = value;
  }
  save.tutorialDone = data.tutorialDone === true;
  const h = isRecord(data.habits) ? data.habits : {};
  for (const key of ['right', 'wide', 'early', 'hard'] as const) {
    const value = h[key];
    if (typeof value === 'number' && value >= 0 && value <= 1) save.habits[key] = value;
  }
  save.habits.samples = Math.floor(positive(h.samples));
  return save;
}

export function loadSave(reduceMotion: boolean): SaveData {
  try {
    return parseSave(localStorage.getItem(STORAGE_KEY), reduceMotion);
  } catch {
    return defaultSave(reduceMotion);
  }
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Private mode or full storage: the game stays playable, only the record is lost.
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function positive(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}
