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

/** Height share, width and depth of each tier. The lowest tier fills the collision box. */
const TIERS = [
  { from: 0, to: 0.72, size: 1 },
  { from: 0.72, to: 0.9, size: 0.78 },
  { from: 0.9, to: 1, size: 0.46 },
];

/**
 * Unit tower (1 x 1 footprint centred on x/z, height 1 from the ground) made of
 * stacked boxes without bottoms. Tiers only step inwards, so nothing the player can
 * reach is ever narrower than its collision box or wider than it looks.
 */
export function createTowerGeometry(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const quad = (n: number[], c: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...c[i]!);
      normal.push(...n);
    }
  };
  for (const { from: a, to: b, size } of TIERS) {
    const h = size / 2;
    quad([0, 0, 1], [[-h, a, h], [h, a, h], [h, b, h], [-h, b, h]]);
    quad([0, 0, -1], [[h, a, -h], [-h, a, -h], [-h, b, -h], [h, b, -h]]);
    quad([1, 0, 0], [[h, a, h], [h, a, -h], [h, b, -h], [h, b, h]]);
    quad([-1, 0, 0], [[-h, a, -h], [-h, a, h], [-h, b, h], [-h, b, -h]]);
    quad([0, 1, 0], [[-h, b, h], [h, b, h], [h, b, -h], [-h, b, -h]]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  return g;
}
