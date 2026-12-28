import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three';
import type { Simulation } from '../core/simulation';

const POINTS = 96;

/** The safe path as a glow on the ground: used by the focus mode and the debug view. */
export class PathRibbon {
  readonly mesh: Mesh;
  private readonly material = new MeshBasicMaterial({ color: 0xfff3c4, transparent: true, side: DoubleSide, depthWrite: false });
  private readonly position = new BufferAttribute(new Float32Array(POINTS * 2 * 3), 3);

  constructor() {
    const g = new BufferGeometry();
    const index: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    g.setAttribute('position', this.position.setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** 0 hides the glow. */
  setGlow(amount: number): void {
    this.mesh.visible = amount > 0.01;
    this.material.opacity = amount;
  }

  update(sim: Simulation, x: number, z: number): void {
    if (!this.mesh.visible) return;
    const band = sim.paths.bandAt(x);
    const step = sim.t.blocks.viewDistance / POINTS;
    for (let i = 0; i < POINTS; i++) {
      const at = z + i * step;
      const c = sim.paths.center(band, at) - x;
      const half = sim.paths.halfWidth(band, at);
      this.position.setXYZ(i * 2, c - half, 0.04, z - at);
      this.position.setXYZ(i * 2 + 1, c + half, 0.04, z - at);
    }
    this.position.needsUpdate = true;
  }
}
