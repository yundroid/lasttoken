import {
  CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace,
  type Color,
} from 'three';
import { SIGNS } from '../config/layers';
import type { Simulation } from '../core/simulation';
import type { Lane } from '../world/forks';
import { GATE_VERTEX, LANE_FRAGMENT } from './shaders';

const SIDE_BANDS = 2;
const COUNT = SIDE_BANDS * 2 + 1;
const PANEL = { width: 27, height: 9, y: 15 };
const LINE_WIDTH = 0.9;

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

/** Signs above the lanes of a prediction gate, plus the lane borders on the ground. */
export class ForkGates {
  readonly group = new Group();
  private readonly panels: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private readonly lanes: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  private readonly borders: Mesh[] = [];
  private readonly textures = new Map<Lane, CanvasTexture>();

  constructor(private readonly label: (lane: Lane) => [string, string], view: { value: number }, tint: Color, line: Color) {
    const laneShape = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const lane = (color: Color, alpha: number) => new ShaderMaterial({
      vertexShader: GATE_VERTEX.replace('instanceMatrix *', ''),
      fragmentShader: LANE_FRAGMENT,
      uniforms: { uColor: { value: color }, uAlpha: { value: alpha }, uView: view },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    const tinted = lane(tint, 0.3);
    const border = lane(line, 0.9);
    for (let i = 0; i < COUNT; i++) {
      const panel = new Mesh(
        new PlaneGeometry(PANEL.width, PANEL.height),
        new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false }),
      );
      const floor = new Mesh(laneShape, tinted);
      const edge = new Mesh(laneShape, border);
      for (const mesh of [panel, floor, edge]) {
        mesh.frustumCulled = false;
        mesh.renderOrder = 3;
        this.group.add(mesh);
      }
      this.panels.push(panel);
      this.lanes.push(floor);
      this.borders.push(edge);
    }
  }

  /** Draws every sign once, before the first run needs it, and again for another language. */
  prepare(lanes: Lane[]): void {
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    for (const lane of lanes) this.textures.set(lane, this.draw(lane));
  }

  update(sim: Simulation, x: number, z: number): void {
    const { forks, paths } = sim;
    const ahead = z + sim.t.blocks.viewDistance;
    const probe = forks.startNear(z) >= 0 ? z : ahead;
    const start = forks.startNear(probe);
    this.group.visible = start >= 0 && Number.isFinite(start);
    if (!this.group.visible) return;
    const end = forks.endNear(probe);
    const width = sim.t.path.bandWidth;
    const middle = paths.bandAt(x);
    const from = Math.max(start, z - 4);
    const to = Math.min(end, z + sim.t.blocks.viewDistance);
    for (let i = 0; i < COUNT; i++) {
      const band = middle + i - SIDE_BANDS;
      const lane = forks.laneBehindGate(band, probe)!;
      const cx = band * width - x;
      const panel = this.panels[i]!;
      panel.visible = start > z && start < ahead;
      panel.position.set(cx, PANEL.y, z - start);
      const texture = this.textureFor(lane);
      if (panel.material.map !== texture) {
        panel.material.map = texture;
        panel.material.needsUpdate = true;
      }
      const long = Math.max(0.01, to - from);
      const floor = this.lanes[i]!;
      floor.visible = lane.factor > 1 && to > from;
      floor.position.set(cx, 0.03, z - (from + to) / 2);
      floor.scale.set(width, 1, long);
      const border = this.borders[i]!;
      border.visible = to > from;
      border.position.set(cx - width / 2, 0.04, z - (from + to) / 2);
      border.scale.set(LINE_WIDTH, 1, long);
    }
  }

  /** Runs copy their tuning, so lanes are matched by value. */
  private textureFor(lane: Lane): CanvasTexture {
    for (const [known, texture] of this.textures) {
      if (known.safety === lane.safety && known.factor === lane.factor) return texture;
    }
    const texture = this.draw(lane);
    this.textures.set(lane, texture);
    return texture;
  }

  private draw(lane: Lane): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 256;
    const c = canvas.getContext('2d')!;
    const risky = lane.factor > 1;
    c.fillStyle = css(risky ? SIGNS.risky : SIGNS.safe);
    c.beginPath();
    c.roundRect(4, 4, 760, 248, 36);
    c.fill();
    c.strokeStyle = css(SIGNS.text);
    c.lineWidth = 8;
    // Risk is also told by shape: a dashed frame, not only by colour.
    if (risky) c.setLineDash([44, 26]);
    c.stroke();
    const [safety, factor] = this.label(lane);
    c.fillStyle = css(SIGNS.text);
    c.textBaseline = 'middle';
    c.font = "700 74px 'Sora Variable', sans-serif";
    c.textAlign = 'left';
    c.fillText(safety, 44, 134, 480);
    c.font = "800 128px 'Sora Variable', sans-serif";
    c.textAlign = 'right';
    c.fillText(factor, 726, 134);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
}
