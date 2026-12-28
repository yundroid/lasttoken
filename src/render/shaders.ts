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
// How much of each layer's sky is visible.
uniform vec4 uMix;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 color = mix(uFog, uMid, smoothstep(0.05, 0.3, d.y));
  color = mix(color, uTop, smoothstep(0.25, 0.85, d.y));
  // City: low sun ahead, built from flat rings to keep the low-poly look.
  float a = distance(d, normalize(vec3(-0.34, 0.2, -1.0)));
  float city = 1.0 - (1.0 - 0.22 * (1.0 - step(0.3, a))) * (1.0 - 0.3 * (1.0 - step(0.2, a))) * (1.0 - 0.95 * (1.0 - step(0.12, a)));
  // Forest: broad slanted shafts of light.
  float slant = d.x / max(0.2, -d.z + 0.6) + d.y * 0.7;
  float forest = (0.3 * step(0.55, fract(slant * 2.3)) + 0.25 * step(0.7, fract(slant * 3.7 + 0.3))) * smoothstep(0.75, 0.05, d.y);
  // Archive: endless rows of arches.
  float bay = atan(d.x, -d.z) * 7.0;
  float arch = length(vec2(fract(bay) - 0.5, max(0.0, d.y * 5.0 - 0.75)));
  float archive = 0.55 * (1.0 - step(0.36, arch));
  // Dream: a huge ring and a second, smaller world inside it.
  float ring = distance(d, normalize(vec3(0.3, 0.36, -1.0)));
  float dream = 0.7 * (step(0.33, ring) - step(0.4, ring)) + 0.85 * (1.0 - step(0.12, ring));
  color = mix(color, uSun, clamp(dot(uMix, vec4(city, forest, archive, dream)), 0.0, 1.0));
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
// x: tint, y: hallucination, z: sideways drift while far away.
attribute vec3 aInfo;
uniform float uSettle;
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
  float aTint = aInfo.x;
  float aFake = aInfo.y;
  vTint = aTint;
  vFake = aFake;
  float ahead = -(modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
  world.x += aInfo.z * smoothstep(uSettle, uSettle + SETTLE_LENGTH, ahead);
#if STYLE == 2
  // Drawers glide in and out, always in front of the shelf.
  if (position.z > 0.55) world.z += 0.15 + 0.45 * (0.5 + 0.5 * sin(uTime * 0.9 + aTint * 40.0 + position.y * 9.0));
#endif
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
  } else if (vNormalW.y < -0.5) {
    color = uLine;
  } else {
#if STYLE == 0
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
#else
    // Shared by the other layers: they only move on hallucinations.
    float along = abs(vNormalW.z) > 0.5 ? vLocal.x : vLocal.z;
    float flow = vFake * uTime * 1.3;
#if STYLE == 1
    // Bark: long vertical grooves with a few glowing knots.
    float groove = along / 0.42 + 0.35 * sin(vLocal.y * 0.8 + tint * 20.0) + vFake * 0.5 * sin(uTime * 5.0 + vLocal.y * 2.0);
    float w = fwidth(groove);
    float detail = 1.0 - smoothstep(0.15, 0.5, w);
    color *= 0.86 + 0.28 * hash(vec2(floor(groove), tint * 31.0));
    color = mix(color, uLine, (1.0 - smoothstep(0.08, 0.08 + w * 1.5, abs(fract(groove) - 0.5))) * 0.7 * detail);
    float level = vLocal.y / 0.9 - flow;
    vec2 knot = vec2(fract(groove + 0.5) - 0.5, (fract(level) - 0.5) * 2.0);
    float lit = step(0.86, hash(vec2(floor(groove + 0.5), floor(level) + tint * 77.0)));
    color = mix(color, uLight, lit * (1.0 - step(0.3, length(knot))) * detail * 0.9);
#elif STYLE == 2
    // Shelves full of volumes.
    float y = vLocal.y / 0.95 - flow;
    float shelf = floor(y);
    float w = fwidth(y);
    float detail = 1.0 - smoothstep(0.15, 0.5, w);
    float book = (along + vFake * 0.5 * sin(uTime * 5.0 + shelf * 2.1)) / 0.2;
    float volume = hash(vec2(floor(book) + tint * 57.0, shelf));
    float spine = step(fract(y), 0.45 + 0.4 * volume) * step(0.16, fract(y));
    float wb = fwidth(book);
    vec3 cover = mix(uSide * 1.25, uLight * 0.8, step(0.72, volume));
    color = mix(color, mix(uLine, cover, 0.35 + 0.65 * volume), spine * 0.75 * detail * (1.0 - smoothstep(0.3, 0.9, wb)));
    color = mix(color, uLine, (1.0 - smoothstep(0.06, 0.06 + w * 1.5, abs(fract(y + 0.5) - 0.5))) * 0.85);
#else
    // Facets of different things that never became one: large slanted fields.
    float field = floor((along + vLocal.y * 0.6) / 1.3 + vFake * 0.4 * sin(uTime * 5.0 + vLocal.y));
    float other = floor((along * 0.5 - vLocal.y) / 1.7 + tint * 5.0 + flow);
    float shade = hash(vec2(field, other + tint * 13.0));
    color = mix(color, uSide * 1.2, step(0.62, shade) * 0.8);
    color = mix(color, uTopColor, step(0.88, shade) * 0.85);
#endif
#endif
    // Bright foot line: shows exactly where the block meets the ground.
    color = mix(color, uLight, (1.0 - smoothstep(0.1, 0.1 + fwidth(vLocal.y), vLocal.y)) * 0.85);
  }
  // Bright broken bands running upwards. No real block of any layer has bright lines across it. Visible as moving shapes, not only as a colour.
  float band = vLocal.y * 0.45 - uTime * 1.3;
  float broken = step(0.35, fract((vLocal.x + vLocal.z) * 0.28 + floor(band) * 0.37));
  color = mix(color, uLight, vFake * broken * 0.8 * (1.0 - smoothstep(0.1, 0.16, fract(band))));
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
uniform float uTime;
uniform int uShape;
varying vec2 vUv;
// Distance-like value of the bought shapes; 0.18 is the edge of the plain dot.
float shape(vec2 p) {
  if (uShape == 1) return max(length(p) - 0.06, 0.17 - length(p) + 0.09);
  if (uShape == 2) {
    p = abs(p);
    return 0.18 + (sqrt(p.x) + sqrt(p.y) - 0.56) * 0.36;
  }
  if (uShape == 3) return (abs(p.x) * 1.25 + abs(p.y) * 0.85) * 0.9;
  if (uShape == 4) return length(p) * (1.0 + 0.16 * sin(atan(p.y, p.x) * 5.0 + uTime * 6.0));
  if (uShape == 5) {
    vec2 o = 0.13 * vec2(cos(uTime * 3.0), sin(uTime * 3.0));
    return min(length(p - o), length(p + o)) + 0.07;
  }
  return length(p);
}
void main() {
  float r = length(vUv);
  float s = shape(vUv);
  float core = 1.0 - smoothstep(0.16, 0.2, s);
  // Thin dark rim keeps the dot readable on the bright sky.
  float rim = (1.0 - smoothstep(0.26, 0.32, s)) * 0.8;
  float halo = pow(max(0.0, 1.0 - r), 2.5) * (0.45 + 0.55 * uPulse);
  vec3 color = mix(uHalo, uColor, max(core, halo * 0.6));
  gl_FragColor = vec4(color, max(max(core, rim), halo));
  ${OUTPUT}
}
`;

export const NOISE_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uTravel;
uniform float uAmount;
varying float vFade;
void main() {
  // Scraps come towards the player and always stay above and beside the way.
  float depth = 90.0;
  float d = mod(aSeed.z * depth - uTravel * (0.55 + 0.5 * aSeed.w) - uTime * 6.0, depth);
  float side = (aSeed.x - 0.5) * 70.0 + 3.0 * sin(uTime * 1.3 + aSeed.w * 40.0);
  float up = 2.9 + aSeed.y * 11.0 + sin(uTime * 2.0 + aSeed.x * 30.0) * 0.5;
  float turn = uTime * (2.0 + 5.0 * aSeed.w) + aSeed.x * 6.0;
  vec3 p = position * (0.34 + 0.5 * aSeed.y);
  p = vec3(p.x * cos(turn) - p.y * sin(turn), p.x * sin(turn) + p.y * cos(turn), 0.0);
  vFade = uAmount * smoothstep(2.0, 10.0, d) * (1.0 - smoothstep(55.0, depth, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(side, up, -d), 1.0);
}
`;

export const NOISE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vFade;
void main() {
  gl_FragColor = vec4(uColor, vFade * 0.85);
  ${OUTPUT}
}
`;
