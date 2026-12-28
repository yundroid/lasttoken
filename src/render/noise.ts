import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, BufferAttribute } from 'three';
import { NOISE_FRAGMENT, NOISE_VERTEX } from './shaders';

const COUNT = 320;

/** Harmless scraps that fly through the air during the noise event. Moved by the vertex shader only. */
export class NoiseCloud {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(color: Color, time: { value: number }) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.4, 0, 0.5, -0.4, 0, 0, 0.5, 0]), 3));
    const seeds = new Float32Array(COUNT * 4).map(() => Math.random());
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    g.instanceCount = COUNT;
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: NOISE_VERTEX,
      fragmentShader: NOISE_FRAGMENT,
      uniforms: { uColor: { value: color }, uTime: time, uAmount: { value: 0 }, uTravel: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: 2,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  update(amount: number, z: number): void {
    this.mesh.visible = amount > 0.01;
    this.mesh.material.uniforms.uAmount!.value = amount;
    this.mesh.material.uniforms.uTravel!.value = z % 9000;
  }
}
