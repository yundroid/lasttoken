import { BufferAttribute, BufferGeometry } from 'three';

/** Unit light gate: a curtain across the gap (height 1) and a bright mat on the ground. */
export function createGateGeometry(): BufferGeometry {
  const corners = [
    [-0.5, 0.02, 0], [0.5, 0.02, 0], [0.5, 1, 0], [-0.5, 1, 0],
    [-0.5, 0.005, 0.5], [0.5, 0.005, 0.5], [0.5, 0.005, -0.5], [-0.5, 0.005, -0.5],
  ];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

/** Centre x/z, width, depth, bottom, top. `below` adds a bottom face for floating parts. */
export interface Part {
  x?: number;
  z?: number;
  w: number;
  d: number;
  y0: number;
  y1: number;
  below?: boolean;
}

/**
 * Shapes of the four layers inside a unit box (1 x 1 footprint, height 1 from the ground).
 * Rules: the lowest part fills the footprint, because that is the collision box, and nothing
 * reaches beyond it sideways, so a gap that looks open is open.
 */
export const SHAPES: readonly (readonly Part[])[] = [
  // Data City: stacked record towers.
  [
    { w: 1, d: 1, y0: 0, y1: 0.72 },
    { w: 0.78, d: 0.78, y0: 0.72, y1: 0.9 },
    { w: 0.46, d: 0.46, y0: 0.9, y1: 1 },
  ],
  // Link Forest: a root block that splits into trunks carrying nodes.
  [
    { w: 1, d: 1, y0: 0, y1: 0.34 },
    { x: -0.3, z: 0.1, w: 0.16, d: 0.3, y0: 0.34, y1: 0.62 },
    { x: 0.05, z: -0.15, w: 0.2, d: 0.3, y0: 0.34, y1: 0.84 },
    { x: 0.35, z: 0.15, w: 0.13, d: 0.3, y0: 0.34, y1: 0.52 },
    { x: -0.27, z: 0.05, w: 0.44, d: 0.7, y0: 0.6, y1: 0.76, below: true },
    { x: 0.05, z: -0.05, w: 0.6, d: 0.8, y0: 0.82, y1: 1, below: true },
    { x: 0.32, z: 0.1, w: 0.34, d: 0.6, y0: 0.5, y1: 0.63, below: true },
  ],
  // Memory Archive: shelves with a cornice; the drawers in front slide (see BLOCK_VERTEX).
  [
    { w: 1, d: 1, y0: 0, y1: 0.9 },
    { w: 0.88, d: 0.88, y0: 0.9, y1: 0.95 },
    { w: 1, d: 1, y0: 0.95, y1: 1, below: true },
    { x: -0.24, z: 0.55, w: 0.36, d: 0.1, y0: 0.2, y1: 0.3, below: true },
    { x: 0.22, z: 0.55, w: 0.4, d: 0.1, y0: 0.42, y1: 0.52, below: true },
    { x: -0.12, z: 0.55, w: 0.42, d: 0.1, y0: 0.66, y1: 0.76, below: true },
  ],
  // Dream: unfinished things that float apart and grow into each other.
  [
    { w: 1, d: 1, y0: 0, y1: 0.4 },
    { x: -0.2, z: 0, w: 0.6, d: 0.9, y0: 0.47, y1: 0.7, below: true },
    { x: 0.24, z: 0.1, w: 0.4, d: 0.6, y0: 0.4, y1: 0.58 },
    { x: 0.12, z: -0.1, w: 0.7, d: 0.6, y0: 0.63, y1: 0.8, below: true },
    { x: -0.3, z: 0.1, w: 0.26, d: 0.5, y0: 0.86, y1: 1, below: true },
  ],
];

export function createBlockGeometry(parts: readonly Part[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const quad = (n: number[], c: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...c[i]!);
      normal.push(...n);
    }
  };
  for (const { x = 0, z = 0, w, d, y0, y1, below } of parts) {
    const l = x - w / 2;
    const r = x + w / 2;
    const b = z - d / 2;
    const f = z + d / 2;
    quad([0, 0, 1], [[l, y0, f], [r, y0, f], [r, y1, f], [l, y1, f]]);
    quad([0, 0, -1], [[r, y0, b], [l, y0, b], [l, y1, b], [r, y1, b]]);
    quad([1, 0, 0], [[r, y0, f], [r, y0, b], [r, y1, b], [r, y1, f]]);
    quad([-1, 0, 0], [[l, y0, b], [l, y0, f], [l, y1, f], [l, y1, b]]);
    quad([0, 1, 0], [[l, y1, f], [r, y1, f], [r, y1, b], [l, y1, b]]);
    if (below) quad([0, -1, 0], [[l, y0, b], [r, y0, b], [r, y0, f], [l, y0, f]]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  return g;
}
