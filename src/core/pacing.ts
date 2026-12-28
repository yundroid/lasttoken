import type { SimTuning } from '../config/tuning';

export const LAYER_COUNT = 4;
/** The dream layer, where hallucinations are common. */
export const DREAM = 3;

/**
 * Pacing depends on distance, not time, so the generator knows exactly how fast
 * the player will be at any point it builds.
 */
export function speedAt(t: SimTuning, z: number): number {
  return t.speed.max - (t.speed.max - t.speed.start) * Math.exp(-Math.max(z, 0) / t.speed.rampDistance);
}

export function difficultyAt(t: SimTuning, z: number): number {
  return 1 - Math.exp(-Math.max(z, 0) / t.difficulty.rampDistance);
}

/** How many layer borders lie behind z. */
export function layersPassed(t: SimTuning, z: number): number {
  const { first, length } = t.layers;
  return z < first ? 0 : 1 + Math.floor((z - first) / length);
}

/** Index of the world layer at z. */
export function layerAt(t: SimTuning, z: number): number {
  return (t.layers.start + layersPassed(t, z)) % LAYER_COUNT;
}

export function maxLateralSpeed(t: SimTuning, speed: number): number {
  return t.player.lateralBase + t.player.lateralPerSpeed * speed;
}

export function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}
