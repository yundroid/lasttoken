import { tuning } from '../config/tuning';
import { landscapeSide, rollAngle, shapeTilt, upFromMotion, upFromOrientation, type Side, type Vec3 } from './tiltMath';

export type TiltPermission = 'granted' | 'denied' | 'unsupported';

type PermissionSource = { requestPermission?: () => Promise<'granted' | 'denied'> };

export interface TiltEnvironment {
  /** Device whose angle-0 orientation is portrait (all phones). */
  naturalPortrait(): boolean;
  /** Fallback while gravity cannot tell the side (phone lying flat). */
  sideHint(): Side;
  /** accelerationIncludingGravity has the opposite sign (iOS). */
  invertedMotion: boolean;
}

/** Owns every platform difference of motion sensors and outputs steering in -1..1. */
export class TiltInput {
  private readonly up: Vec3 = { x: 1, y: 0, z: 0 };
  private side: Side = 0;
  private zero = 0;
  private filtered = 0;
  private hasOrientation = false;
  /** True once a sensor has delivered real data. */
  available = false;

  constructor(private readonly env: TiltEnvironment) {}

  /** Must be called synchronously from a tap: iOS only shows its prompt then. */
  static async requestPermission(): Promise<TiltPermission> {
    const sources = [window.DeviceOrientationEvent, window.DeviceMotionEvent] as (PermissionSource | undefined)[];
    if (!sources.some(Boolean)) return 'unsupported';
    try {
      // Start both requests before awaiting, while the user gesture is still valid.
      const asked = sources.map((s) => s?.requestPermission?.());
      const answers = await Promise.all(asked);
      return answers.includes('denied') ? 'denied' : 'granted';
    } catch {
      return 'denied';
    }
  }

  listen(target: Window): void {
    target.addEventListener('deviceorientation', (e) => this.onOrientation(e.beta, e.gamma));
    target.addEventListener('devicemotion', (e) => {
      const g = e.accelerationIncludingGravity;
      if (g) this.onMotion(g.x, g.y, g.z);
    });
  }

  onOrientation(beta: number | null, gamma: number | null): void {
    if (beta === null || gamma === null) return;
    this.hasOrientation = this.available = true;
    upFromOrientation(beta, gamma, this.up);
  }

  /** Only used when the fused orientation sensor is missing. */
  onMotion(x: number | null, y: number | null, z: number | null): void {
    if (this.hasOrientation || x === null || y === null || z === null) return;
    this.available = true;
    upFromMotion(x, y, z, this.env.invertedMotion, this.up);
  }

  /** The current grip becomes the neutral position. */
  calibrate(): void {
    this.side = 0;
    this.zero = this.measure();
    this.filtered = 0;
  }

  /** Smoothed angle relative to the neutral grip, in degrees. */
  get angle(): number {
    return this.filtered;
  }

  update(dt: number, sensitivity: number, invert: boolean): number {
    const { deadZone, fullTilt, exponent, smoothing } = tuning.tilt;
    const side = this.side;
    const roll = this.measure();
    // Turning the phone to the other landscape side mirrors the neutral angle.
    if (side !== 0 && side !== this.side) this.zero = -this.zero;
    const angle = roll - this.zero;
    this.filtered += (angle - this.filtered) * (smoothing > 0 ? 1 - Math.exp(-dt / smoothing) : 1);
    const steer = shapeTilt(this.filtered, deadZone, fullTilt / sensitivity, exponent);
    return invert ? -steer : steer;
  }

  private measure(): number {
    const portrait = this.env.naturalPortrait();
    if (this.side === 0) this.side = this.env.sideHint();
    this.side = landscapeSide(this.up, portrait, this.side, tuning.tilt.sideThreshold);
    return rollAngle(this.up, portrait, this.side, tuning.tilt.recline);
  }
}

export function browserTiltEnvironment(): TiltEnvironment {
  // window.orientation is deprecated but, unlike screen.orientation, has one sign everywhere.
  const angle = (): number => {
    const legacy = (window as { orientation?: number }).orientation;
    return legacy ?? screen.orientation?.angle ?? 0;
  };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return {
    naturalPortrait: () => {
      const portraitNow = window.innerHeight >= window.innerWidth;
      return Math.abs(angle()) % 180 === 0 ? portraitNow : !portraitNow;
    },
    sideHint: () => {
      const a = (angle() + 360) % 360;
      return a === 180 || a === 270 ? -1 : 1;
    },
    invertedMotion: isIOS,
  };
}
