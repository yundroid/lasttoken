/** Shared by every material: distance fog measured from the eye, so turning never reveals edges. */
const FOG = /* glsl */ `
uniform vec3 uFog;
uniform float uView;
vec3 applyFog(vec3 color, float dist) {
  float k = smoothstep(0.12, 0.97, dist / uView);
  return mix(color, uFog, k);
}
`;

const OUTPUT = /* glsl */ `
#include <colorspace_fragment>
`;

export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

export const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uFog;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uSun;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 color = mix(uFog, uMid, smoothstep(0.05, 0.3, d.y));
  color = mix(color, uTop, smoothstep(0.25, 0.85, d.y));
  // Low sun ahead, built from flat rings to keep the low-poly look.
  float a = distance(d, normalize(vec3(-0.34, 0.2, -1.0)));
  color = mix(color, uSun, 0.22 * (1.0 - step(0.3, a)));
  color = mix(color, uSun, 0.3 * (1.0 - step(0.2, a)));
  color = mix(color, uSun, 0.95 * (1.0 - step(0.12, a)));
  color = mix(uFog, color, smoothstep(0.02, 0.08, d.y));
  gl_FragColor = vec4(color, 1.0);
  ${OUTPUT}
}
`;

export const GROUND_VERTEX = /* glsl */ `
uniform vec2 uOffset;
varying vec2 vGrid;
varying vec3 vEye;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vGrid = vec2(world.x, -world.z) + uOffset;
  vec4 eye = viewMatrix * world;
  vEye = eye.xyz;
  gl_Position = projectionMatrix * eye;
}
`;

export const GROUND_FRAGMENT = /* glsl */ `
${FOG}
uniform vec3 uGround;
uniform vec3 uLine;
varying vec2 vGrid;
varying vec3 vEye;
float band(float v, float period, float width) {
  float d = abs(fract(v / period + 0.5) - 0.5) * period;
  float w = fwidth(v);
  return (1.0 - smoothstep(width, width + w * 1.5, d)) * clamp(width * 6.0 / max(w, 1e-4), 0.0, 1.0);
}
void main() {
  float dist = length(vEye);
  // Data tracks along the way plus dashes across it, which carry the sense of speed.
  float tracks = band(vGrid.x, 6.0, 0.05);
  float lane = floor(vGrid.x / 6.0 + 0.5);
  float dash = step(0.62, fract(vGrid.y / 12.0 + fract(lane * 0.37)));
  float pulse = band(vGrid.x, 6.0, 0.16) * dash;
  float cross = band(vGrid.y, 24.0, 0.09);
  float k = clamp(tracks * 0.45 + pulse * 0.9 + cross * 0.5, 0.0, 1.0);
  gl_FragColor = vec4(applyFog(mix(uGround, uLine, k), dist), 1.0);
  ${OUTPUT}
}
`;

export const BLOCK_VERTEX = /* glsl */ `
attribute float aTint;
attribute float aFake;
uniform float uTime;
flat varying float vFake;
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vEye;
flat varying float vTint;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 scale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLocal = position * scale;
  vNormalW = normal;
  vTint = aTint;
  vFake = aFake;
  // Hallucinations sway; the sway grows with height so the outline itself looks unstable.
  world.x += aFake * (0.12 + 0.06 * vLocal.y) * sin(uTime * 9.0 + vLocal.y * 0.7 + aTint * 40.0);
  vec4 eye = viewMatrix * world;
  vEye = eye.xyz;
  gl_Position = projectionMatrix * eye;
}
`;

export const BLOCK_FRAGMENT = /* glsl */ `
${FOG}
uniform vec3 uFront;
uniform vec3 uSide;
uniform vec3 uTopColor;
uniform vec3 uLine;
uniform vec3 uLight;
uniform float uTime;
flat varying float vFake;
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vEye;
flat varying float vTint;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float dist = length(vEye);
  float tint = vTint;
  vec3 color = abs(vNormalW.z) > 0.5 ? uFront : uSide;
  color *= 0.88 + 0.3 * tint;
  if (vNormalW.y > 0.5) {
    color = uTopColor;
  } else {
    // Stacked records: a dark seam between slabs and a few glowing labels.
    float slab = 0.8;
    // The texture of a hallucination keeps drifting up and its slabs slide sideways.
    float y = vLocal.y / slab - vFake * uTime * 1.6;
    float level = floor(y);
    float w = fwidth(y);
    float seam = 1.0 - smoothstep(0.05, 0.05 + w * 1.5, abs(fract(y + 0.5) - 0.5));
    float detail = 1.0 - smoothstep(0.15, 0.5, w);
    color *= 0.92 + 0.16 * hash(vec2(level, tint * 91.0));
    color = mix(color, mix(uLine, uLight, vFake), seam * 0.8 * max(detail, vFake * 0.7));
    float along = abs(vNormalW.z) > 0.5 ? vLocal.x : vLocal.z;
    along += vFake * 0.5 * sin(uTime * 5.0 + level * 2.1);
    float cell = floor(along / 0.4);
    vec2 f = vec2(fract(along / 0.4), fract(y));
    float label = step(0.2, f.x) * step(f.x, 0.8) * step(0.36, f.y) * step(f.y, 0.62);
    float on = step(0.72, hash(vec2(cell + tint * 57.0, level)));
    color = mix(color, uLight, label * on * detail * 0.9);
    // Bright foot line: shows exactly where the block meets the ground.
    color = mix(color, uLight, (1.0 - smoothstep(0.1, 0.1 + w, vLocal.y)) * 0.85);
  }
  // Broken bands running upwards: visible as moving shapes, not only as a colour.
  float flow = vLocal.y * 0.45 - uTime * 1.3;
  float broken = step(0.35, fract((vLocal.x + vLocal.z) * 0.28 + floor(flow) * 0.37));
  color = mix(color, uLight, vFake * broken * 0.6 * (1.0 - smoothstep(0.1, 0.16, fract(flow))));
  gl_FragColor = vec4(applyFog(color, dist), 1.0);
  ${OUTPUT}
}
`;

export const GATE_VERTEX = /* glsl */ `
varying float vHeight;
varying vec3 vEye;
void main() {
  vHeight = position.y;
  vec4 eye = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  vEye = eye.xyz;
  gl_Position = projectionMatrix * eye;
}
`;

/** Thin see-through curtain, brightest at the ground: clearly light, never a solid block. */
export const GATE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uView;
varying float vHeight;
varying vec3 vEye;
void main() {
  float near = 1.0 - smoothstep(0.45, 0.9, length(vEye) / uView);
  float alpha = vHeight < 0.01 ? 1.0 : 0.92 * (1.0 - vHeight * vHeight);
  gl_FragColor = vec4(uColor, alpha * near);
  ${OUTPUT}
}
`;

/** Tinted floor and borders of the lanes behind a prediction gate. */
export const LANE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uView;
varying vec3 vEye;
void main() {
  gl_FragColor = vec4(uColor, uAlpha * (1.0 - smoothstep(0.3, 0.9, length(vEye) / uView)));
  ${OUTPUT}
}
`;

export const TOKEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const TOKEN_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHalo;
uniform float uPulse;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float core = 1.0 - smoothstep(0.16, 0.2, r);
  // Thin dark rim keeps the dot readable on the bright sky.
  float rim = (1.0 - smoothstep(0.26, 0.32, r)) * 0.8;
  float halo = pow(max(0.0, 1.0 - r), 2.5) * (0.45 + 0.55 * uPulse);
  vec3 color = mix(uHalo, uColor, max(core, halo * 0.6));
  gl_FragColor = vec4(color, max(max(core, rim), halo));
  ${OUTPUT}
}
`;
