import {
  BackSide, Color, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh,
  Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderer,
} from 'three';
import type { LayerPalette } from '../config/layers';
import { tuning } from '../config/tuning';
import type { Simulation } from '../core/simulation';
import { MAX_BLOCKS, SLOTS } from '../world/blockField';
import { createGateGeometry, createTowerGeometry } from './blockGeometry';
import type { Lane } from '../world/forks';
import { ForkGates } from './forkGates';
import { PathRibbon } from './pathRibbon';
import { QualityController } from './quality';
import * as shaders from './shaders';

const RAD = Math.PI / 180;
/** Instance matrices are stored relative to an origin that moves in jumps this long. */
const REBASE = 512;
/** Common multiple of all ground pattern periods (6 x 100 lanes hash, 12, 24). */
const GROUND_PERIOD = 600;
const MAX_GATES = 128;
const GATE_HEIGHT = 5;
const GATE_DEPTH = 3;
const TOKEN_DISTANCE = 1;
const TOKEN_SIZE = 0.13;

export interface FrameView {
  alpha: number;
  dt: number;
  /** Steering shown by the camera, -1..1. */
  steer: number;
  /** 0 while running, then 0..1 through the crash effect. */
  crash: number;
  reduceMotion: boolean;
}

export class GameRenderer {
  readonly quality = new QualityController();
  readonly ribbon = new PathRibbon();
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 2, 0.05, 400);
  private readonly world = new Group();
  private readonly blocks: InstancedMesh;
  private readonly gates: InstancedMesh;
  private readonly fake = new InstancedBufferAttribute(new Float32Array(MAX_BLOCKS), 1);
  private readonly time = { value: 0 };
  private readonly forks: ForkGates;
  private readonly tint = new InstancedBufferAttribute(new Float32Array(MAX_BLOCKS), 1);
  private readonly ground: ShaderMaterial;
  private readonly token: ShaderMaterial;
  private readonly tokenMesh: Mesh;
  private originX = NaN;
  private originZ = NaN;
  private revision = -1;
  private uploadedFor: Simulation | null = null;
  private lean = 0;
  private pulse = 0;

  constructor(private readonly canvas: HTMLCanvasElement, palette: LayerPalette, laneLabel: (lane: Lane) => [string, string]) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const c = (hex: number) => ({ value: new Color(hex) });
    const fog = { uFog: c(palette.horizon), uView: { value: tuning.sim.blocks.viewDistance } };

    const sky = new Mesh(
      new IcosahedronGeometry(10, 3),
      new ShaderMaterial({
        vertexShader: shaders.SKY_VERTEX,
        fragmentShader: shaders.SKY_FRAGMENT,
        uniforms: { uFog: fog.uFog, uTop: c(palette.skyTop), uMid: c(palette.skyMid), uSun: c(palette.sun) },
        side: BackSide,
        depthWrite: false,
      }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = 1; // after opaque blocks, so hidden sky pixels cost nothing

    this.ground = new ShaderMaterial({
      vertexShader: shaders.GROUND_VERTEX,
      fragmentShader: shaders.GROUND_FRAGMENT,
      uniforms: { ...fog, uGround: c(palette.ground), uLine: c(palette.groundLine), uOffset: { value: { x: 0, y: 0 } } },
    });
    const ground = new Mesh(new PlaneGeometry(420, 420).rotateX(-Math.PI / 2), this.ground);
    ground.frustumCulled = false;

    const towers = createTowerGeometry();
    towers.setAttribute('aTint', this.tint.setUsage(DynamicDrawUsage));
    towers.setAttribute('aFake', this.fake.setUsage(DynamicDrawUsage));
    this.blocks = new InstancedMesh(
      towers,
      new ShaderMaterial({
        vertexShader: shaders.BLOCK_VERTEX,
        fragmentShader: shaders.BLOCK_FRAGMENT,
        uniforms: {
          ...fog,
          uFront: c(palette.blockFront),
          uSide: c(palette.blockSide),
          uTopColor: c(palette.blockTop),
          uLine: c(palette.blockLine),
          uLight: c(palette.blockLight),
          uTime: this.time,
        },
      }),
      MAX_BLOCKS,
    );
    this.blocks.instanceMatrix.setUsage(DynamicDrawUsage);
    this.blocks.frustumCulled = false;
    this.gates = new InstancedMesh(
      createGateGeometry(),
      new ShaderMaterial({
        vertexShader: shaders.GATE_VERTEX,
        fragmentShader: shaders.GATE_FRAGMENT,
        uniforms: { uColor: c(palette.reward), uView: fog.uView },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
      MAX_GATES,
    );
    this.gates.instanceMatrix.setUsage(DynamicDrawUsage);
    this.gates.frustumCulled = false;
    this.gates.renderOrder = 2;
    this.world.add(this.blocks, this.gates);

    this.forks = new ForkGates(palette, laneLabel, fog.uView, new Color(palette.blockSide), new Color(palette.reward));
    // Signs use the embedded font, so wait for it before drawing them.
    const { safe, risks } = tuning.sim.fork;
    void document.fonts.load("800 128px 'Sora Variable'", '%x0123456789güvenli').finally(() => this.forks.prepare([safe, ...risks]));

    this.token = new ShaderMaterial({
      vertexShader: shaders.TOKEN_VERTEX,
      fragmentShader: shaders.TOKEN_FRAGMENT,
      uniforms: { uColor: c(palette.token), uHalo: c(palette.blockFront), uPulse: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.tokenMesh = new Mesh(new PlaneGeometry(1, 1), this.token);
    this.tokenMesh.position.z = -TOKEN_DISTANCE;
    this.tokenMesh.renderOrder = 10;
    this.camera.add(this.tokenMesh);
    this.camera.rotation.order = 'YXZ';

    this.scene.add(sky, ground, this.world, this.ribbon.mesh, this.forks.group, this.camera);
    this.resize();
  }

  resize(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, tuning.quality.maxPixelRatio) * this.quality.scale;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (w === 0 || h === 0) return;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Short glow of the token, used for near misses. */
  flash(): void {
    this.pulse = 1;
  }

  render(sim: Simulation, view: FrameView): void {
    const cam = tuning.camera;
    const x = sim.prevX + (sim.x - sim.prevX) * view.alpha;
    const z = sim.prevZ + (sim.z - sim.prevZ) * view.alpha;
    const amount = view.reduceMotion ? cam.reducedScale : 1;

    this.syncBlocks(sim, x, z);
    this.world.position.set(this.originX - x, 0, z - this.originZ);
    const offset = this.ground.uniforms.uOffset!.value as { x: number; y: number };
    offset.x = x % GROUND_PERIOD;
    offset.y = z % GROUND_PERIOD;
    this.ribbon.update(sim, x, z);
    this.forks.update(sim, x, z);
    this.time.value = (this.time.value + view.dt) % 1000;

    this.lean += (view.steer - this.lean) * (1 - Math.exp(-view.dt / cam.smoothing));
    const { crash } = view;
    const shake = crash > 0 && crash < 1 ? tuning.crash.shake * (1 - crash) * amount : 0;
    const back = crash > 0 ? tuning.crash.pullBack * (1 - (1 - crash) ** 3) : 0;
    this.camera.position.set(
      Math.sin(crash * 71) * shake,
      cam.eyeHeight + Math.sin(crash * 93) * shake * 0.5,
      back,
    );
    this.camera.rotation.set(0, -this.lean * cam.yaw * RAD * amount, -this.lean * cam.roll * RAD * amount);

    const { start, max } = sim.t.speed;
    const pace = (sim.speed - start) / Math.max(1, max - start);
    const limit = 2 * Math.atan(Math.tan((cam.maxHorizontalFov * RAD) / 2) / this.camera.aspect) / RAD;
    const fov = Math.min(limit, cam.fov + cam.fovSpeedGain * pace * amount);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    // Constant size on screen whatever the field of view does.
    this.tokenMesh.scale.setScalar(TOKEN_SIZE * TOKEN_DISTANCE * 2 * Math.tan((this.camera.fov * RAD) / 2));
    this.tokenMesh.visible = crash === 0;
    this.pulse = Math.max(0, this.pulse - view.dt * 3);
    this.token.uniforms.uPulse!.value = this.pulse;

    this.renderer.render(this.scene, this.camera);
  }

  /** Uploads instances only when rows were added or the origin moved. */
  private syncBlocks(sim: Simulation, x: number, z: number): void {
    const ox = Math.round(x / REBASE) * REBASE;
    const oz = Math.floor(z / REBASE) * REBASE;
    const b = sim.blocks;
    if (this.uploadedFor === sim && b.revision === this.revision && ox === this.originX && oz === this.originZ) return;
    this.uploadedFor = sim;
    this.revision = b.revision;
    this.originX = ox;
    this.originZ = oz;
    const m = this.blocks.instanceMatrix.array as Float32Array;
    const tint = this.tint.array as Float32Array;
    const fake = this.fake.array as Float32Array;
    const gate = this.gates.instanceMatrix.array as Float32Array;
    let n = 0;
    let gates = 0;
    for (let i = 0; i < MAX_BLOCKS; i++) {
      if (!b.active[i]) continue;
      const o = n * 16;
      // Scale + translation only; world forward (+z) is the camera's -z.
      m[o] = b.x1[i]! - b.x0[i]!;
      m[o + 5] = b.height[i]!;
      m[o + 10] = b.z1[i]! - b.z0[i]!;
      m[o + 12] = (b.x0[i]! + b.x1[i]!) / 2 - ox;
      m[o + 14] = oz - (b.z0[i]! + b.z1[i]!) / 2;
      m[o + 15] = 1;
      tint[n] = b.tint[i]!;
      fake[n] = b.fake[i]!;
      n++;
      if (b.gate[i] && gates < MAX_GATES) {
        const right = i % SLOTS === SLOTS - 1 ? i - SLOTS + 1 : i + 1;
        const g = gates++ * 16;
        gate[g] = b.x0[right]! - b.x1[i]!;
        gate[g + 5] = GATE_HEIGHT;
        gate[g + 10] = GATE_DEPTH;
        gate[g + 12] = (b.x1[i]! + b.x0[right]!) / 2 - ox;
        gate[g + 14] = oz - (b.z0[i]! + b.z1[i]!) / 2;
        gate[g + 15] = 1;
      }
    }
    this.gates.count = gates;
    this.gates.instanceMatrix.needsUpdate = true;
    this.blocks.count = n;
    this.blocks.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
    this.fake.needsUpdate = true;
  }
}
