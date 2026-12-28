/**
 * Pure tilt maths. Everything works on the "up" vector: the direction opposite to
 * gravity, expressed in the device frame (x = right edge, y = top edge, z = out of the
 * screen, all for the device's natural orientation).
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const RAD = Math.PI / 180;

/**
 * Up vector from deviceorientation angles (degrees, W3C Z-X'-Y'' order). beta and gamma
 * jump wildly when a phone is held upright in landscape, but this vector stays
 * continuous, and iOS and Android agree on its signs.
 */
export function upFromOrientation(beta: number, gamma: number, out: Vec3): Vec3 {
  const b = beta * RAD;
  const g = gamma * RAD;
  out.x = -Math.cos(b) * Math.sin(g);
  out.y = Math.sin(b);
  out.z = Math.cos(b) * Math.cos(g);
  return out;
}

/** Up vector from accelerationIncludingGravity. iOS reports the opposite sign. */
export function upFromMotion(x: number, y: number, z: number, inverted: boolean, out: Vec3): Vec3 {
  const len = Math.hypot(x, y, z) || 1;
  const k = (inverted ? -1 : 1) / len;
  out.x = x * k;
  out.y = y * k;
  out.z = z * k;
  return out;
}

/** Which edge of the device is up: 1 = right (or top) edge, -1 = left (or bottom), 0 = undecided. */
export type Side = -1 | 0 | 1;

/**
 * Decides the landscape side from gravity itself. Browsers disagree on the sign of
 * screen.orientation.angle, so it is only a hint while the phone lies almost flat.
 */
export function landscapeSide(up: Vec3, naturalPortrait: boolean, current: Side, threshold: number): Side {
  const share = naturalPortrait ? up.x : up.y;
  if (share > threshold) return 1;
  if (share < -threshold) return -1;
  return current;
}

/** Steering-wheel angle in degrees; positive = right side down = steer right. */
export function rollAngle(up: Vec3, naturalPortrait: boolean, side: Side, recline: number): number {
  // Components of "up" along the screen's own right and top edges.
  const s = side === 0 ? 1 : side;
  const right = naturalPortrait ? -up.y * s : up.x * s;
  const top = naturalPortrait ? up.x : up.y;
  return Math.atan2(-right, Math.sqrt(top * top + recline * up.z * up.z)) / RAD;
}

/** Dead zone, full deflection and response curve: degrees to -1..1. */
export function shapeTilt(degrees: number, deadZone: number, fullTilt: number, exponent: number): number {
  const amount = Math.abs(degrees);
  if (amount <= deadZone) return 0;
  const k = Math.min(1, (amount - deadZone) / Math.max(0.001, fullTilt - deadZone));
  return Math.sign(degrees) * Math.pow(k, exponent);
}
