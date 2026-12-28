import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { TiltInput, type TiltEnvironment } from '../../src/input/tiltInput';
import { rollAngle, shapeTilt, upFromMotion, upFromOrientation, type Side, type Vec3 } from '../../src/input/tiltMath';

const RAD = Math.PI / 180;
type Landscape = 'left' | 'right';

/**
 * Up vector for a phone held in landscape, turned like a wheel by `wheel` degrees
 * (positive = clockwise = right) and leaned back by `lean` degrees.
 * 'left' = the phone's top edge points to the player's left.
 */
function pose(side: Landscape, wheel: number, lean = 0): Vec3 {
  const right = -Math.sin(wheel * RAD) * Math.cos(lean * RAD);
  const top = Math.cos(wheel * RAD) * Math.cos(lean * RAD);
  const z = Math.sin(lean * RAD);
  return side === 'left' ? { x: top, y: -right, z } : { x: -top, y: right, z };
}

/** What a real browser would report as beta / gamma for that pose. */
function toAngles(up: Vec3): { beta: number; gamma: number } {
  let beta = Math.asin(Math.max(-1, Math.min(1, up.y)));
  let gamma = Math.atan2(-up.x, up.z);
  if (Math.abs(gamma) > Math.PI / 2) {
    // gamma is limited to [-90, 90); beta flips over instead. This is the famous jump.
    gamma -= Math.sign(gamma) * Math.PI;
    beta = Math.PI - beta;
  }
  return { beta: beta / RAD, gamma: gamma / RAD };
}

const env = (hint: Side = 1): TiltEnvironment => ({
  naturalPortrait: () => true,
  sideHint: () => hint,
  invertedMotion: false,
});

function settle(input: TiltInput, steps = 200): number {
  let v = 0;
  for (let i = 0; i < steps; i++) v = input.update(1 / 60, 1, false);
  return v;
}

const feed = (input: TiltInput, up: Vec3) => {
  const { beta, gamma } = toAngles(up);
  input.onOrientation(beta, gamma);
};

describe('gravity vector', () => {
  it('round-trips through beta and gamma for every pose', () => {
    for (const side of ['left', 'right'] as const) {
      for (let wheel = -60; wheel <= 60; wheel += 5) {
        for (let lean = -20; lean <= 80; lean += 5) {
          const up = pose(side, wheel, lean);
          const { beta, gamma } = toAngles(up);
          const back = upFromOrientation(beta, gamma, { x: 0, y: 0, z: 0 });
          expect(back.x).toBeCloseTo(up.x, 6);
          expect(back.y).toBeCloseTo(up.y, 6);
          expect(back.z).toBeCloseTo(up.z, 6);
        }
      }
    }
  });

  it('iOS and Android motion signs give the same vector', () => {
    const android = upFromMotion(9.81, 0, 0, false, { x: 0, y: 0, z: 0 });
    const ios = upFromMotion(-9.81, 0, 0, true, { x: 0, y: 0, z: 0 });
    expect(ios.x).toBeCloseTo(android.x);
  });
});

describe('roll angle', () => {
  it('equals the wheel angle when upright, on both landscape sides', () => {
    for (const wheel of [-40, -10, 0, 10, 40]) {
      expect(rollAngle(pose('left', wheel), true, 1, 0.5)).toBeCloseTo(wheel, 5);
      expect(rollAngle(pose('right', wheel), true, -1, 0.5)).toBeCloseTo(wheel, 5);
    }
  });

  it('does not jump where beta and gamma do', () => {
    let prev: number | null = null;
    let sawGammaJump = false;
    let prevGamma = 0;
    for (let lean = -10; lean <= 80; lean += 0.5) {
      const { beta, gamma } = toAngles(pose('left', 12, lean));
      if (prev !== null && Math.abs(gamma - prevGamma) > 90) sawGammaJump = true;
      prevGamma = gamma;
      const roll = rollAngle(upFromOrientation(beta, gamma, { x: 0, y: 0, z: 0 }), true, 1, 0.5);
      if (prev !== null) expect(Math.abs(roll - prev)).toBeLessThan(0.5);
      prev = roll;
    }
    expect(sawGammaJump).toBe(true);
  });
});

describe('response curve', () => {
  const { deadZone, fullTilt, exponent } = tuning.tilt;
  it('has a dead zone, reaches full lock and is symmetric', () => {
    expect(shapeTilt(deadZone, deadZone, fullTilt, exponent)).toBe(0);
    expect(shapeTilt(fullTilt, deadZone, fullTilt, exponent)).toBe(1);
    expect(shapeTilt(80, deadZone, fullTilt, exponent)).toBe(1);
    expect(shapeTilt(-12, deadZone, fullTilt, exponent)).toBeCloseTo(-shapeTilt(12, deadZone, fullTilt, exponent));
  });
});

describe('TiltInput', () => {
  it.each(['left', 'right'] as const)('landscape-%s: right is right, left is left', (side) => {
    const input = new TiltInput(env());
    feed(input, pose(side, 0, 35));
    input.calibrate();
    expect(settle(input)).toBe(0);
    feed(input, pose(side, 20, 35));
    expect(settle(input)).toBeGreaterThan(0.4);
    feed(input, pose(side, -20, 35));
    expect(settle(input)).toBeLessThan(-0.4);
  });

  it('ignores a wrong side hint as soon as gravity is clear', () => {
    const input = new TiltInput(env(-1));
    feed(input, pose('left', 0, 30));
    input.calibrate();
    feed(input, pose('left', 20, 30));
    expect(settle(input)).toBeGreaterThan(0.4);
  });

  it('uses the grip at calibration as neutral', () => {
    const input = new TiltInput(env());
    feed(input, pose('left', 9, 40));
    input.calibrate();
    expect(settle(input)).toBe(0);
    feed(input, pose('left', 0, 40));
    expect(settle(input)).toBeLessThan(0);
  });

  it('keeps its direction when the phone is almost flat', () => {
    const input = new TiltInput(env());
    feed(input, pose('left', 0, 85));
    input.calibrate();
    // Lying flat, steering means lowering the right edge.
    input.onOrientation(15, 0);
    expect(settle(input)).toBeGreaterThan(0.3);
  });

  it('inverts and scales with sensitivity', () => {
    const input = new TiltInput(env());
    feed(input, pose('left', 0));
    input.calibrate();
    feed(input, pose('left', 10));
    const normal = settle(input);
    expect(input.update(0, 1, true)).toBeCloseTo(-normal);
    expect(input.update(0, 2, false)).toBeGreaterThan(normal);
  });

  it('smooths a sudden change over roughly 60 ms', () => {
    const input = new TiltInput(env());
    feed(input, pose('left', 0));
    input.calibrate();
    feed(input, pose('left', 20));
    input.update(0.06, 1, false);
    expect(input.angle).toBeGreaterThan(11);
    expect(input.angle).toBeLessThan(14);
  });

  it('stays unavailable when a desktop browser sends empty events', () => {
    const input = new TiltInput(env());
    input.onOrientation(null, null);
    input.onMotion(null, null, null);
    expect(input.available).toBe(false);
  });
});
