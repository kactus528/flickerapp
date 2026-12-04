// ================= Cymatic Laboratory: Luminous Currents (CymSmoke) =================
// Sunlight through a dark room, made visible by smoke. A persistent three-dimensional incompressible fluid
// (Navier–Stokes, the "stable fluids" scheme) runs on the GPU; light shafts and sheets are ray-marched through it with
// Beer–Lambert attenuation, single scattering, a Henyey–Greenstein phase function and a low-resolution self-shadow
// volume. The music never draws anything: it only changes the air (currents, heat, shear, turbulence), and the smoke
// does what smoke does.
//
// WebGL2 has no compute shaders in immersive WebXR, so each 3D field lives in a 2D "atlas": the N slices of an N³ grid
// laid out as tiles. One full-screen pass updates every voxel at once; reads interpolate within a slice in hardware and
// between two slices by hand. Fields (half float): velocity + temperature, smoke density, pressure, divergence, curl,
// and light transmittance (one channel per light, at half resolution).
const CymSmoke = (() => {
  const { program, tex, M } = CymGL;
  const VS = CymGL.FULL_VS;
  // ---- shared GLSL: atlas addressing and trilinear sampling ----
  // A layout is vec4(N, tiles across, atlas width, atlas height). Positions are in voxel units (cell centers at i + 0.5).
  const ATLAS = `
  ivec3 voxOf(vec2 frag, vec4 L) { int N = int(L.x); ivec2 f = ivec2(frag); ivec2 t = f / N; ivec2 v = f - t * N; return ivec3(v, t.y * int(L.y) + t.x); }
  vec2 tileUV(float z, vec2 xy, vec4 L) { float tx = mod(z, L.y), ty = floor(z / L.y); return (vec2(tx, ty) * L.x + xy) / L.zw; }
  vec4 S3(sampler2D s, vec3 p, vec4 L) {
    p = clamp(p, vec3(0.5), vec3(L.x - 0.5));
    float z = p.z - 0.5, z0 = floor(z), f = z - z0, z1 = min(z0 + 1.0, L.x - 1.0);
    return mix(texture(s, tileUV(z0, p.xy, L)), texture(s, tileUV(z1, p.xy, L)), f);
  }
  vec4 F3(sampler2D s, ivec3 v, vec4 L) { int N = int(L.x); v = clamp(v, ivec3(0), ivec3(N - 1)); int TX = int(L.y); return texelFetch(s, ivec2(v.z % TX, v.z / TX) * N + v.xy, 0); }
  bool outside(ivec3 v, vec4 L) { int N = int(L.x); return any(lessThan(v, ivec3(0))) || any(greaterThanEqual(v, ivec3(N))); }
  `;
  const HEAD = `#version 300 es
  precision highp float; precision highp int;
  in vec2 vUv; out vec4 o;
  uniform vec4 uL; uniform float uDt;
  ${ATLAS}`;
  // ---- 1. advection: carry each field back along the flow (semi-Lagrangian), or MacCormack with a limiter ----
  const ADVECT_FS = HEAD + `
  uniform sampler2D uVel, uSrc; uniform int uMac; uniform float uKeep, uKeepT, uAmbT;
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    vec3 p = vec3(v) + 0.5, vel = F3(uVel, v, uL).xyz;
    vec3 b = p - uDt * vel;
    vec4 q = S3(uSrc, b, uL);
    if (uMac == 1) {   // MacCormack: go back, come forward again, correct by half the round-trip error (clamped to the neighbors)
      vec3 velB = S3(uVel, b, uL).xyz; vec4 fwd = S3(uSrc, b + uDt * velB, uL), here = F3(uSrc, v, uL);
      vec4 c = q + 0.5 * (here - fwd);
      vec3 bc = floor(b - 0.5) + 0.5; vec4 lo = vec4(1e9), hi = vec4(-1e9);
      for (int i = 0; i < 8; i++) { vec4 n = S3(uSrc, bc + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), uL); lo = min(lo, n); hi = max(hi, n); }
      q = clamp(c, lo, hi);
    }
    // velocity fields keep uKeep of their momentum per second; temperature relaxes toward the ambient air
    o = vec4(q.xyz * uKeep, mix(uAmbT, q.w, uKeepT));
  }`;
  // ---- 2. curl of the velocity (for vorticity confinement) ----
  const CURL_FS = HEAD + `
  uniform sampler2D uVel;
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    vec3 xp = F3(uVel, v + ivec3(1, 0, 0), uL).xyz, xm = F3(uVel, v - ivec3(1, 0, 0), uL).xyz, yp = F3(uVel, v + ivec3(0, 1, 0), uL).xyz, ym = F3(uVel, v - ivec3(0, 1, 0), uL).xyz, zp = F3(uVel, v + ivec3(0, 0, 1), uL).xyz, zm = F3(uVel, v - ivec3(0, 0, 1), uL).xyz;
    vec3 w = 0.5 * vec3((yp.z - ym.z) - (zp.y - zm.y), (zp.x - zm.x) - (xp.z - xm.z), (xp.y - xm.y) - (yp.x - ym.x));
    o = vec4(w, length(w));
  }`;
  // ---- 3. forces: buoyancy, gravity on the smoke, vorticity confinement, wind, currents, turbulence, heat, emitters ----
  const FORCE_FS = HEAD + `
  uniform sampler2D uVel, uDen, uCurl;
  uniform vec3 uGrav; uniform float uBuoy, uWeight, uAmbT, uVort, uVisc, uTime, uTurb, uTurbF, uTurbS, uAccel;
  uniform vec3 uWind; uniform float uWindK;
  uniform vec4 uCurPos[6], uCurDir[6]; uniform int uCurN;         // currents: position + radius, direction (or axis) + strength; dir.w < 0: a rotating current
  uniform vec4 uShear, uShearN;                                    // a thin shear layer: center + radius, normal + strength
  uniform vec4 uEmPos[4], uEmDir[4], uEmSz[4]; uniform int uEmN;   // emitters: position + type, direction + speed, size xyz + heat
  uniform vec4 uHeat;                                              // a broad warm region: center + radius (unit), w = strength
  float g3(vec3 d, float r) { return exp(-dot(d, d) / (r * r)); }
  // emitter shapes (unit coordinates): 0 point, 1 line (along size.x), 2 plane (normal = dir), 3 sphere shell, 4 ring, 5 ambient
  float emMask(int t, vec3 q, vec3 c, vec3 d, vec3 s) {
    vec3 x = q - c;
    if (t == 0) return g3(x, s.x);
    if (t == 1) { vec3 a = vec3(1, 0, 0); float k = clamp(dot(x, a), -s.y, s.y); return g3(x - a * k, s.x); }
    if (t == 2) { float h = dot(x, d); vec3 w = x - d * h; return exp(-h * h / (s.x * s.x)) * smoothstep(s.y, s.y * 0.8, max(abs(w.x), max(abs(w.y), abs(w.z)))); }
    if (t == 3) { float r = length(x); return exp(-pow((r - s.y) / s.x, 2.0)); }
    if (t == 4) { vec3 n = d; float h = dot(x, n); vec3 w = x - n * h; float r = length(w); return exp(-(h * h + (r - s.y) * (r - s.y)) / (s.x * s.x)); }
    return 1.0;
  }
  // divergence-free turbulence: a sum of rotated ABC flows (analytic, cheap, no added divergence)
  vec3 abc(vec3 p) { return vec3(sin(p.z) + cos(p.y), sin(p.x) + cos(p.z), sin(p.y) + cos(p.x)); }
  vec3 turb(vec3 p, float t) {
    vec3 a = abc(p * 1.0 + vec3(t * 0.31, t * 0.17, -t * 0.23));
    vec3 b = abc(mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * p * 2.13 + vec3(-t * 0.41, t * 0.29, t * 0.11));
    vec3 c = abc(mat3(0.0, 0.8, 0.6, -0.6, 0.48, -0.64, -0.8, -0.36, 0.48) * p * 4.37 + vec3(t * 0.53, -t * 0.37, t * 0.47));
    vec3 d = abc(mat3(0.6, 0.0, 0.8, 0.48, 0.8, -0.36, -0.64, 0.6, 0.48) * p * 8.9 + vec3(-t * 0.71, t * 0.61, -t * 0.43));
    return a * 0.45 + b * 0.3 + (c * 0.17 + d * 0.08) * uTurbF;
  }
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    float N = uL.x; vec4 here = F3(uVel, v, uL); vec3 vel = here.xyz; float T = here.w;
    vec3 q = (vec3(v) + 0.5) / N;   // unit coordinates 0..1
    float d = F3(uDen, v, uL).x;
    vec3 f = vec3(0);
    // warm air rises against gravity; smoke itself is a little heavy
    vec3 up = -normalize(uGrav + vec3(1e-6)); float gs = length(uGrav);
    f += up * (uBuoy * (T - uAmbT)) * N * 0.06 - up * uWeight * d * gs * N * 0.02;
    // vorticity confinement: give back the small eddies the grid smooths away
    vec3 gw = vec3(F3(uCurl, v + ivec3(1, 0, 0), uL).w - F3(uCurl, v - ivec3(1, 0, 0), uL).w, F3(uCurl, v + ivec3(0, 1, 0), uL).w - F3(uCurl, v - ivec3(0, 1, 0), uL).w, F3(uCurl, v + ivec3(0, 0, 1), uL).w - F3(uCurl, v - ivec3(0, 0, 1), uL).w);
    vec3 w = F3(uCurl, v, uL).xyz;
    if (dot(gw, gw) > 1e-10) f += uVort * 5.0 * cross(normalize(gw), w);
    // ambient wind: the air relaxes toward a slow drift
    f += (uWind * N - vel) * uWindK;
    // air currents: jets along a direction, or rotating columns around an axis
    for (int i = 0; i < 6; i++) { if (i >= uCurN) break;
      vec4 P = uCurPos[i], D = uCurDir[i]; vec3 x = q - P.xyz;
      if (D.w >= 0.0) { vec3 a = normalize(D.xyz); vec3 perp = x - a * dot(x, a); f += a * D.w * N * exp(-dot(perp, perp) / (P.w * P.w)) * exp(-dot(x, a) * dot(x, a) / (9.0 * P.w * P.w)); }
      else { vec3 a = normalize(D.xyz); vec3 perp = x - a * dot(x, a); float r = length(perp) + 1e-4; f += cross(a, perp / r) * (-D.w) * N * (r / P.w) * exp(-r * r / (P.w * P.w)) * exp(-dot(x, a) * dot(x, a) / (4.0 * P.w * P.w)); } }
    // a shear layer: air on either side of a thin sheet pushed opposite ways along it
    if (uShearN.w > 0.0) { vec3 x = q - uShear.xyz; float h = dot(x, uShearN.xyz); vec3 along = normalize(cross(uShearN.xyz, vec3(0.31, 0.93, 0.17))); f += along * sign(h) * exp(-h * h / 0.004) * g3(x, uShear.w) * uShearN.w * N; }
    // unresolved small-scale turbulence (supplements the resolved flow)
    f += turb(q * 6.2832 * uTurbS, uTime) * uTurb * N;
    // a broad warm region keeps convection going
    float heat = uHeat.w * g3(q - uHeat.xyz, uHeat.w > 0.0 ? 0.3 : 1.0);
    // emitters push air out and warm it
    for (int i = 0; i < 4; i++) { if (i >= uEmN) break;
      vec4 E = uEmPos[i], D = uEmDir[i], Z = uEmSz[i]; int t = int(E.w); if (t == 5) { heat += Z.w * 0.15; continue; }
      float m = emMask(t, q, E.xyz, normalize(D.xyz + vec3(1e-6)), Z.xyz);
      vec3 dir = t == 3 ? normalize(q - E.xyz + 1e-5) : t == 4 ? normalize(D.xyz + vec3(1e-6)) : normalize(D.xyz + vec3(1e-6));
      f += dir * D.w * N * m * 4.0; heat += Z.w * m; }
    // the music's kick briefly speeds up whatever air is already moving (no new direction, no pulse)
    f += vel * uAccel;
    // viscosity (explicit diffusion of momentum, small)
    vec3 lap = F3(uVel, v + ivec3(1, 0, 0), uL).xyz + F3(uVel, v - ivec3(1, 0, 0), uL).xyz + F3(uVel, v + ivec3(0, 1, 0), uL).xyz + F3(uVel, v - ivec3(0, 1, 0), uL).xyz + F3(uVel, v + ivec3(0, 0, 1), uL).xyz + F3(uVel, v - ivec3(0, 0, 1), uL).xyz - 6.0 * vel;
    vel += uDt * f + min(uVisc * uDt, 0.16) * lap;
    float sp = length(vel); if (sp > N * 1.5) vel *= N * 1.5 / sp;   // keep the solver well behaved
    o = vec4(vel, T + heat * uDt);
  }`;
  // ---- 4. smoke: emission, persistence, diffusion ----
  const DENS_FS = HEAD + `
  uniform sampler2D uDen; uniform float uDiff, uTime, uAmbient, uAmbScale;
  uniform vec4 uEmPos[4], uEmDir[4], uEmSz[4], uEmRate[4]; uniform int uEmN;
  float g3(vec3 d, float r) { return exp(-dot(d, d) / (r * r)); }
  float emMask(int t, vec3 q, vec3 c, vec3 d, vec3 s) {
    vec3 x = q - c;
    if (t == 0) return g3(x, s.x);
    if (t == 1) { vec3 a = vec3(1, 0, 0); float k = clamp(dot(x, a), -s.y, s.y); return g3(x - a * k, s.x); }
    if (t == 2) { float h = dot(x, d); vec3 w = x - d * h; return exp(-h * h / (s.x * s.x)) * smoothstep(s.y, s.y * 0.8, max(abs(w.x), max(abs(w.y), abs(w.z)))); }
    if (t == 3) { float r = length(x); return exp(-pow((r - s.y) / s.x, 2.0)); }
    if (t == 4) { vec3 n = d; float h = dot(x, n); vec3 w = x - n * h; float r = length(w); return exp(-(h * h + (r - s.y) * (r - s.y)) / (s.x * s.x)); }
    return 1.0;
  }
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float vnoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    vec3 q = (vec3(v) + 0.5) / uL.x; float d = F3(uDen, v, uL).x;
    float lap = F3(uDen, v + ivec3(1, 0, 0), uL).x + F3(uDen, v - ivec3(1, 0, 0), uL).x + F3(uDen, v + ivec3(0, 1, 0), uL).x + F3(uDen, v - ivec3(0, 1, 0), uL).x + F3(uDen, v + ivec3(0, 0, 1), uL).x + F3(uDen, v - ivec3(0, 0, 1), uL).x - 6.0 * d;
    d += min(uDiff * uDt, 0.16) * lap;
    for (int i = 0; i < 4; i++) { if (i >= uEmN) break; vec4 E = uEmPos[i]; int t = int(E.w); if (t == 5) continue;
      d += uEmRate[i].x * uDt * emMask(t, q, E.xyz, normalize(uEmDir[i].xyz + vec3(1e-6)), uEmSz[i].xyz); }
    // ambient haze: the room slowly fills toward an uneven, drifting level
    if (uAmbient > 0.0) { float n = vnoise(q * uAmbScale + vec3(0.0, uTime * 0.03, uTime * 0.02)) * 0.7 + vnoise(q * uAmbScale * 2.3 - uTime * 0.05) * 0.3; float target = uAmbient * smoothstep(0.25, 0.85, n);
      d += (target - d) * min(1.0, uDt * 0.25) * step(d, target); }
    o = vec4(max(0.0, min(d, 6.0)), 0, 0, 1);
  }`;
  // ---- 5. projection: divergence, pressure (Jacobi), subtract the gradient; walls open or closed ----
  const DIV_FS = HEAD + `
  uniform sampler2D uVel; uniform int uOpen;
  vec3 V(ivec3 v) { if (outside(v, uL)) { if (uOpen == 1) return F3(uVel, v, uL).xyz; return vec3(0); } return F3(uVel, v, uL).xyz; }
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    float dv = 0.5 * ((V(v + ivec3(1, 0, 0)).x - V(v - ivec3(1, 0, 0)).x) + (V(v + ivec3(0, 1, 0)).y - V(v - ivec3(0, 1, 0)).y) + (V(v + ivec3(0, 0, 1)).z - V(v - ivec3(0, 0, 1)).z));
    o = vec4(dv, 0, 0, 1);
  }`;
  const JAC_FS = HEAD + `
  uniform sampler2D uP, uDiv; uniform int uOpen;
  float P(ivec3 v, float c) { if (outside(v, uL)) return uOpen == 1 ? 0.0 : c; return F3(uP, v, uL).x; }
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    float c = F3(uP, v, uL).x;
    float s = P(v + ivec3(1, 0, 0), c) + P(v - ivec3(1, 0, 0), c) + P(v + ivec3(0, 1, 0), c) + P(v - ivec3(0, 1, 0), c) + P(v + ivec3(0, 0, 1), c) + P(v - ivec3(0, 0, 1), c);
    o = vec4((s - F3(uDiv, v, uL).x) / 6.0, 0, 0, 1);
  }`;
  const GRAD_FS = HEAD + `
  uniform sampler2D uP, uVel; uniform int uOpen;
  float P(ivec3 v, float c) { if (outside(v, uL)) return uOpen == 1 ? 0.0 : c; return F3(uP, v, uL).x; }
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(0); return; }
    float c = F3(uP, v, uL).x; vec4 here = F3(uVel, v, uL);
    vec3 g = 0.5 * vec3(P(v + ivec3(1, 0, 0), c) - P(v - ivec3(1, 0, 0), c), P(v + ivec3(0, 1, 0), c) - P(v - ivec3(0, 1, 0), c), P(v + ivec3(0, 0, 1), c) - P(v - ivec3(0, 0, 1), c));
    vec3 vel = here.xyz - g;
    if (uOpen == 0) { int N = int(uL.x) - 1;   // closed room: no flow through the walls (free slip)
      if (v.x == 0 && vel.x < 0.0 || v.x == N && vel.x > 0.0) vel.x = 0.0; if (v.y == 0 && vel.y < 0.0 || v.y == N && vel.y > 0.0) vel.y = 0.0; if (v.z == 0 && vel.z < 0.0 || v.z == N && vel.z > 0.0) vel.z = 0.0; }
    o = vec4(vel, here.w);
  }`;
  // ---- 6. light transmittance: how much of each light reaches each (half-resolution) voxel through the smoke ----
  const SHADOW_FS = HEAD + `
  uniform sampler2D uDen; uniform vec4 uDL;   // uDL: the density atlas layout
  uniform vec4 uLDir[4]; uniform int uLN; uniform float uExt;
  void main() {
    ivec3 v = voxOf(gl_FragCoord.xy, uL); if (v.z >= int(uL.x)) { o = vec4(1); return; }
    vec3 q = (vec3(v) + 0.5) / uL.x; vec4 T = vec4(1);
    for (int i = 0; i < 4; i++) { if (i >= uLN) break;
      vec3 toL = -normalize(uLDir[i].xyz); float acc = 0.0, st = 1.0 / 14.0;
      for (int k = 1; k <= 14; k++) { vec3 x = q + toL * st * float(k); if (any(lessThan(x, vec3(0))) || any(greaterThan(x, vec3(1)))) break; acc += S3(uDen, x * uDL.x, uDL).x; }
      T[i] = exp(-acc * st * uExt * 2.0); }
    o = T;
  }`;
  // ---- 7. drawing: ray-march the box (back faces, so it works from outside and from inside) ----
  const BOX_VS = `#version 300 es
  layout(location = 0) in vec3 aP; uniform mat4 uVP, uM; out vec3 vW;
  void main() { vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; gl_Position = uVP * w; }`;
  const RAY_FS = `#version 300 es
  precision highp float; precision highp int;
  in vec3 vW; out vec4 o;
  uniform mat4 uInvM; uniform vec3 uEye; uniform float uFrame;
  uniform sampler2D uDen, uSh; uniform vec4 uDL, uSL;
  uniform int uSteps; uniform float uDens, uScat, uAbs, uExpo, uAmb, uShadow; uniform vec3 uAmbC;
  // lights: origin.xyz + type; dir.xyz + anisotropy g; frame-right.xyz + width; frame-up.xyz + height; color.rgb + intensity; extra: length, softness, cone angle, stripe period
  uniform vec4 uLO[4], uLD[4], uLR[4], uLU[4], uLC[4], uLX[4], uLG[4]; uniform int uLN;
  uniform sampler2D uLut; uniform int uChroma;
  uniform highp sampler3D uNoise; uniform float uDetail, uTime;   // fine detail below the grid's resolution (it only shapes smoke that is already there)
  ${ATLAS}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // Henyey–Greenstein, scaled so that even scattering is 1 (c: cosine between the light's travel and the way to the eye)
  float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5); }
  float soft(float x, float h, float s) { return 1.0 - smoothstep(h - s, h + s * 0.25, x); }
  // how much of light i reaches local point p (beam shape only), and where along the beam it is (0..1)
  float beam(int i, vec3 p, out float along01) {
    vec3 q = p - uLO[i].xyz; int t = int(uLO[i].w);
    float a = dot(q, uLD[i].xyz), x = dot(q, uLR[i].xyz), y = dot(q, uLU[i].xyz), w = uLR[i].w * 0.5, h = uLU[i].w * 0.5, len = uLX[i].x, s = max(0.004, uLX[i].y);
    along01 = clamp(a / max(0.01, len), 0.0, 1.0);
    float m = smoothstep(-s, s, a) * soft(a, len, s * 4.0);
    if (t == 0) return m * soft(abs(x), w, s) * soft(abs(y), h, s);                                          // rectangular shaft (a window)
    if (t == 1) return m * soft(length(vec2(x, y)), w, s);                                                    // round spotlight
    if (t == 2) { float r = w * 0.15 + max(0.0, a) * tan(uLX[i].z); return m * soft(length(vec2(x, y)), r, s + r * 0.15); }   // cone
    if (t == 3) return 1.0;                                                                                   // broad directional light
    if (t == 4) return 0.0;   // thin sheets are added exactly where each ray crosses them (below)
    if (t == 5) { float per = max(0.05, uLX[i].w), xx = mod(x + per * 0.5, per) - per * 0.5; return m * soft(abs(y), h, s) * soft(abs(x), w * 3.0, s) * soft(abs(xx), w * 0.5, s * 0.5); }   // parallel shafts
    return 0.0;
  }
  void main() {
    vec3 ro = (uInvM * vec4(uEye, 1.0)).xyz, rw = (uInvM * vec4(vW, 1.0)).xyz, rd = normalize(rw - ro);
    vec3 ib = 1.0 / (rd + vec3(1e-7)), t0v = (-1.0 - ro) * ib, t1v = (1.0 - ro) * ib, tmin = min(t0v, t1v), tmax = max(t0v, t1v);
    float t0 = max(max(tmin.x, tmin.y), max(tmin.z, 0.0)), t1 = min(tmax.x, min(tmax.y, tmax.z));
    if (t1 <= t0) discard;
    float len = t1 - t0, st = len / float(uSteps), jit = hash(gl_FragCoord.xy + fract(uFrame * 0.618) * 97.0);
    float T = 1.0; vec3 col = vec3(0);
    float sigS = uScat * uDens, sigT = (uScat + uAbs) * uDens;
    // thin sheets of light: where does this ray cross each one?
    float tS[4]; for (int i = 0; i < 4; i++) { tS[i] = -1.0; if (i < uLN && int(uLO[i].w) == 4) { float dn = dot(rd, uLD[i].xyz); if (abs(dn) > 1e-4) tS[i] = dot(uLO[i].xyz - ro, uLD[i].xyz) / dn; } }
    float tPrev = t0;
    for (int k = 0; k < 256; k++) { if (k >= uSteps) break;
      float tc = t0 + (float(k) + jit) * st; vec3 p = ro + rd * tc, u = p * 0.5 + 0.5;
      // a sheet crossed during this step: its light, scattered by the smoke right there, seen through the smoke in front of it
      for (int i = 0; i < 4; i++) { if (tS[i] > tPrev && tS[i] <= tc) { vec3 ph = ro + rd * tS[i], uh = ph * 0.5 + 0.5; vec3 eh = min(uh, 1.0 - uh);
        float dh = S3(uDen, uh * uDL.x, uDL).x * smoothstep(0.0, 0.09, min(eh.x, min(eh.y, eh.z)));
        if (uDetail > 0.0) { float nz = texture(uNoise, uh * 2.7 + vec3(0.0, -uTime * 0.035, uTime * 0.01)).r * 0.6 + texture(uNoise, uh * 6.1 + vec3(uTime * 0.02, -uTime * 0.06, 0.0)).r * 0.4; dh *= mix(1.0, smoothstep(0.18, 0.82, nz) * 1.9, uDetail); }
        float path = min(uLU[i].w / max(0.05, abs(dot(rd, uLD[i].xyz))), 0.6), al = clamp(dot(ph - uLO[i].xyz, uLR[i].xyz) / max(0.01, uLR[i].w * 2.0) + 0.5, 0.0, 1.0);
        vec3 c = uChroma == 1 ? texture(uLut, vec2(fract(uLG[i].x + al * uLG[i].y), 0.5)).rgb * uLC[i].rgb : uLC[i].rgb;
        vec4 shh = mix(vec4(1), S3(uSh, uh * uSL.x, uSL), uShadow);
        col += T * c * uLC[i].w * shh[i] * hg(dot(-rd, uLR[i].xyz), uLD[i].w) * (1.0 - exp(-dh * sigS * path)) * 3.0; } }   // ×3: a sheet's slice is meant to read clearly
      tPrev = tc;
      vec3 eg = min(u, 1.0 - u); float d = S3(uDen, u * uDL.x, uDL).x * smoothstep(0.0, 0.09, min(eg.x, min(eg.y, eg.z))); if (d < 0.002) continue;   // the smoke thins out toward the walls: no visible box
      if (uDetail > 0.0) { float nz = texture(uNoise, u * 2.7 + vec3(0.0, -uTime * 0.035, uTime * 0.01)).r * 0.6 + texture(uNoise, u * 6.1 + vec3(uTime * 0.02, -uTime * 0.06, 0.0)).r * 0.4; d *= mix(1.0, smoothstep(0.18, 0.82, nz) * 1.9, uDetail); }
      vec4 sh = mix(vec4(1), S3(uSh, u * uSL.x, uSL), uShadow);
      vec3 li = uAmbC * uAmb;
      for (int i = 0; i < 4; i++) { if (i >= uLN) break; float al; float b = beam(i, p, al); if (b < 0.002) continue;
        vec3 ldir = int(uLO[i].w) == 4 ? uLR[i].xyz : uLD[i].xyz;
        vec3 c = uChroma == 1 ? texture(uLut, vec2(fract(uLG[i].x + al * uLG[i].y), 0.5)).rgb * uLC[i].rgb : uLC[i].rgb;
        li += c * uLC[i].w * b * sh[i] * hg(dot(-rd, ldir), uLD[i].w); }
      float ext = exp(-d * sigT * st);
      col += T * li * d * sigS * (1.0 - ext) / max(1e-4, d * sigT);   // energy-conserving in-scattering over the step
      T *= ext; if (T < 0.01) break;
    }
    col = vec3(1.0) - exp(-col * uExpo);   // exposure and tone mapping (overlapping beams add before this)
    o = vec4(col, 1.0 - T);
  }`;
  const UP_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec4 uR;
  void main() { o = texture(uT, (gl_FragCoord.xy - uR.xy) / uR.zw); }`;

  // ---------------- the simulation object ----------------
  const LIGHT_T = { shaft: 0, spot: 1, cone: 2, broad: 3, sheet: 4, parallel: 5 };
  const EMIT_T = { point: 0, line: 1, plane: 2, sphere: 3, ring: 4, ambient: 5 };
  let progs = null, noise = null;
  // a small tiling 3D value-noise texture (32³), made once
  function noiseTex(gl) {
    if (noise) return noise; const n = 32, d = new Uint8Array(n * n * n), h = (x, y, z) => { let t = (x & 31) * 374761393 + (y & 31) * 668265263 + (z & 31) * 2147483647; t = (t ^ (t >>> 13)) * 1274126177; return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
    const g = [], G = 8; for (let i = 0; i < G * G * G; i++) g.push(Math.random());
    const gv = (x, y, z) => g[((z % G) * G + (y % G)) * G + (x % G)], sm = t => t * t * (3 - 2 * t);
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / n * G, fy = y / n * G, fz = z / n * G, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), ax = sm(fx - ix), ay = sm(fy - iy), az = sm(fz - iz);
      let v = 0; for (let k = 0; k < 8; k++) { const ox = k & 1, oy = (k >> 1) & 1, oz = (k >> 2) & 1; v += gv(ix + ox, iy + oy, iz + oz) * (ox ? ax : 1 - ax) * (oy ? ay : 1 - ay) * (oz ? az : 1 - az); }
      d[(z * n + y) * n + x] = Math.round((v * 0.8 + h(x, y, z) * 0.2) * 255); }
    noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, noise); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindTexture(gl.TEXTURE_3D, null);
    return noise;
  }
  function layout(N) { const TX = Math.ceil(Math.sqrt(N)), TY = Math.ceil(N / TX); return { N, TX, TY, W: N * TX, H: N * TY, L: [N, TX, N * TX, N * TY] }; }
  class Smoke {
    constructor(gl, N) {
      this.gl = gl; this.N = N; this.t = 0; this.acc = 0; this.frame = 0; this.steps = 0; this.simMs = 0;
      if (!progs) { const P = s => program(gl, VS, s); progs = { adv: P(ADVECT_FS), curl: P(CURL_FS), force: P(FORCE_FS), dens: P(DENS_FS), div: P(DIV_FS), jac: P(JAC_FS), grad: P(GRAD_FS), shadow: P(SHADOW_FS), ray: program(gl, BOX_VS, RAY_FS), up: P(UP_FS) }; }
      this.A = layout(N); this.SA = layout(Math.max(12, N >> 1));
      const T = () => { const t = CymGL.target(gl, this.A.W, this.A.H, 'rgba16f', null, gl.LINEAR); return t; };
      this.vel = [T(), T()]; this.den = [T(), T()]; this.p = [T(), T()]; this.div = T(); this.curl = T();
      this.sh = CymGL.target(gl, this.SA.W, this.SA.H, 'rgba16f', null, gl.LINEAR);
      this.clear();
      // the box
      const v = [], c = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], f = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
      for (const [a, b, cc, d] of f) for (const i of [a, b, cc, a, cc, d]) v.push(...c[i]);
      this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null);
      this.off = null; this.music = {}; this.env = { windAng: 0, windTarget: 0, curPh: Math.random() * 100 };
    }
    clear() { const gl = this.gl; for (const t of [...this.vel, ...this.den, ...this.p, this.div, this.curl, this.sh]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.needsTemp = true; }
    dispose() { const gl = this.gl; for (const t of [...this.vel, ...this.den, ...this.p, this.div, this.curl, this.sh, this.off]) CymGL.free(gl, t); }
    pass(pr, out, A, set) { const gl = this.gl; gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, A.W, A.H); gl.uniform4fv(pr.u.uL, A.L); set(pr.u); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    bind(unit, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(loc, unit); }
    // One fixed simulation step. E: the environment (forces, emitters, lights) worked out by the lab for this moment.
    step(dt, E) {
      const gl = this.gl, A = this.A, P = progs, b = (u, t, l) => this.bind(u, t, l);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(E.emptyVao);
      if (this.needsTemp) { this.needsTemp = false; gl.bindFramebuffer(gl.FRAMEBUFFER, this.vel[0].fb); gl.clearColor(0, 0, 0, E.ambT); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 0); }
      const keep = Math.exp(-dt * E.drag), keepT = Math.exp(-dt * E.cool), keepD = Math.exp(-dt / Math.max(0.5, E.persist));
      // advect velocity + temperature
      this.pass(P.adv, this.vel[1], A, u => { b(0, this.vel[0], u.uVel); b(1, this.vel[0], u.uSrc); gl.uniform1f(u.uDt, dt); gl.uniform1i(u.uMac, E.mac ? 1 : 0); gl.uniform1f(u.uKeep, keep); gl.uniform1f(u.uKeepT, keepT); gl.uniform1f(u.uAmbT, E.ambT); }); this.vel.reverse();
      // advect smoke (it fades slowly: persistence)
      this.pass(P.adv, this.den[1], A, u => { b(0, this.vel[0], u.uVel); b(1, this.den[0], u.uSrc); gl.uniform1f(u.uDt, dt); gl.uniform1i(u.uMac, E.mac ? 1 : 0); gl.uniform1f(u.uKeep, keepD); gl.uniform1f(u.uKeepT, 1); gl.uniform1f(u.uAmbT, 0); }); this.den.reverse();
      // curl, then forces
      this.pass(P.curl, this.curl, A, u => { b(0, this.vel[0], u.uVel); gl.uniform1f(u.uDt, dt); });
      this.pass(P.force, this.vel[1], A, u => { b(0, this.vel[0], u.uVel); b(1, this.den[0], u.uDen); b(2, this.curl, u.uCurl);
        gl.uniform1f(u.uDt, dt); gl.uniform3fv(u.uGrav, E.grav); gl.uniform1f(u.uBuoy, E.buoy); gl.uniform1f(u.uWeight, E.weight); gl.uniform1f(u.uAmbT, E.ambT); gl.uniform1f(u.uVort, E.vort); gl.uniform1f(u.uVisc, E.visc);
        gl.uniform1f(u.uTime, this.t); gl.uniform1f(u.uTurb, E.turb); gl.uniform1f(u.uTurbF, E.turbFine); gl.uniform1f(u.uTurbS, E.turbScale); gl.uniform1f(u.uAccel, E.accel);
        gl.uniform3fv(u.uWind, E.wind); gl.uniform1f(u.uWindK, E.windK);
        gl.uniform4fv(u.uCurPos, E.curPos); gl.uniform4fv(u.uCurDir, E.curDir); gl.uniform1i(u.uCurN, E.curN);
        gl.uniform4fv(u.uShear, E.shear); gl.uniform4fv(u.uShearN, E.shearN); gl.uniform4fv(u.uHeat, E.heat);
        gl.uniform4fv(u.uEmPos, E.emPos); gl.uniform4fv(u.uEmDir, E.emDir); gl.uniform4fv(u.uEmSz, E.emSz); gl.uniform1i(u.uEmN, E.emN); }); this.vel.reverse();
      // smoke emission and diffusion
      this.pass(P.dens, this.den[1], A, u => { b(0, this.den[0], u.uDen); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uDiff, E.diff); gl.uniform1f(u.uTime, this.t); gl.uniform1f(u.uAmbient, E.ambient); gl.uniform1f(u.uAmbScale, E.ambScale);
        gl.uniform4fv(u.uEmPos, E.emPos); gl.uniform4fv(u.uEmDir, E.emDir); gl.uniform4fv(u.uEmSz, E.emSz); gl.uniform4fv(u.uEmRate, E.emRate); gl.uniform1i(u.uEmN, E.emN); }); this.den.reverse();
      // make the flow incompressible
      const open = E.open ? 1 : 0;
      this.pass(P.div, this.div, A, u => { b(0, this.vel[0], u.uVel); gl.uniform1i(u.uOpen, open); });
      for (let i = 0; i < E.iters; i++) { this.pass(P.jac, this.p[1], A, u => { b(0, this.p[0], u.uP); b(1, this.div, u.uDiv); gl.uniform1i(u.uOpen, open); }); this.p.reverse(); }
      this.pass(P.grad, this.vel[1], A, u => { b(0, this.p[0], u.uP); b(1, this.vel[0], u.uVel); gl.uniform1i(u.uOpen, open); }); this.vel.reverse();
      this.t += dt; this.steps++;
    }
    shadows(E) {
      const gl = this.gl;
      this.pass(progs.shadow, this.sh, this.SA, u => { this.bind(0, this.den[0], u.uDen); gl.uniform4fv(u.uDL, this.A.L); gl.uniform4fv(u.uLDir, E.shDir); gl.uniform1i(u.uLN, E.lightN); gl.uniform1f(u.uExt, E.ext * this.A.N / 48); });
    }
    // advance in fixed steps (stable, independent of the frame rate); returns how many steps ran
    update(dt, E) {
      if (E.freeze) return 0;
      this.acc = Math.min(this.acc + dt * E.timeScale, 4 / E.rate); const h = 1 / E.rate; let n = 0;
      const t0 = performance.now();
      while (this.acc >= h && n < 3) { this.step(h * E.speed, E); this.acc -= h; n++; }
      if (n) this.shadows(E);
      const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (n) this.simMs = this.simMs * 0.9 + (performance.now() - t0) * 0.1 / n;
      return n;
    }
    // Draw into the current view. Rendered at reduced resolution into an offscreen buffer, then laid over the view.
    draw(R, view, VP, V, Mvol, D) {
      const gl = this.gl, fb = gl.getParameter(gl.FRAMEBUFFER_BINDING), vp = gl.getParameter(gl.VIEWPORT);
      const w = Math.max(16, Math.round(vp[2] * D.res)), h = Math.max(16, Math.round(vp[3] * D.res));
      if (!this.off || this.off.w !== w || this.off.h !== h) { CymGL.free(gl, this.off); this.off = CymGL.target(gl, w, h, 'rgba16f', null, gl.LINEAR); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.off.fb); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const pr = progs.ray, u = pr.u; gl.useProgram(pr.p);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);   // back faces: the far side of the box, from outside or inside
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mvol); gl.uniformMatrix4fv(u.uInvM, false, M.inv(Mvol));
      gl.uniform3fv(u.uEye, view.eye); gl.uniform1f(u.uFrame, this.frame++);
      this.bind(0, this.den[0], u.uDen); this.bind(1, this.sh, u.uSh); gl.uniform4fv(u.uDL, this.A.L); gl.uniform4fv(u.uSL, this.SA.L);
      gl.uniform1i(u.uSteps, D.steps); gl.uniform1f(u.uDens, D.dens); gl.uniform1f(u.uScat, D.scat); gl.uniform1f(u.uAbs, D.abs); gl.uniform1f(u.uExpo, D.expo); gl.uniform1f(u.uAmb, D.amb); gl.uniform3fv(u.uAmbC, D.ambC); gl.uniform1f(u.uShadow, D.shadow);
      gl.uniform4fv(u.uLO, D.LO); gl.uniform4fv(u.uLD, D.LD); gl.uniform4fv(u.uLR, D.LR); gl.uniform4fv(u.uLU, D.LU); gl.uniform4fv(u.uLC, D.LC); gl.uniform4fv(u.uLX, D.LX); gl.uniform4fv(u.uLG, D.LG); gl.uniform1i(u.uLN, D.lightN);
      CymChroma.bind(gl, u);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, noiseTex(gl)); gl.uniform1i(u.uNoise, 2); gl.uniform1f(u.uDetail, D.detail ?? 0.35); gl.uniform1f(u.uTime, this.t); gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 36);
      gl.disable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      // lay it over the view (premultiplied: light adds, smoke dims what's behind)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(vp[0], vp[1], vp[2], vp[3]);
      gl.useProgram(progs.up.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      this.bind(0, this.off, progs.up.u.uT); gl.uniform4f(progs.up.u.uR, vp[0], vp[1], vp[2], vp[3]);
      gl.bindVertexArray(R.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE0);
    }
  }

  // ---------------- Luminous Currents: settings and music → the environment the smoke lives in ----------------
  const QUALITY = { low: { N: 32, it: 10, steps: 40, res: 0.33 }, medium: { N: 48, it: 14, steps: 56, res: 0.4 }, high: { N: 64, it: 18, steps: 72, res: 0.5 }, ultra: { N: 96, it: 22, steps: 96, res: 0.6 } };
  // the settings the modulation matrix may move (and how far)
  const MOD_DEFS = [
    { k: 'turb', l: 'Turbulence', min: 0, max: 1.2 }, { k: 'buoy', l: 'Buoyancy', min: 0, max: 2 }, { k: 'wind', l: 'Wind speed', min: 0, max: 0.15 }, { k: 'curStr', l: 'Air current strength', min: 0, max: 3 },
    { k: 'vort', l: 'Vorticity', min: 0, max: 1.5 }, { k: 'speed', l: 'Fluid speed', min: 0.1, max: 2 }, { k: 'dens', l: 'Smoke density', min: 0.1, max: 3 }, { k: 'ambient', l: 'Ambient haze', min: 0, max: 1.5 },
    { k: 'lightMul', l: 'Light intensity', min: 0, max: 2 }, { k: 'expo', l: 'Exposure', min: 0.2, max: 4 }, { k: 'sweep', l: 'Light membrane position', min: -1, max: 1 }, { k: 'convection', l: 'Convection (heat)', min: 0, max: 2 },
  ];
  const hsv = (h, s, v) => { h = ((h % 360) + 360) % 360 / 60; const c = v * s, x = c * (1 - Math.abs(h % 2 - 1)), m = v - c, [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x]; return [r + m, g + m, b + m]; };
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const DIRS = { up: [0, 1, 0], down: [0, -1, 0], side: [1, 0, 0], left: [-1, 0, 0], forward: [0, 0, -1], back: [0, 0, 1], center: null };
  class Luminous {
    constructor(gl, P, xr) {
      this.gl = gl; this.t = 0; this.qname = ''; this.sim = null; this.ease = {}; this.mem = { rot: 0 }; this.colOff = 0; this.colTarget = 0; this.lastMotif = -1;
      this.windAng = (P.windDir || 0) * Math.PI / 180; this.windTarget = this.windAng; this.shear = { pos: [0.5, 0.5, 0.5], n: [0, 1, 0], a: 0 };
      this.adapt = { res: 1, steps: 1, low: 0, high: 0 }; this.ensure(P, xr);
    }
    ensure(P, xr) {
      const qn = P.quality === 'auto' ? (xr ? 'medium' : 'high') : P.quality, Q = QUALITY[qn] || QUALITY.medium;
      if (!this.sim || this.sim.N !== Q.N) { if (this.sim) this.sim.dispose(); this.sim = new Smoke(this.gl, Q.N); this.prewarm = 2.5; }
      this.Q = Q; this.qname = qn;
    }
    dispose() { this.sim?.dispose(); }
    reset() { this.sim.clear(); this.prewarm = 2.5; }
    // attack / release smoothing of a music signal
    env(k, x, att, rel, dt) { const y = this.ease[k] ?? x; return (this.ease[k] = y + (x - y) * (1 - Math.exp(-dt / (x > y ? att : rel)))); }
    update(dt, F, P0, cpal, touch, xr) {
      this.ensure(P0, xr); this.t += dt;
      // the modulation matrix moves a few settings (sources: all of the audio analysis and the musical intelligence)
      const base = {}; for (const d of MOD_DEFS) base[d.k] = d.k === 'lightMul' ? 1 : d.k === 'sweep' ? 0 : P0[d.k] ?? 0;
      const mv = P0.mods && P0.mods.length ? CymMod.apply(P0.mods, MOD_DEFS, base, { sig: F.sig, head: F.head, stick: F.stick, dt, t: this.t }) : base;
      const P = Object.assign({}, P0, mv);
      // ---- the music, smoothed: it changes the air, never the picture directly ----
      const Mi = F.mind, mu = P.mus || {}, R = mu.on === false ? 0 : (mu.resp ?? 1), k = n => R * (mu[n] ?? 1), e = F.e || [0, 0, 0, 0];
      const still = Mi ? Mi.still : 0;
      const sub = this.env('sub', Mi ? Mi.subSwell : e[0], 0.6, 2.2, dt);
      const bass = this.env('bass', e[0], 0.35, 1.6, dt);
      const kick = Mi ? Mi.kickEnv : this.env('kick', F.beat ? 1 : 0, 0.01, 0.2, dt);
      const snare = Mi ? Mi.snareEnv : 0;
      const mid = this.env('mid', e[2], 0.3, 1.0, dt), treb = this.env('treb', e[3], 0.12, 0.5, dt);
      const harm = this.env('harm', Mi ? Mi.pad : e[1], 1.5, 4, dt), energy = this.env('energy', (e[0] + e[1] + e[2] + e[3]) / 4, 1, 3.5, dt);
      const bal = this.env('bal', F.sig?.balance ?? 0.5, 0.5, 1.5, dt);
      const melody = Mi ? Mi.melody : 0.5, contour = Mi ? Mi.contour : 0;
      // melody turns the prevailing air slowly (never an instant change of direction); song structure shifts it further
      this.windTarget += ((melody - 0.5) * 0.25 + contour * 0.15) * k('melody') * dt;
      if (Mi && Mi.motifId >= 0 && Mi.motifId !== this.lastMotif) { if (this.lastMotif >= 0) { this.windTarget += (Mi.motifId * 2.399) % 1.2 - 0.6; this.colTarget += 0.25 * k('structure'); } this.lastMotif = Mi.motifId; }
      if (Mi && Mi.ev.drop) { this.windTarget += 0.5 * k('structure'); this.colTarget += 0.33 * k('structure'); }
      this.windAng += (this.windTarget + (P.windDir || 0) * Math.PI / 180 - this.windAng - (P.windDir || 0) * Math.PI / 180 * 0) * (1 - Math.exp(-dt / 5));
      const ang = this.windAng + (P.windDir || 0) * Math.PI / 180 * 0;
      const calm = 1 - 0.7 * still * R;   // in silence the air settles (inertia still carries it)
      const energyK = 1 + (energy - 0.35) * 0.9 * k('energy');
      // ---- the environment ----
      const gd = { down: [0, -1, 0], up: [0, 1, 0], side: [1, 0, 0] }[P.gdir] || [0, -1, 0], g = gd.map(x => x * (P.grav ?? 1));
      const wind = [Math.cos(ang), 0, Math.sin(ang)].map(x => x * (P.wind ?? 0) * (1 + 0.5 * bass * k('bassline')) * calm);
      // currents: a large main current (bassline: its speed; sub-bass: its strength), secondary currents (midrange), rotating columns
      const n = Math.max(0, Math.min(6, P.currents | 0)), curPos = new Float32Array(24), curDir = new Float32Array(24), ph = this.t * 0.013 * (P.speed ?? 1);
      for (let i = 0; i < n; i++) {
        const a = ph * (0.6 + i * 0.17) + i * 2.1, main = i === 0;
        const pos = main ? [0.5, 0.42, 0.5] : [0.5 + 0.3 * Math.cos(a), 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(a * 1.3 + i)), 0.5 + 0.3 * Math.sin(a)];
        const side = pos[0] < 0.5 ? 1 - (bal - 0.5) * 2 * k('stereo') : 1 + (bal - 0.5) * 2 * k('stereo');   // stereo: the louder side's currents are stronger
        let str = (P.curStr ?? 1) * 0.08 * (main ? (0.35 + sub * 1.3 * k('sub')) * (0.6 + bass * 0.8 * k('bassline')) : (0.3 + mid * 1.1 * k('mid'))) * energyK * calm * Math.max(0.2, side);
        const dir = main ? [Math.cos(ang + 0.6), 0.15 * Math.sin(this.t * 0.07), Math.sin(ang + 0.6)] : i % 2 ? [0, 1, 0] : [Math.cos(a * 0.7), 0.3, Math.sin(a * 0.7)];
        curPos.set([...pos, main ? 0.35 : 0.16], i * 4); curDir.set([...dir, i % 2 && !main ? -str * 1.6 : str], i * 4);   // odd secondary currents rotate
      }
      // snare: a thin shear layer somewhere in the light, shaped by the snare's own envelope
      if (Mi && Mi.ev.snare) { this.shear.pos = [0.3 + Math.random() * 0.4, 0.3 + Math.random() * 0.4, 0.3 + Math.random() * 0.4]; this.shear.n = norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]); }
      const shearA = snare * 0.12 * k('snare') * calm;
      // emitters (they keep the room supplied; they don't fire on beats)
      const em = (P.em || []).filter(x => x.on).slice(0, 4), emPos = new Float32Array(16), emDir = new Float32Array(16), emSz = new Float32Array(16), emRate = new Float32Array(16);
      em.forEach((x, i) => {
        const w = x.move || 0, mvx = w * 0.12 * Math.sin(this.t * 0.11 + i * 1.7), mvz = w * 0.12 * Math.cos(this.t * 0.083 + i * 2.3);
        const p = [x.x + mvx, x.y, x.z + mvz], dv = DIRS[x.dir] || norm([0.5 - p[0], 0.5 - p[1], 0.5 - p[2]]);
        emPos.set([...p, EMIT_T[x.type] ?? 0], i * 4); emDir.set([...dv, x.speed ?? 0.1], i * 4);
        emSz.set([x.size ?? 0.05, x.len ?? 0.25, 0, (x.heat ?? 1) * (P.smokeT ?? 1)], i * 4); emRate.set([x.rate ?? 1, 0, 0, 0], i * 4);
      });
      const heat = [0.5, 0.12, 0.5, (P.convection ?? 0.4) * (0.4 + harm * 1.4 * k('harmony')) * 0.5];   // sustained harmony warms the floor: convection
      const E = this.E = {
        drag: P.drag ?? 0.08, cool: P.cool ?? 0.35, persist: P.persist ?? 25, ambT: P.ambT ?? 0, mac: !!P.mac, open: !!P.open, iters: this.Q.it,
        grav: g, buoy: P.buoy ?? 0.6, weight: P.weight ?? 0.25, vort: (P.vort ?? 0.3) * (1 + treb * 0.5 * k('treble')), visc: P.visc ?? 0.04, diff: P.diff ?? 0.01,
        turb: (P.turb ?? 0.15) * 0.06 * (0.6 + treb * 1.4 * k('treble')) * energyK * calm, turbFine: 0.5 + treb * 1.5 * k('treble'), turbScale: P.turbScale ?? 1,
        accel: kick * 1.1 * k('kick'),   // a kick briefly speeds up the air that is already moving
        wind, windK: 0.25, curPos, curDir, curN: n, shear: new Float32Array([...this.shear.pos, 0.25]), shearN: new Float32Array([...this.shear.n, shearA]), heat: new Float32Array(heat),
        emPos, emDir, emSz, emRate, emN: em.length, ambient: (P.ambient ?? 0.3) * (P.dens ?? 1), ambScale: P.ambScale ?? 3,
        rate: 30, speed: P.speed ?? 1, timeScale: 1, freeze: !!P.freeze, ext: (P.scat ?? 7) + (P.abs ?? 1.5),
      };
      // ---- the light ----
      this.lights(P, F, Mi, dt, harm, melody);
      E.shDir = this.shDir; E.lightN = this.D.lightN;
      // a short warm-up so a new room starts with smoke in it
      if (this.prewarm > 0) { const n0 = Math.min(8, Math.ceil(this.prewarm * 30)); for (let i = 0; i < n0; i++) this.sim.step(1 / 30, E); this.prewarm -= n0 / 30; this.sim.shadows(E); this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); }
      else this.sim.update(dt, E);
      // adaptive quality (with hysteresis): reduce the ray-march first, the grid only when you choose
      if (P.quality === 'auto' && F.fps) { const A = this.adapt, tgt = (F.refresh || 72) * 0.92;
        if (F.fps < tgt) { A.low += dt; A.high = 0; if (A.low > 2) { A.low = 0; if (A.res > 0.6) A.res -= 0.1; else if (A.steps > 0.6) A.steps -= 0.1; } }
        else if (F.fps > tgt + 4) { A.high += dt; A.low = 0; if (A.high > 6) { A.high = 0; if (A.steps < 1) A.steps += 0.1; else if (A.res < 1) A.res += 0.1; } } }
    }
    lights(P, F, Mi, dt, harm, melody) {
      const D = this.D = this.D || { LO: new Float32Array(16), LD: new Float32Array(16), LR: new Float32Array(16), LU: new Float32Array(16), LC: new Float32Array(16), LX: new Float32Array(16), LG: new Float32Array(16) };
      this.shDir = this.shDir || new Float32Array(16);
      const C = P.col || {}, chroma = CymChroma.S.on && C.pal !== false, mm = P.mem || {};
      // palette movement: slow drift, optionally on the beat; harmony leans it; section boundaries move it on gently
      const beatPh = typeof CymClock !== 'undefined' && CymClock.C.conf > 0.4 ? CymClock.C.ph : this.t * 2;
      this.colOff += (this.colTarget - this.colOff) * (1 - Math.exp(-dt / 6));
      const flow = C.sync ? beatPh / 16 * (C.flow ? 1 : 0) : this.t * (C.flow ?? 0.02);
      const harmShift = Mi ? (Mi.chord - 0.5) * 0.3 * (C.harmony ?? 0.5) : 0;
      let list = (P.lights || []).filter(l => l.on).slice(0, 4).map(l => ({ ...l }));
      // Light Membrane: thin sheets of light sweep through the volume, revealing cross-sections of the 3D smoke
      if (mm.on) {
        this.mem.rot += dt * (mm.rot ?? 0.02) * 2 * Math.PI;
        const phrase = mm.sync === 'phrase' && CymClock.C.conf > 0.4 ? (CymClock.C.ph % 32) / 32 : mm.sync === 'bars' && CymClock.C.conf > 0.4 ? (CymClock.C.ph % 8) / 8 : (this.t * 0.02) % 1;
        const np = Math.max(1, Math.min(3, mm.planes | 0));
        list = [];
        for (let i = 0; i < np; i++) {
          const th = this.mem.rot + i * (mm.orient === 'cross' ? Math.PI / np : 0.35 * i), sweepPh = phrase * 2 * Math.PI + i * 2.1;
          const off = (mm.sweep ?? 0.6) * Math.sin(sweepPh) + (P.sweep ?? 0) + (melody - 0.5) * (mm.audio ?? 0.4) * 0.6;
          const nrm = mm.orient === 'horizontal' ? [0, 1, 0] : mm.orient === 'tilted' ? norm([Math.sin(th), 0.6, Math.cos(th)]) : mm.orient === 'cross' && i === 1 ? [0, 1, 0] : [Math.sin(th), 0, Math.cos(th)];   // upright sheets start facing you
          list.push({ type: 'sheet', nrm, off: Math.max(-0.95, Math.min(0.95, off)), h: mm.thick ?? 0.035, inten: (mm.inten ?? 1.4), hue: (mm.hue ?? 200) + i * 110, sat: 0.55, aniso: 0.2, soft: 0.01, spread: 0.35, pal: i / np });
        }
      }
      const n = list.length;
      list.forEach((l, i) => {
        let o, d, r, u, w = l.w ?? 0.5, h = l.h ?? 0.7;
        if (l.type === 'sheet' && l.nrm) { d = l.nrm; o = d.map(x => x * l.off); r = norm(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : cross(d, [0, 1, 0])); u = cross(r, d); w = 1.2; }
        else {
          o = [l.x ?? 0, l.y ?? 1.4, l.z ?? 0];
          if (l.aim !== false) d = norm(o.map(x => -x)); else { const y = (l.yaw ?? 0) * Math.PI / 180, p = (l.pitch ?? -40) * Math.PI / 180; d = [Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y)]; }
          r = norm(Math.abs(d[1]) > 0.97 ? cross(d, [1, 0, 0]) : cross(d, [0, 1, 0])); u = cross(r, d);
          if (l.type === 'sheet') { w = 1.2; h = l.h ?? 0.04; }
        }
        const inten = this.env('li' + i, (l.inten ?? 1) * (P.lightMul ?? 1), 0.8, 0.8, dt);   // light never flashes: its brightness eases
        const col = chroma ? [1, 1, 1] : hsv(l.hue ?? 40, l.sat ?? 0.4, 1);
        D.LO.set([...o, LIGHT_T[l.type] ?? 0], i * 4); D.LD.set([...d, l.aniso ?? 0.5], i * 4); D.LR.set([...r, w], i * 4); D.LU.set([...u, h], i * 4);
        D.LC.set([...col, inten], i * 4); D.LX.set([l.len ?? 4, l.soft ?? 0.04, (l.angle ?? 18) * Math.PI / 180, l.period ?? 0.3], i * 4);
        D.LG.set([((l.pal ?? i / Math.max(1, n)) * (C.sep ?? 0.33) * 3 + flow + this.colOff + harmShift) % 1, C.spread ?? l.spread ?? 0.25, 0, 0], i * 4);
        this.shDir.set([...(l.type === 'sheet' ? r : d), 0], i * 4);
      });
      D.lightN = n;
      const Q = this.Q, A = this.adapt;
      Object.assign(D, { steps: Math.max(16, Math.round(Q.steps * (P.quality === 'auto' ? A.steps : 1))), res: Q.res * (P.quality === 'auto' ? A.res : 1), dens: (P.dens ?? 1) * 1.0,
        scat: P.scat ?? 7, abs: P.abs ?? 1.5, expo: P.expo ?? 2.2, detail: P.detail ?? 0.35, amb: P.amb ?? 0.03, ambC: [0.55, 0.6, 0.75], shadow: P.shadow ?? 0.85 });
    }
    // where the volume sits: a floating sculpture, a room you stand in, or a vast space around you
    volumeM(V, P) {
      const s = P.scale ?? 1.6, pr = P.present || 'sculpture';
      const T = pr === 'room' ? M.trs([0, -0.15, -0.7], [0, 0, 0, 1], 1.7 * s / 1.6) : pr === 'immersive' ? M.trs([0, 0, 0], [0, 0, 0, 1], 5 * s / 1.6) : M.trs([0, 0, 0], [0, 0, 0, 1], s / 1.6);
      return M.mul(V.model, T);
    }
    draw(R, view, VP, V, P) { this.sim.draw(R, view, VP, V, this.volumeM(V, P), this.D); }
  }
  return { Smoke, Luminous, LIGHT_T, EMIT_T, layout, QUALITY, MOD_DEFS };
})();
