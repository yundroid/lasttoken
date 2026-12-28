import {
  BackSide, Color, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh,
  Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector4, WebGLRenderer,
} from 'three';
import { LAYERS, SIGNS } from '../config/layers';
import type { Look } from '../config/shop';
import { tuning } from '../config/tuning';
import { layerAt, layersPassed } from '../core/pacing';
import type { Simulation } from '../core/simulation';
import { MAX_BLOCKS, SLOTS } from '../world/blockField';
import { createBlockGeometry, createGateGeometry, SHAPES } from './blockGeometry';
import type { Lane } from '../world/forks';
import { ForkGates } from './forkGates';
import { NoiseCloud } from './noise';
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
/** Colours that change gradually from one layer to the next. */
const BLENDED = ['skyTop', 'skyMid', 'horizon', 'sun', 'ground', 'groundLine', 'reward'] as const;
const PALETTES = LAYERS.map((layer) => BLENDED.map((key) => new Color(layer[key])));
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
  look: Look;
}

export class GameRenderer {
  readonly quality = new QualityController();
  readonly ribbon = new PathRibbon();
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 2, 0.05, 400);
  private readonly world = new Group();
  /** One pool per layer; at most two of them are in view. */
  private readonly blocks: InstancedMesh[] = [];
  private readonly info: InstancedBufferAttribute[] = [];
  private readonly colors = BLENDED.map(() => new Color());
  private readonly mix = { value: new Vector4() };
  private readonly viewRange = { value: tuning.sim.blocks.viewDistance };
  private readonly settle = { value: 60 };
  private readonly noise: NoiseCloud;
  private shownLook: Look | null = null;
  private readonly gates: InstancedMesh;
  private readonly time = { value: 0 };
  private readonly forks: ForkGates;
  private readonly ground: ShaderMaterial;
  private readonly token: ShaderMaterial;
  private readonly tokenMesh: Mesh;
  private originX = NaN;
  private originZ = NaN;
  private revision = -1;
  private uploadedFor: Simulation | null = null;
  private lean = 0;
  private pulse = 0;

  constructor(private readonly canvas: HTMLCanvasElement, laneLabel: (lane: Lane) => [string, string]) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const c = (hex: number) => ({ value: new Color(hex) });
    const blended = (key: (typeof BLENDED)[number]) => ({ value: this.colors[BLENDED.indexOf(key)]! });
    const fog = { uFog: blended('horizon'), uView: this.viewRange };

    const sky = new Mesh(
      new IcosahedronGeometry(10, 3),
      new ShaderMaterial({
        vertexShader: shaders.SKY_VERTEX,
        fragmentShader: shaders.SKY_FRAGMENT,
        uniforms: { uFog: fog.uFog, uTop: blended('skyTop'), uMid: blended('skyMid'), uSun: blended('sun'), uMix: this.mix },
        side: BackSide,
        depthWrite: false,
      }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = 1; // after opaque blocks, so hidden sky pixels cost nothing

    this.ground = new ShaderMaterial({
      vertexShader: shaders.GROUND_VERTEX,
      fragmentShader: shaders.GROUND_FRAGMENT,
      uniforms: { ...fog, uGround: blended('ground'), uLine: blended('groundLine'), uOffset: { value: { x: 0, y: 0 } } },
    });
    const ground = new Mesh(new PlaneGeometry(420, 420).rotateX(-Math.PI / 2), this.ground);
    ground.frustumCulled = false;

    LAYERS.forEach((palette, style) => {
      const geometry = createBlockGeometry(SHAPES[style]!);
      const info = new InstancedBufferAttribute(new Float32Array(MAX_BLOCKS * 3), 3).setUsage(DynamicDrawUsage);
      geometry.setAttribute('aInfo', info);
      const mesh = new InstancedMesh(
        geometry,
        new ShaderMaterial({
          defines: { STYLE: style, SETTLE_LENGTH: tuning.worldLook.settleLength.toFixed(1) },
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
            uSettle: this.settle,
          },
        }),
        MAX_BLOCKS,
      );
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.blocks.push(mesh);
      this.info.push(info);
      this.world.add(mesh);
    });
    this.gates = new InstancedMesh(
      createGateGeometry(),
      new ShaderMaterial({
        vertexShader: shaders.GATE_VERTEX,
        fragmentShader: shaders.GATE_FRAGMENT,
        uniforms: { uColor: blended('reward'), uView: fog.uView },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
      MAX_GATES,
    );
    this.gates.instanceMatrix.setUsage(DynamicDrawUsage);
    this.gates.frustumCulled = false;
    this.gates.renderOrder = 2;
    this.world.add(this.gates);

    this.forks = new ForkGates(laneLabel, fog.uView, new Color(SIGNS.risky), blended('reward').value);
    this.relabel();
    this.noise = new NoiseCloud(blended('sun').value, this.time);

    this.token = new ShaderMaterial({
      vertexShader: shaders.TOKEN_VERTEX,
      fragmentShader: shaders.TOKEN_FRAGMENT,
      uniforms: { uColor: c(0), uHalo: c(0), uPulse: { value: 0 }, uTime: this.time, uShape: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.tokenMesh = new Mesh(new PlaneGeometry(1, 1), this.token);
    this.tokenMesh.position.z = -TOKEN_DISTANCE;
    this.tokenMesh.renderOrder = 10;
    this.camera.add(this.tokenMesh);
    this.camera.rotation.order = 'YXZ';

    this.scene.add(sky, ground, this.world, this.ribbon.mesh, this.forks.group, this.noise.mesh, this.camera);
    this.resize();
    // Without this the first block of a new layer would stutter while its shader is built.
    void this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
  }

  /** Draws the signs again: once the embedded font is ready, or after a change of language. */
  relabel(): void {
    const { safe, risks } = tuning.sim.fork;
    void document.fonts.load("800 128px 'Sora Variable'", '%x0123456789güvenlisafe')
      .finally(() => this.forks.prepare([safe, ...risks]));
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
    this.dress(sim, z, view);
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
    // Blinks while blocks can be passed after a forgiven crash.
    this.tokenMesh.visible = crash === 0 && (sim.ghost <= 0 || Math.floor(sim.ghost * 10) % 2 === 0);
    this.pulse = Math.max(0, this.pulse - view.dt * 3);
    this.token.uniforms.uPulse!.value = this.pulse;

    this.renderer.render(this.scene, this.camera);
  }

  /** Colours of the current layer and the looks of events. */
  private dress(sim: Simulation, z: number, view: FrameView): void {
    const { blend, lostView, lostSeconds, settleSeconds } = tuning.worldLook;
    const { t, events } = sim;
    const here = layerAt(t, z);
    const next = (here + 1) % LAYERS.length;
    const border = t.layers.first + layersPassed(t, z) * t.layers.length;
    const k = Math.min(1, Math.max(0, 1 - (border - z) / blend));
    this.colors.forEach((color, i) => color.lerpColors(PALETTES[here]![i]!, PALETTES[next]![i]!, k));
    this.mix.value.set(0, 0, 0, 0).setComponent(here, 1 - k).setComponent(next, k);

    const full = t.blocks.viewDistance;
    const short = Math.min(full, Math.max(full * lostView, sim.speed * lostSeconds));
    this.viewRange.value = full + (short - full) * events.strengthAt('contextLoss', z);
    this.settle.value = sim.speed * settleSeconds;
    this.noise.update(events.strengthAt('noise', z), z);

    if (view.look !== this.shownLook) {
      this.shownLook = view.look;
      (this.token.uniforms.uColor!.value as Color).set(view.look.color);
      (this.token.uniforms.uHalo!.value as Color).set(view.look.halo);
      this.token.uniforms.uShape!.value = view.look.shape;
    }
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
    const gate = this.gates.instanceMatrix.array as Float32Array;
    let gates = 0;
    for (const mesh of this.blocks) mesh.count = 0;
    for (let i = 0; i < MAX_BLOCKS; i++) {
      if (!b.active[i]) continue;
      const style = layerAt(sim.t, (b.z0[i]! + b.z1[i]!) / 2);
      const mesh = this.blocks[style]!;
      const m = mesh.instanceMatrix.array as Float32Array;
      const info = this.info[style]!.array as Float32Array;
      const n = mesh.count++;
      const o = n * 16;
      // Scale + translation only; world forward (+z) is the camera's -z.
      m[o] = b.x1[i]! - b.x0[i]!;
      m[o + 5] = b.height[i]!;
      m[o + 10] = b.z1[i]! - b.z0[i]!;
      m[o + 12] = (b.x0[i]! + b.x1[i]!) / 2 - ox;
      m[o + 14] = oz - (b.z0[i]! + b.z1[i]!) / 2;
      m[o + 15] = 1;
      info[n * 3] = b.tint[i]!;
      info[n * 3 + 1] = b.fake[i]!;
      info[n * 3 + 2] = b.drift[i]!;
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
    this.blocks.forEach((mesh, style) => {
      if (mesh.count === 0) return;
      for (const [attribute, size] of [[mesh.instanceMatrix, 16], [this.info[style]!, 3]] as const) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, mesh.count * size);
        attribute.needsUpdate = true;
      }
    });
  }
}
