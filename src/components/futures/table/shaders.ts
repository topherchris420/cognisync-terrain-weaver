/** Shared by the two water surfaces. */
const WATER_COMMON = /* glsl */ `
uniform sampler2D uMask;
uniform sampler2D uGround;
uniform float uRadius;
uniform float uTime;
varying vec3 vWorld;

float whash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 27453.123); }
float wnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(whash(i), whash(i + vec2(1, 0)), f.x), mix(whash(i + vec2(0, 1)), whash(i + vec2(1, 1)), f.x), f.y);
}
/** Slow swell, −1 to 1. Ornament only: nothing is measured by it. */
float wave(vec2 p, float t) {
  vec2 q = p + 0.9 * vec2(wnoise(p * 0.7 + t * 0.09), wnoise(p * 0.7 - t * 0.07 + 9.0));
  return wnoise(q + vec2(t * 0.16, t * 0.05)) + wnoise(q * 2.3 - vec2(t * 0.11, t * 0.17)) - 1.0;
}
vec2 plateUv(vec3 w) { return vec2(w.x, -w.z) / (2.0 * uRadius) + 0.5; }
float groundM(vec2 uv) { return texture2D(uGround, (uv * 166.0 + 0.5) / 167.0).r; }
`;

export const WATER_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** The harbor: dark, with light gathering at the shore. */
export const HARBOR_FRAGMENT = /* glsl */ `
${WATER_COMMON}
void main() {
  float r = length(vWorld.xz);
  if (r > uRadius) discard;
  vec2 uv = plateUv(vWorld);
  float shore = texture2D(uMask, uv).g;
  float w = wave(vWorld.xz * 0.9, uTime);
  float fine = wave(vWorld.xz * 2.6 + 7.0, uTime * 1.3);
  float line = smoothstep(0.72, 1.0, 1.0 - abs(w * 0.6 + fine * 0.5));
  vec3 deep = vec3(0.004, 0.026, 0.036);
  vec3 lit = vec3(0.05, 0.42, 0.55);
  float glow = pow(smoothstep(0.02, 0.62, shore), 1.6);
  vec3 color = mix(deep, lit, glow * 0.5) + lit * line * (0.022 + 0.2 * glow);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Water over land, decided at every point by one rule: is the recorded ground
 * lower than the water? uLow and uHigh are the two ends of the range. Below
 * the low end it is solid; between the ends it is hatched, because whether it
 * floods there is exactly what is not known. uNow moves between them.
 */
export const FLOOD_FRAGMENT = /* glsl */ `
${WATER_COMMON}
uniform float uLow;
uniform float uHigh;
uniform float uNow;
uniform float uGate;
uniform float uShow;

float wetAt(float level, float ground, float inside) {
  float held = step(0.5, inside) * step(level, uGate);
  return (level - ground) * (1.0 - held) - held;
}
void main() {
  float r = length(vWorld.xz);
  if (r > uRadius - 0.05) discard;
  vec2 uv = plateUv(vWorld);
  vec3 mask = texture2D(uMask, uv).rgb;
  if (mask.r < 0.5) discard;
  float ground = groundM(uv);
  float low = wetAt(uLow, ground, mask.b);
  float high = wetAt(uHigh, ground, mask.b);
  float now = wetAt(uNow, ground, mask.b);
  if (high <= 0.0) discard;

  float hatch = smoothstep(0.35, 0.65, abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0) - 0.5) * 2.0);
  float sure = smoothstep(0.0, 0.06, low);
  float edge = 1.0 - smoothstep(0.0, 1.6, abs(now) / max(fwidth(now), 0.0005));
  float outer = 1.0 - smoothstep(0.0, 1.2, high / max(fwidth(high), 0.0005));
  float w = wave(vWorld.xz * 3.0, uTime);
  float deep = smoothstep(0.0, 2.6, max(low, 0.0));

  vec3 cyan = vec3(0.022, 0.27, 0.37);
  vec3 color = mix(cyan, vec3(0.008, 0.13, 0.20), deep) * (1.0 + 0.12 * w);
  float alpha = mix(0.10 + 0.34 * hatch, 0.80, sure);
  color += vec3(0.16, 0.72, 0.92) * (edge * 0.8 + outer * 0.35);
  alpha = max(alpha, max(edge * 0.95, outer * 0.6)) * uShow;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const HALL_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** A rock hall with one tall opening onto dunes at dusk. Painted, not modeled. */
export const HALL_FRAGMENT = /* glsl */ `
varying vec3 vDir;
uniform float uLight;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.07; a *= 0.5; } return s; }

/** How far inside an opening centred at c, leaning like a cleft in rock. */
float opening(float az, float h, float c, float halfWidth, float top, float lean) {
  float rough = (fbm(vec2(h * 5.0 + c * 9.0, c)) - 0.5) * 0.16;
  float width = halfWidth * (1.0 - smoothstep(top * 0.25, top, h) * 0.92);
  return width - abs(az - c - lean * h + rough);
}
void main() {
  vec3 d = normalize(vDir);
  float az = atan(d.x, -d.z);
  // The table stands high in the hall, so the horizon sits a little below eye level.
  float h = d.y + 0.13;
  vec2 rockUv = vec2(az * 3.2 + h * 0.8, h * 7.0);
  float strata = fbm(rockUv * vec2(1.0, 2.4)) * 0.7 + fbm(rockUv * 4.0) * 0.3;
  vec3 rock = mix(vec3(0.006, 0.0035, 0.002), vec3(0.050, 0.029, 0.016), strata);
  rock *= 1.0 - smoothstep(0.15, 0.95, h) * 0.75;

  float a = max(opening(az, h, 0.60, 0.25, 0.80, 0.22), opening(az, h, -0.30, 0.09, 0.40, -0.10));
  a = max(a, opening(az, h, 2.75, 0.24, 0.6, 0.1));
  float open = smoothstep(0.0, 0.018, a) * smoothstep(-0.10, -0.07, h);
  float rim = smoothstep(-0.5, 0.0, a) * (1.0 - open);

  float ridge = 0.055 + 0.05 * sin(az * 5.0 + 0.6) + 0.018 * sin(az * 13.0);
  float ridge2 = -0.005 + 0.035 * sin(az * 7.0 + 2.1);
  vec3 sky = mix(vec3(0.66, 0.25, 0.075), vec3(0.16, 0.078, 0.05), smoothstep(0.02, 0.46, h));
  vec3 dune = mix(vec3(0.16, 0.055, 0.018), vec3(0.34, 0.12, 0.036), smoothstep(-0.02, 0.1, h));
  vec3 view = mix(dune, sky, smoothstep(0.0, 0.006, h - ridge));
  view = mix(vec3(0.065, 0.023, 0.009), view, smoothstep(0.0, 0.008, h - ridge2));

  vec3 color = mix(rock + vec3(0.13, 0.05, 0.017) * pow(rim, 4.5) * (0.45 + strata), view, open);
  color = mix(color, vec3(0.007, 0.0045, 0.003), 1.0 - smoothstep(-0.34, 0.02, h));
  gl_FragColor = vec4(color * uLight, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const SHAFT_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const SHAFT_FRAGMENT = /* glsl */ `
varying vec2 vAt;
uniform float uTime;
float h1(float n) { return fract(sin(n * 91.7) * 4375.5); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  float across = smoothstep(0.0, 0.35, vAt.x) * smoothstep(1.0, 0.65, vAt.x);
  float streaks = 0.35 + 0.65 * n1(vAt.x * 9.0 + uTime * 0.02) * n1(vAt.x * 23.0 - uTime * 0.03);
  float along = smoothstep(0.0, 0.28, vAt.y);
  gl_FragColor = vec4(vec3(1.0, 0.60, 0.30) * across * streaks * along * 0.042, 1.0);
}
`;

/** Added to the standard material so each building can answer to the future. */
export const BUILDING_VERTEX_HEAD = /* glsl */ `
attribute float aBuilding;
attribute vec2 aWall;
uniform sampler2D uState;
uniform sampler2D uFixed;
varying vec4 vState;
varying vec4 vFixed;
varying vec2 vWall;
varying float vId;
`;
export const BUILDING_VERTEX_MAIN = /* glsl */ `
ivec2 cell = ivec2(int(mod(aBuilding, 64.0)), int(floor(aBuilding / 64.0)));
vState = texelFetch(uState, cell, 0);
vFixed = texelFetch(uFixed, cell, 0);
vWall = aWall;
vId = aBuilding;
`;
export const BUILDING_FRAGMENT_HEAD = /* glsl */ `
uniform float uLow;
uniform float uHigh;
uniform float uNow;
uniform float uGate;
uniform float uShow;
varying vec4 vState;
varying vec4 vFixed;
varying vec2 vWall;
varying float vId;
float cellHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;
/** vFixed: inside, office, ground (whole feet, offset 10). vState: planted, white, lamp. */
export const BUILDING_FRAGMENT_COLOR = /* glsl */ `
float inside = step(0.5, vFixed.r);
float roof = step(vWall.y, -0.5);
diffuseColor.rgb *= mix(0.42, 1.0, inside);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.22, 0.78), roof * vState.r);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.80, 0.97), roof * vState.g);
`;
export const BUILDING_FRAGMENT_EMISSIVE = /* glsl */ `
vec2 grid = vec2(vWall.x / 9.0, vWall.y / 11.0);
vec2 cellId = floor(grid);
vec2 inCell = fract(grid);
float blur = max(fwidth(grid.x), fwidth(grid.y));
float lit = step(0.6, cellHash(cellId + vId)) * step(0.22, inCell.x) * step(inCell.x, 0.78) * step(0.3, inCell.y) * step(inCell.y, 0.72);
lit = mix(lit, 0.11, smoothstep(0.3, 0.9, blur)) * (1.0 - roof) * step(4.0, vWall.y);
totalEmissiveRadiance += vec3(1.0, 0.52, 0.15) * lit * vState.b * 1.05;
totalEmissiveRadiance += vec3(0.20, 0.10, 0.42) * roof * vState.r * 0.9;

// The rule the numbers use: recorded ground at this building against the water.
float groundHeight = vFixed.b * 255.0 * 0.3048 - 3.048;
float sureWet = step(groundHeight + 0.001, uLow) * (1.0 - inside * step(uLow, uGate));
float maybeWet = step(groundHeight + 0.001, uNow) * (1.0 - inside * step(uNow, uGate));
float foot = (1.0 - roof) * (1.0 - smoothstep(0.0, 16.0, vWall.y));
totalEmissiveRadiance += vec3(0.06, 0.55, 0.75) * foot * max(sureWet, maybeWet * 0.7) * uShow * mix(0.45, 1.3, inside);
`;
