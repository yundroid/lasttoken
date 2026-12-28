/** Shortest distance from point (px, pz) to segment (ax, az)-(bx, bz). */
export function pointSegmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

function pointBoxDistance(px: number, pz: number, x0: number, x1: number, z0: number, z1: number): number {
  return Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1));
}

/** Shortest distance between a movement segment and a box (0 when they touch). */
export function segmentBoxDistance(
  ax: number, az: number, bx: number, bz: number,
  x0: number, x1: number, z0: number, z1: number,
): number {
  // Slab test: does the segment enter the box at all?
  let enter = 0;
  let leave = 1;
  const dx = bx - ax;
  const dz = bz - az;
  if (dx === 0) {
    if (ax < x0 || ax > x1) leave = -1;
  } else {
    const t0 = (x0 - ax) / dx;
    const t1 = (x1 - ax) / dx;
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
  }
  if (dz === 0) {
    if (az < z0 || az > z1) leave = -1;
  } else {
    const t0 = (z0 - az) / dz;
    const t1 = (z1 - az) / dz;
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
  }
  if (enter <= leave) return 0;

  return Math.min(
    pointBoxDistance(ax, az, x0, x1, z0, z1),
    pointBoxDistance(bx, bz, x0, x1, z0, z1),
    pointSegmentDistance(x0, z0, ax, az, bx, bz),
    pointSegmentDistance(x0, z1, ax, az, bx, bz),
    pointSegmentDistance(x1, z0, ax, az, bx, bz),
    pointSegmentDistance(x1, z1, ax, az, bx, bz),
  );
}
