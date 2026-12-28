import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three';
import type { Simulation } from '../core/simulation';

const POINTS = 96;

/** Debug view of the safe path, drawn slightly above the ground. */
export class PathRibbon {
  readonly mesh: Mesh;
  private readonly position = new BufferAttribute(new Float32Array(POINTS * 2 * 3), 3);

  constructor() {
    const g = new BufferGeometry();
    const index: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    g.setAttribute('position', this.position.setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(g, new MeshBasicMaterial({ color: 0xf6ff8a, transparent: true, opacity: 0.45, side: DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(sim: Simulation, x: number, z: number): void {
    if (!this.mesh.visible) return;
    const band = sim.paths.bandAt(x);
    const step = sim.t.blocks.viewDistance / POINTS;
    for (let i = 0; i < POINTS; i++) {
      const at = z + i * step;
      const c = sim.paths.center(band, at) - x;
      const half = sim.paths.halfWidth(at);
      this.position.setXYZ(i * 2, c - half, 0.04, z - at);
      this.position.setXYZ(i * 2 + 1, c + half, 0.04, z - at);
    }
    this.position.needsUpdate = true;
  }
}
