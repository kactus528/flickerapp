// ================= Cymatic Laboratory: rendering =================
// Everything is drawn in object space first (dish, plate and volume all fill -1..1), then placed in the world by
// one model matrix, so magnification is purely a view change: the simulation never sees it.
const CymRender = (() => {
  const { program, M } = CymGL;
  const TAU = Math.PI * 2;

  const ENV = `
  uniform vec3 uBg0, uBg1, uLightDir, uLightCol; uniform float uLightMul, uStars;
  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 env(vec3 d) {
    float h = d.y;
    vec3 c = mix(uBg0, uBg1, smoothstep(-0.35, 0.9, h));
    c += uBg1 * 0.35 * exp(-abs(h) * 10.0);                       // a soft horizon band
    float s = max(dot(d, uLightDir), 0.0);
    c += uLightCol * (pow(s, 90.0) * 4.0 + pow(s, 8.0) * 0.3);     // the key light: a bright soft box and its halo
    if (uStars > 0.0) { vec3 q = floor(d * 180.0); float st = step(0.9984, h13(q)); c += st * uStars * vec3(0.8, 0.85, 1.0) * (0.5 + 0.5 * h13(q + 3.0)); }
    return c;
  }`;
  // ---- background: the room around the experiment ----
  const BG_VS = `#version 300 es
  uniform mat4 uInvVP; out vec3 vDir;
  void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(p, 0.9999, 1.0);
    vec4 a = uInvVP * vec4(p, -1.0, 1.0), b = uInvVP * vec4(p, 1.0, 1.0); vDir = b.xyz / b.w - a.xyz / a.w; }`;
  const BG_FS = `#version 300 es
  precision highp float; in vec3 vDir; out vec4 o; ${ENV}
  uniform int uPat; uniform float uPatT, uPatAmt;
  void main() {
    vec3 d = normalize(vDir), c = env(d);
    if (uPat > 0) {   // the app's own light patterns, drawn on the walls of the room around you
      float r = acos(clamp(d.z * -1.0, -1.0, 1.0)), a = atan(d.y, d.x), m = 1.0;
      if (uPat == 1) m = 0.5 + 0.5 * sin(6.2832 * (r * 5.0 - uPatT * 0.6));
      else if (uPat == 2) { float g = fract(r * 6.0 - uPatT * 0.41) , g2 = fract(r * 3.7 + uPatT * 0.45 + 0.37); m = 1.0 - 0.5 * (step(0.5, g) + step(0.5, g2)) * 0.5; }
      else if (uPat == 3) m = 0.5 + 0.5 * sin(a * 3.0 + r * 8.0 - uPatT * 1.2);
      c *= mix(1.0, m, uPatAmt);
    }
    o = vec4(c * uLightMul, 1.0);
  }`;

  // ---- liquid / plate surface ----
  const SURF_VS = `#version 300 es
  uniform mat4 uVP, uM; uniform sampler2D uS; uniform int uRes; uniform float uHVis, uBase;
  out vec2 vUv; out vec3 vW; out float vH;
  void main() {
    int i = gl_VertexID % (uRes + 1), j = gl_VertexID / (uRes + 1);
    vec2 uv = vec2(i, j) / float(uRes); vUv = uv;
    float h = texture(uS, uv).r;
    vH = h;
    vec3 p = vec3(uv.x * 2.0 - 1.0, uBase + h * uHVis, uv.y * 2.0 - 1.0);
    vec4 w = uM * vec4(p, 1.0); vW = w.xyz; gl_Position = uVP * w;
    gl_PointSize = 2.0;
  }`;
  const SURF_FS = `#version 300 es
  precision highp float;
  in vec2 vUv; in vec3 vW; in float vH; out vec4 o;
  uniform sampler2D uS, uMask; uniform mat4 uM; uniform vec3 uEye;
  uniform float uHVis, uVScale, uAlpha, uRefl, uEmis, uGlow, uFloorY, uHScale, uLocal, uLocalMul;
  uniform vec3 uTint; uniform int uMat, uQty, uKind, uContours;
  ${ENV}
  ${CymChroma.glsl(true)}
  vec3 viridis(float t) { t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.2777, 0.0054, 0.334), c1 = vec3(0.105, 1.4046, 1.3845), c2 = vec3(-0.3309, 0.2148, 0.0951), c3 = vec3(-4.6342, -5.7991, -19.3324), c4 = vec3(6.2283, 14.1799, 56.6905), c5 = vec3(4.7764, -13.7451, -65.353), c6 = vec3(-5.4355, 4.6459, 26.3124);
    return c0 + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * (c5 + t * c6))))); }
  vec3 diverge(float t) { t = clamp(t, -1.0, 1.0); return t < 0.0 ? mix(vec3(0.93), vec3(0.15, 0.35, 0.95), -t) : mix(vec3(0.93), vec3(0.9, 0.18, 0.12), t); }
  void main() {
    vec2 n2 = vec2(textureSize(uS, 0));
    float mk = texture(uMask, vUv).r; if (mk < 0.3) discard;   // filtered mask: a smooth rim instead of a jagged one
    float e = 1.0 / n2.x;
    vec4 s = texture(uS, vUv);
    float hx = texture(uS, vUv + vec2(e, 0)).r - texture(uS, vUv - vec2(e, 0)).r, hz = texture(uS, vUv + vec2(0, e)).r - texture(uS, vUv - vec2(0, e)).r;
    vec3 nObj = normalize(vec3(-hx * uHVis / (2.0 * e * 2.0), 1.0, -hz * uHVis / (2.0 * e * 2.0)));
    vec3 n = normalize(mat3(uM) * nObj), v = normalize(uEye - vW), r = reflect(-v, n);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    float h = s.r * uHScale, vel = (s.r - s.g) * uVScale * uHScale, env2 = s.b * uHScale;
    vec3 L = uLightDir, hv = normalize(L + v);
    float spec = pow(max(dot(n, hv), 0.0), 240.0) * 6.0, diff = max(dot(n, L), 0.0);
    vec3 refl = env(r), col; float alpha = 1.0, emis = 0.0;
    // the Chromatic Engine paints every material except the scientific view and bare plate metal
    bool chr = uChroma == 1 && uMat != 8 && uMat != 9;
    cF = length(vUv * 2.0 - 1.0) * 0.7 + h * 0.15;   // flow: outward through the dish, riding the crests
    vec3 uTint_ = chr ? chroma(clamp(0.5 + h * 0.7, 0.0, 1.0), clamp(abs(vel) * 0.8 + env2 * 0.6, 0.0, 1.0), vec3(vUv.x * 2.0 - 1.0, h, vUv.y * 2.0 - 1.0), n, v) : uTint;
    // what lies under clear material: the dish floor with a faint grid, seen through the bent surface
    vec2 fuv = vUv * 2.0 - 1.0 + nObj.xz * 0.12;
    float grid = smoothstep(0.03, 0.0, abs(fract(fuv.x * 6.0) - 0.5) - 0.47) + smoothstep(0.03, 0.0, abs(fract(fuv.y * 6.0) - 0.5) - 0.47);
    vec3 under = uTint_ * 0.22 + vec3(0.015) + grid * 0.04 * uTint_;
    if (uMat == 0) {                       // clear water
      col = mix(under * (0.55 + 0.45 * diff), refl, fres * uRefl) + spec * uLightCol + pow(max(dot(n, hv), 0.0), 30.0) * 0.12 * uLightCol;
    } else if (uMat == 1) {                // mercury
      col = refl * (chr ? mix(vec3(0.78, 0.8, 0.84), uTint_, 0.75) : vec3(0.78, 0.8, 0.84)) * (0.55 + 0.45 * uRefl) + spec * uLightCol * 1.5;
    } else if (uMat == 2) {                // iridescent: thin film, its color set by thickness and viewing angle
      float th = 1.2 + h * 0.6 + env2 * 0.3, ct = max(dot(n, v), 0.0);
      vec3 film = chr ? cLut(th * (1.3 + ct) * 0.7) : 0.5 + 0.5 * cos(6.2832 * (th * (1.3 + ct) + vec3(0.0, 0.33, 0.67)));
      col = mix(under * 0.5, film * (0.4 + refl * 0.6), 0.55 + 0.45 * fres) + spec * uLightCol;
    } else if (uMat == 3) {                // bioluminescent: glows where the surface moves fastest
      emis = 0.5 * smoothstep(0.15, 0.8, abs(vel)) + 0.6 * smoothstep(0.1, 0.55, env2) + 0.3 * smoothstep(0.2, 0.7, h);
      col = vec3(0.01, 0.02, 0.04) + refl * fres * 0.4 * uRefl + uTint_ * emis * 1.6 * uEmis;
    } else if (uMat == 4) {                // liquid gold
      vec3 gc = chr ? uTint_ : vec3(1.0, 0.76, 0.33);
      col = refl * gc * (0.5 + 0.5 * uRefl) + spec * mix(vec3(1.0, 0.9, 0.6), gc, 0.4) * 1.4 + gc * 0.06 * diff;
    } else if (uMat == 5) {                // emissive geometry: glowing contours of equal height
      float c = abs(fract(h * 3.0 + 0.5) - 0.5), w = fwidth(h * 3.0);
      emis = smoothstep(w * 1.5, 0.0, c) + 0.15 * smoothstep(0.3, 1.2, abs(h));
      col = vec3(0.01) + refl * fres * 0.25 * uRefl + uTint_ * emis * 1.8 * uEmis;
    } else if (uMat == 6) {                // translucent crystal: faceted normals, strong sparkle
      vec3 fn = normalize(floor(nObj * 5.0 + 0.5) / 5.0), wn = normalize(mat3(uM) * fn), rr = reflect(-v, wn);
      float f2 = 0.08 + 0.92 * pow(1.0 - max(dot(wn, v), 0.0), 3.0);
      col = mix(under * 0.8 + uTint_ * 0.25, env(rr) * 1.2, f2 * uRefl) + pow(max(dot(wn, normalize(L + v)), 0.0), 80.0) * 3.0 * uLightCol;
      alpha = 0.92;
    } else if (uMat == 8) {                // scientific: height, velocity (pressure in linear theory) or amplitude
      float q = uQty == 0 ? h * 0.8 : uQty == 1 ? vel * 0.7 : env2 * 0.7;
      col = uQty == 2 ? viridis(q) : diverge(q);
      col *= 0.75 + 0.25 * diff;
      if (uContours == 1) { float c = abs(fract(q * 8.0) - 0.5), w = fwidth(q * 8.0); col = mix(col, vec3(0.05), smoothstep(w * 1.2, 0.0, c) * 0.6); }
    } else if (uMat == 10) {               // chromatic paint: the palette itself, lit, glowing where it moves
      emis = 0.35 * smoothstep(0.1, 0.8, abs(vel)) + 0.25 * smoothstep(0.2, 0.9, env2);
      col = uTint_ * (0.22 + 0.78 * diff) + refl * fres * 0.35 * uRefl + spec * uLightCol * 0.7 + uTint_ * emis * uEmis;
    } else {                                // plate (uMat 9): the metal under the sand
      col = mix(uTint_ * (0.35 + 0.65 * diff), refl * uTint_, 0.35 * uRefl) + spec * uLightCol * 0.6;
    }
    // localized geometry illumination: crests light up; it can follow the flicker separately from the room
    if (uLocal > 0.0) { float crest = smoothstep(0.3, 1.2, h); col += uTint_ * crest * uLocal * uLocalMul * 1.5; emis = max(emis, crest * uLocal); }
    col += col * emis * uGlow * 0.8 + uTint_ * emis * emis * uGlow * 0.6;
    alpha *= uAlpha * smoothstep(0.3, 0.7, mk);
    o = vec4(col * uLightMul, alpha);
  }`;

  // ---- points: luminous-particle liquid, plate sand, volume particles ----
  const PTS_VS = `#version 300 es
  uniform mat4 uVP, uM; uniform sampler2D uP; uniform int uW, uKind, uRes; uniform float uSize, uHVis, uBase, uView; uniform sampler2D uS, uMask;
  out float vA; out vec3 vC;
  uniform vec3 uTint, uEyeW;
  ${CymChroma.glsl(false)}
  void main() {
    vec3 p; vA = 1.0; vC = uTint; float cq = 0.5, ce = 0.5; vec3 cn = vec3(0.0, 1.0, 0.0);
    if (uKind == 0) {   // liquid surface as particles
      int i = gl_VertexID % (uRes + 1), j = gl_VertexID / (uRes + 1); vec2 uv = vec2(i, j) / float(uRes);
      vec4 s = texture(uS, uv); if (texture(uMask, uv).r < 0.5) { gl_Position = vec4(2, 2, 2, 1); return; }
      p = vec3(uv.x * 2.0 - 1.0, uBase + s.r * uHVis, uv.y * 2.0 - 1.0); vA = 0.35 + clamp(abs(s.r - s.g) * 20.0 + s.b * 0.4, 0.0, 1.2);
      cq = clamp(0.5 + s.r * uHVis * 6.0, 0.0, 1.0); ce = clamp(vA - 0.35, 0.0, 1.0); cF = length(p.xz) * 0.7 + s.r * uHVis * 2.0;
    } else if (uKind == 1) {   // sand grain
      vec4 q = texelFetch(uP, ivec2(gl_VertexID % uW, gl_VertexID / uW), 0);
      if (q.x < 0.0) { gl_Position = vec4(2, 2, 2, 1); return; }
      float hop = min(q.z, 1.5) * fract(sin(float(gl_VertexID) * 12.9898) * 43758.5);
      p = vec3(q.x * 2.0 - 1.0, uBase + 0.004 + hop * 0.02, q.y * 2.0 - 1.0); vA = 1.0;
      cq = clamp(length(p.xz), 0.0, 1.0); ce = clamp(q.z, 0.0, 1.0); cF = length(p.xz) * 0.7;
    } else {   // volume particle
      vec4 q = texelFetch(uP, ivec2(gl_VertexID % uW, gl_VertexID / uW), 0);
      p = q.xyz; vA = 0.3 + 0.5 * exp(-q.w * 2.0);   // dimmer each, so thousands overlapping keep their color
      vC = uTint; cq = exp(-q.w * 2.0); ce = 1.0 - cq; cn = mat3(uM) * p; cF = length(p) * 0.7;
    }
    vec4 w = uM * vec4(p, 1.0); gl_Position = uVP * w;
    if (uChroma == 1) vC = chroma(cq, ce, p, cn, uEyeW - w.xyz);
    if (uSpark == 1) {   // frequency lights: liquid and sand by distance from the center (low in the middle), volume by radius
      float fo = uKind == 2 ? length(p) / 1.5 : length(p.xz) / 1.35;
      float sl = spark(sparkF(fo, gl_VertexID)); vC *= sl * 1.5; vA *= smoothstep(0.0, 0.08, sl);
    }
    gl_PointSize = clamp(uSize * uView / max(gl_Position.w, 0.02), 1.0, 48.0);
  }`;
  const PTS_FS = `#version 300 es
  precision highp float; in float vA; in vec3 vC; out vec4 o; uniform float uGlow, uLightMul; uniform int uSoft;
  void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard;
    float a = uSoft == 1 ? exp(-r * 3.0) : 1.0 - smoothstep(0.6, 1.0, r);
    o = vec4(vC * vA * (1.0 + uGlow) * uLightMul, a * min(1.0, vA)); }`;

  // ---- container (dish walls and floor, plate edge) ----
  const SOLID_VS = `#version 300 es
  layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN;
  uniform mat4 uVP, uM; out vec3 vW, vN;
  void main() { vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; vN = mat3(uM) * aN; gl_Position = uVP * w; }`;
  const SOLID_FS = `#version 300 es
  precision highp float; in vec3 vW, vN; out vec4 o; uniform vec3 uEye, uCol; uniform float uA, uRefl; ${ENV}
  void main() { vec3 n = normalize(vN), v = normalize(uEye - vW); if (dot(n, v) < 0.0) n = -n;
    float f = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 c = uCol * (0.25 + 0.75 * max(dot(n, uLightDir), 0.0)) + env(reflect(-v, n)) * f * uRefl;
    o = vec4(c * uLightMul, mix(uA, 1.0, f * 0.6)); }`;
  const LINE_VS = `#version 300 es
  layout(location = 0) in vec3 aP; uniform mat4 uVP, uM; void main() { gl_Position = uVP * uM * vec4(aP, 1.0); }`;
  const LINE_FS = `#version 300 es
  precision highp float; out vec4 o; uniform vec4 uCol; uniform float uLightMul; void main() { o = vec4(uCol.rgb * uLightMul, uCol.a); }`;

  // ---- volume: ray-marched isosurfaces / glowing fog, and contour slices ----
  const VOL_VS = `#version 300 es
  layout(location = 0) in vec3 aP; uniform mat4 uVP, uM; out vec3 vO;
  void main() { vO = aP; gl_Position = uVP * uM * vec4(aP, 1.0); }`;
  const VOL_FS = `#version 300 es
  precision highp float; in vec3 vO; out vec4 o;
  uniform vec3 uEyeO; uniform int uSteps, uShape, uVis, uQty; uniform float uIso, uLightMul, uAlpha, uGlow; uniform vec3 uTint, uTint2;
  ${CymSim.FIELD_TEX}
  ${CymChroma.glsl(true)}
  bool inside(vec3 p) { return uShape == 1 || uShape == 3 ? dot(p, p) <= 1.0 : uShape == 2 ? dot(p.xz, p.xz) <= 1.0 && abs(p.y) <= 1.0 : all(lessThanEqual(abs(p), vec3(1.0))); }
  float m0(float a, float b) { return 0.5 * (a + b); }
  float fv(vec3 q) { vec2 f = field(q); return uQty == 1 ? sqrt(f.y) : f.x; }
  vec2 box(vec3 ro, vec3 rd) { vec3 m = 1.0 / rd, n = -m * ro, k = abs(m); vec3 t1 = n - k, t2 = n + k; return vec2(max(max(t1.x, t1.y), t1.z), min(min(t2.x, t2.y), t2.z)); }
  void main() {
    vec3 ro = uEyeO, rd = normalize(vO - uEyeO);
    vec2 t = box(ro, rd); float t0 = max(t.x, 0.0), t1 = t.y; if (t1 <= t0) discard;
    float dt = (t1 - t0) / float(uSteps), tt = t0 + dt * 0.5;
    vec4 acc = vec4(0);
    float prev = 0.0; bool first = true;
    for (int i = 0; i < 96; i++) {
      if (i >= uSteps || acc.a > 0.96) break;
      vec3 p = ro + rd * tt;
      if (inside(p)) {
        vec2 f = field(p);
        if (uQty == 1) f.x = sqrt(f.y);   // sound intensity: the steady time-averaged strength (always positive)
        if (uVis == 1) {   // isosurfaces: of moving pressure at +iso (warm) and -iso (cool), or of intensity
          float s = f.x;
          bool cp = sign(prev - uIso) != sign(s - uIso), cn = sign(prev + uIso) != sign(s + uIso);
          if (!first && (cp || cn)) {
            // refine where the surface is with a few bisection steps: crisp surfaces from few march steps
            float lv = cp ? uIso : -uIso, a0 = tt - dt, a1 = tt, sa = prev - lv;
            for (int k = 0; k < 4; k++) { vec2 fm = field(ro + rd * m0(a0, a1)); float m = m0(a0, a1), sm = (uQty == 1 ? sqrt(fm.y) : fm.x) - lv; if (sign(sm) == sign(sa)) { a0 = m; sa = sm; } else a1 = m; }
            vec3 q = ro + rd * (0.5 * (a0 + a1)); float e = 0.04, fq = fv(q);
            vec3 g = vec3(fv(q + vec3(e,0,0)) - fq, fv(q + vec3(0,e,0)) - fq, fv(q + vec3(0,0,e)) - fq);
            vec3 n = normalize(g + 1e-6); float l = 0.35 + 0.65 * abs(dot(n, normalize(vec3(0.4, 0.8, 0.3)))), rim = pow(1.0 - abs(dot(n, rd)), 2.0);
            cF = length(q) * 0.7;
            vec3 bc = uChroma == 1 ? chroma(uQty == 1 ? length(q) * 0.85 : lv > 0.0 ? 0.85 : 0.2, uIso, q, n, -rd) : (uQty == 1 ? mix(uTint2, uTint, 0.6) : lv > 0.0 ? uTint : uTint2);
            vec3 c = bc * l + rim * 0.5;
            float a = uAlpha * (0.45 + 0.4 * rim);
            acc.rgb += (1.0 - acc.a) * c * a; acc.a += (1.0 - acc.a) * a;
          }
          prev = s; first = false;
        } else {           // glowing fog: brightness from the time-averaged pressure (where the sound is strongest)
          float d = f.y / (0.25 + f.y), dd = d * d;                  // 0..1: quiet regions stay clear
          cF = length(p) * 0.7;
          vec3 c = uChroma == 1 ? chroma(uQty == 1 ? d : clamp(f.x * 0.5 + 0.5, 0.0, 1.0), d, p, vec3(0.0), -rd) : uQty == 1 ? mix(uTint2, uTint, d) : mix(uTint2, uTint, clamp(f.x * 0.5 + 0.5, 0.0, 1.0));
          float a = 1.0 - exp(-dd * dt * 2.2 * uAlpha);
          acc.rgb += (1.0 - acc.a) * c * a * (0.8 + uGlow * 0.6); acc.a += (1.0 - acc.a) * a * 0.85;
        }
      } else first = true;
      tt += dt;
    }
    if (acc.a < 0.003) discard;
    o = vec4(acc.rgb * uLightMul, acc.a);
  }`;
  const SLICE_FS = `#version 300 es
  precision highp float; in vec3 vO; out vec4 o;
  uniform int uShape; uniform float uLightMul, uAlpha; uniform vec3 uTint, uTint2;
  ${CymSim.FIELD_TEX}
  ${CymChroma.glsl(true)}
  bool inside(vec3 p) { return uShape == 1 || uShape == 3 ? dot(p, p) <= 1.0 : uShape == 2 ? dot(p.xz, p.xz) <= 1.0 && abs(p.y) <= 1.0 : all(lessThanEqual(abs(p), vec3(1.0))); }
  void main() {
    if (!inside(vO)) discard;
    vec2 f = field(vO); float q = f.x * 3.0;
    float c = abs(fract(q + 0.5) - 0.5), w = fwidth(q);
    float line = smoothstep(w * 1.5, 0.0, c), node = smoothstep(0.08, 0.0, sqrt(f.y)) ;   // nodes: where it never moves
    cF = length(vO) * 0.7;
    vec3 col = (uChroma == 1 ? chroma(clamp(f.x * 0.5 + 0.5, 0.0, 1.0), sqrt(f.y), vO, vec3(0.0), vec3(0.0)) : mix(uTint2, uTint, clamp(f.x * 0.5 + 0.5, 0.0, 1.0))) * (0.15 + line) + vec3(1.0) * node * 0.6;
    o = vec4(col * uLightMul, (0.12 + line * 0.75 + node * 0.4) * uAlpha);
  }`;

  // ---- composite: the half-resolution volume pass, scaled up over the scene (premultiplied alpha) ----
  const COMP_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; void main() { o = texture(uT, vUv); }`;
  // ---- HUD: a small canvas panel (VR wrist panel) ----
  const HUD_VS = `#version 300 es
  layout(location = 0) in vec3 aP; uniform mat4 uVP, uM; out vec2 vUv; void main() { vUv = aP.xy * 0.5 + 0.5; gl_Position = uVP * uM * vec4(aP, 1.0); }`;
  const HUD_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; void main() { vec4 c = texture(uT, vec2(vUv.x, 1.0 - vUv.y)); if (c.a < 0.02) discard; o = c; }`;

  // ---------- geometry ----------
  function outline(shape, sides, n) {   // container outline at radius 0.96 (same as the simulation mask)
    const R = 0.96, pts = [];
    if (shape === 'circle') { for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push([Math.cos(a) * R, Math.sin(a) * R]); } return pts; }
    const k = { square: 4, triangle: 3, hexagon: 6, polygon: Math.max(3, sides | 0) }[shape] || 4;
    const rot = shape === 'square' ? Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : shape === 'hexagon' ? 0 : -Math.PI / 2;
    for (let i = 0; i < k; i++) { const a = rot + i * TAU / k; pts.push([Math.cos(a) * R, Math.sin(a) * R]); }
    return pts;
  }
  // Dish: floor, inner and outer walls, rim. Plate: a thin slab. Returns interleaved position/normal triangles.
  function containerMesh(shape, sides, kind) {
    const pts = outline(shape, sides, 128), v = [];
    const tri = (a, b, c, n) => v.push(...a, ...n, ...b, ...n, ...c, ...n);
    const top = kind === 'plate' ? 0 : 0.12, bot = kind === 'plate' ? -0.03 : -0.22, out = kind === 'plate' ? 1.0 : 1.05;
    const N = pts.length;
    for (let i = 0; i < N; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % N];
      const nx = (z1 - z0), nz = -(x1 - x0), nl = Math.hypot(nx, nz), n = [nx / nl, 0, nz / nl];
      const ni = n.map(c => -c);
      const o0 = [x0 * out, z0 * out], o1 = [x1 * out, z1 * out];
      if (kind !== 'plate') {
        tri([x0, bot, z0], [x1, bot, z1], [x1, top, z1], ni); tri([x0, bot, z0], [x1, top, z1], [x0, top, z0], ni);           // inner wall
        tri([0, bot, 0], [x1, bot, z1], [x0, bot, z0], [0, 1, 0]);                                                           // floor
        tri([o0[0], top, o0[1]], [x1, top, z1], [o1[0], top, o1[1]], [0, 1, 0]); tri([o0[0], top, o0[1]], [x0, top, z0], [x1, top, z1], [0, 1, 0]);   // rim
      }
      tri([o0[0], bot - 0.02, o0[1]], [o1[0], top, o1[1]], [o1[0], bot - 0.02, o1[1]], n); tri([o0[0], bot - 0.02, o0[1]], [o0[0], top, o0[1]], [o1[0], top, o1[1]], n);   // outer wall / edge
      tri([0, bot - 0.02, 0], [o0[0], bot - 0.02, o0[1]], [o1[0], bot - 0.02, o1[1]], [0, -1, 0]);
    }
    return new Float32Array(v);
  }
  function volumeLines(shape) {
    const v = [], seg = (a, b) => v.push(...a, ...b), ring = (f, n = 96) => { for (let i = 0; i < n; i++) seg(f(i / n * TAU), f((i + 1) / n * TAU)); };
    if (shape === 'cube') { const c = [-1, 1]; for (const a of c) for (const b of c) { seg([-1, a, b], [1, a, b]); seg([a, -1, b], [a, 1, b]); seg([a, b, -1], [a, b, 1]); } }
    else if (shape === 'cylinder') { ring(t => [Math.cos(t), 1, Math.sin(t)]); ring(t => [Math.cos(t), -1, Math.sin(t)]); for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; seg([Math.cos(t), -1, Math.sin(t)], [Math.cos(t), 1, Math.sin(t)]); } }
    else { ring(t => [Math.cos(t), 0, Math.sin(t)]); ring(t => [Math.cos(t), Math.sin(t), 0]); ring(t => [0, Math.cos(t), Math.sin(t)]); }
    return new Float32Array(v);
  }
  const CUBE = new Float32Array([-1,-1,-1, 1,-1,-1, 1,1,-1, -1,-1,-1, 1,1,-1, -1,1,-1,  -1,-1,1, 1,1,1, 1,-1,1, -1,-1,1, -1,1,1, 1,1,1,
    -1,-1,-1, -1,1,1, -1,-1,1, -1,-1,-1, -1,1,-1, -1,1,1,  1,-1,-1, 1,-1,1, 1,1,1, 1,-1,-1, 1,1,1, 1,1,-1,
    -1,-1,-1, -1,-1,1, 1,-1,1, -1,-1,-1, 1,-1,1, 1,-1,-1,  -1,1,-1, 1,1,1, -1,1,1, -1,1,-1, 1,1,-1, 1,1,1]);
  const SLICES = new Float32Array([-1,0,-1, 1,0,-1, 1,0,1, -1,0,-1, 1,0,1, -1,0,1,  0,-1,-1, 0,1,-1, 0,1,1, 0,-1,-1, 0,1,1, 0,-1,1,  -1,-1,0, 1,-1,0, 1,1,0, -1,-1,0, 1,1,0, -1,1,0]);

  class Renderer {
    constructor(gl) {
      this.gl = gl;
      this.p = {
        bg: program(gl, BG_VS, BG_FS), surf: program(gl, SURF_VS, SURF_FS), pts: program(gl, PTS_VS, PTS_FS),
        solid: program(gl, SOLID_VS, SOLID_FS), line: program(gl, LINE_VS, LINE_FS), hud: program(gl, HUD_VS, HUD_FS), comp: program(gl, CymGL.FULL_VS, COMP_FS)
      };
      this.volProg = null;   // compiled on first use (volume shaders are the heaviest)
      this.empty = gl.createVertexArray();
      this.gridRes = 0; this.gridIdx = null; this.gridVao = gl.createVertexArray();
      this.cont = this.buf(null); this.lines = this.buf(null, 3); this.cube = this.buf(CUBE, 3); this.slices = this.buf(SLICES, 3);
      this.hudQuad = this.buf(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,-1,0, 1,1,0, -1,1,0]), 3);
      this.dyn = this.buf(new Float32Array(64), 3);
      this.contKey = ''; this.lineKey = '';
    }
    get vol() {
      if (!this.volProg) { const gl = this.gl; this.volProg = { march: program(gl, VOL_VS, VOL_FS), slice: program(gl, VOL_VS, SLICE_FS) }; }
      return this.volProg;
    }
    buf(data, stride) {   // a VAO with position (and normal when stride is 6)
      const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const s = (stride || 6) * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, s, 0);
      if (!stride || stride === 6) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, s, 12); }
      gl.bindVertexArray(null);
      return { vao, b, n: data ? data.length / ((stride || 6)) : 0 };
    }
    setData(o, data, stride) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); o.n = data.length / (stride || 6); }
    gridMesh(res) {
      if (res === this.gridRes) return;
      const gl = this.gl, idx = new Uint32Array(res * res * 6); let k = 0;
      for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const a = j * (res + 1) + i, b = a + 1, c = a + res + 1, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
      gl.bindVertexArray(this.gridVao);
      if (!this.gridIdx) this.gridIdx = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gridIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null); this.gridRes = res;
    }
    envUniforms(u, V) {
      const gl = this.gl;
      gl.uniform3fv(u.uBg0, V.bg0); gl.uniform3fv(u.uBg1, V.bg1); gl.uniform3fv(u.uLightDir, V.lightDir); gl.uniform3fv(u.uLightCol, V.lightCol);
      if (u.uLightMul) gl.uniform1f(u.uLightMul, V.lightMul); if (u.uStars) gl.uniform1f(u.uStars, V.stars);
    }
    // Draw one view. V: frame description from the lab (matrices, settings, simulation textures).
    draw(view, V) {
      const gl = this.gl, P = this.p, Mm = V.model, VP = M.mul(view.proj, view.view);
      const eye = view.eye; CymChroma.eye = eye;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
      // background
      gl.depthMask(false); gl.bindVertexArray(this.empty); gl.useProgram(P.bg.p);
      gl.uniformMatrix4fv(P.bg.u.uInvVP, false, M.inv(VP)); this.envUniforms(P.bg.u, V);
      gl.uniform1i(P.bg.u.uPat, V.bgPat); gl.uniform1f(P.bg.u.uPatT, V.patT); gl.uniform1f(P.bg.u.uPatAmt, V.patAmt);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
      const env = V.env;
      if (V.visObj) { V.visObj.draw(this, view, VP, V, V.visP); }
      else if (env === 'liquid' || env === 'plate') {
        // container
        const ck = env + V.shape + V.sides;
        if (ck !== this.contKey) { this.setData(this.cont, containerMesh(V.shape, V.sides, env === 'plate' ? 'plate' : 'dish')); this.contKey = ck; }
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(P.solid.p); gl.uniformMatrix4fv(P.solid.u.uVP, false, VP); gl.uniformMatrix4fv(P.solid.u.uM, false, Mm);
        gl.uniform3fv(P.solid.u.uEye, eye); this.envUniforms(P.solid.u, V);
        gl.uniform3fv(P.solid.u.uCol, env === 'plate' ? V.plateCol : [0.08, 0.09, 0.11]); gl.uniform1f(P.solid.u.uA, env === 'plate' ? 1 : 0.55); gl.uniform1f(P.solid.u.uRefl, 0.8);
        gl.bindVertexArray(this.cont.vao); gl.drawArrays(gl.TRIANGLES, 0, this.cont.n);
        // surface
        this.gridMesh(V.meshRes);
        const S = V.grid.display;
        if (V.maskTex) { gl.bindTexture(gl.TEXTURE_2D, V.maskTex); }
        if (env === 'liquid' && V.mat === 7) {   // luminous particles
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
          gl.useProgram(P.pts.p); const u = P.pts.u; CymChroma.bind(gl, u);
          gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform1i(u.uKind, 0); gl.uniform1i(u.uRes, V.meshRes);
          gl.uniform1f(u.uHVis, V.hVis); gl.uniform1f(u.uBase, 0); gl.uniform1f(u.uSize, 0.0035 * V.scale * 2); gl.uniform1f(u.uView, view.pxScale);
          gl.uniform3fv(u.uTint, V.tint); gl.uniform1f(u.uGlow, V.glow); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1i(u.uSoft, 1);
          CymGL.bindTex(gl, 0, S.t); CymGL.bindTex(gl, 1, V.grid.mask); gl.uniform1i(u.uS, 0); gl.uniform1i(u.uMask, 1);
          gl.bindVertexArray(this.empty); gl.drawArrays(gl.POINTS, 0, (V.meshRes + 1) ** 2);
          gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        } else {
          gl.useProgram(P.surf.p); const u = P.surf.u; CymChroma.bind(gl, u);
          gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform3fv(u.uEye, eye); this.envUniforms(u, V);
          gl.uniform1i(u.uRes, V.meshRes); gl.uniform1f(u.uHVis, V.hVis); gl.uniform1f(u.uBase, env === 'plate' ? 0.001 : 0);
          gl.uniform1f(u.uVScale, V.vScale); gl.uniform1f(u.uHScale, V.hScale); gl.uniform1f(u.uAlpha, V.alpha); gl.uniform1f(u.uRefl, V.refl);
          gl.uniform1f(u.uEmis, V.emis); gl.uniform1f(u.uGlow, V.glow); gl.uniform3fv(u.uTint, V.tint);
          gl.uniform1i(u.uMat, env === 'plate' && V.mat !== 8 ? 9 : V.mat); gl.uniform1i(u.uQty, V.qty); gl.uniform1i(u.uContours, V.contours ? 1 : 0);
          gl.uniform1f(u.uLocal, V.local); gl.uniform1f(u.uLocalMul, V.localMul);
          CymGL.bindTex(gl, 0, S.t); CymGL.bindTex(gl, 1, V.maskTex || V.grid.mask); gl.uniform1i(u.uS, 0); gl.uniform1i(u.uMask, 1);
          gl.bindVertexArray(this.gridVao); gl.drawElements(gl.TRIANGLES, V.meshRes * V.meshRes * 6, gl.UNSIGNED_INT, 0);
        }
        if (env === 'plate' && V.sand) {   // sand grains
          gl.useProgram(P.pts.p); const u = P.pts.u; CymChroma.bind(gl, u);
          gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform1i(u.uKind, 1); gl.uniform1i(u.uW, V.sand.W);
          gl.uniform1f(u.uBase, 0.001); gl.uniform1f(u.uSize, 0.0016 * V.scale * 2 * V.grain); gl.uniform1f(u.uView, view.pxScale);
          gl.uniform3fv(u.uTint, V.sandCol); gl.uniform1f(u.uGlow, V.mat === 3 || V.mat === 5 ? V.glow : 0); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1i(u.uSoft, 0);
          CymGL.bindTex(gl, 2, V.sand.tex.t); gl.uniform1i(u.uP, 2);
          gl.bindVertexArray(this.empty); gl.drawArrays(gl.POINTS, 0, V.sand.count);
        }
      } else if (env === 'volume' && V.field) {
        const lk = V.vshape; if (lk !== this.lineKey) { this.setData(this.lines, volumeLines(V.vshape), 3); this.lineKey = lk; }
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (V.vshape !== 'free') {
          gl.useProgram(P.line.p); gl.uniformMatrix4fv(P.line.u.uVP, false, VP); gl.uniformMatrix4fv(P.line.u.uM, false, Mm);
          gl.uniform4fv(P.line.u.uCol, [V.tint[0] * 0.5 + 0.2, V.tint[1] * 0.5 + 0.2, V.tint[2] * 0.5 + 0.2, 0.5]); gl.uniform1f(P.line.u.uLightMul, V.lightMul);
          gl.bindVertexArray(this.lines.vao); gl.drawArrays(gl.LINES, 0, this.lines.n);
        }
        const shapeI = { cube: 0, sphere: 1, cylinder: 2, free: 3 }[V.vshape];
        if (V.vis === 'particles') {
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
          gl.useProgram(P.pts.p); const u = P.pts.u; CymChroma.bind(gl, u);
          gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform1i(u.uKind, 2); gl.uniform1i(u.uW, V.vparts.W);
          gl.uniform1f(u.uSize, 0.008 * V.scale * 2); gl.uniform1f(u.uView, view.pxScale); gl.uniform3fv(u.uTint, V.tint);
          gl.uniform1f(u.uGlow, V.glow); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1i(u.uSoft, 1);
          CymGL.bindTex(gl, 2, V.vparts.tex.t); gl.uniform1i(u.uP, 2);
          gl.bindVertexArray(this.empty); gl.drawArrays(gl.POINTS, 0, V.vparts.count);
          gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        } else if (V.vis === 'wire') {
          const pr = this.vol.slice; gl.useProgram(pr.p); const u = pr.u; gl.depthMask(false); CymChroma.bind(gl, u);
          gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform1i(u.uShape, shapeI);
          gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uAlpha, V.alpha); gl.uniform3fv(u.uTint, V.tint); gl.uniform3fv(u.uTint2, V.tint2);
          CymSim.fieldUniforms(gl, u, V.field, V.cph, 3, V.vgain);
          gl.bindVertexArray(this.slices.vao); gl.drawArrays(gl.TRIANGLES, 0, 18); gl.depthMask(true);
        } else {
          // Ray marching is the heaviest thing the lab draws, so it runs at a reduced resolution in its own buffer
          // and is scaled up over the scene: a quarter of the pixels at half scale.
          const vp = gl.getParameter(gl.VIEWPORT), fbo = gl.getParameter(gl.FRAMEBUFFER_BINDING), sc = V.volScale || 0.5;
          const lw = Math.max(8, Math.ceil(vp[2] * sc)), lh = Math.max(8, Math.ceil(vp[3] * sc));
          if (!this.low || this.low.w !== lw || this.low.h !== lh) { if (this.low) CymGL.free(gl, this.low); this.low = CymGL.target(gl, lw, lh, 'rgba8', null, gl.LINEAR); }
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.low.fb); gl.viewport(0, 0, lw, lh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
          const pr = this.vol.march; gl.useProgram(pr.p); const u = pr.u; CymChroma.bind(gl, u);
          gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);   // draw the far faces so it still works from inside the volume
          gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm);
          gl.uniform3fv(u.uEyeO, M.xf(M.inv(Mm), eye)); gl.uniform1i(u.uSteps, V.steps); gl.uniform1i(u.uShape, shapeI); gl.uniform1i(u.uVis, V.vis === 'iso' ? 1 : 2); gl.uniform1i(u.uQty, V.vqty === 'moving' ? 0 : 1);
          gl.uniform1f(u.uIso, V.iso); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uAlpha, V.alpha); gl.uniform1f(u.uGlow, V.glow);
          gl.uniform3fv(u.uTint, V.tint); gl.uniform3fv(u.uTint2, V.tint2);
          CymSim.fieldUniforms(gl, u, V.field, V.cph, 3, V.vgain);
          gl.bindVertexArray(this.cube.vao); gl.drawArrays(gl.TRIANGLES, 0, 36);
          gl.disable(gl.CULL_FACE);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(vp[0], vp[1], vp[2], vp[3]);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
          gl.useProgram(P.comp.p); CymGL.bindTex(gl, 0, this.low.t); gl.uniform1i(P.comp.u.uT, 0);
          gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
      }
      // controllers and HUD (VR)
      if (V.rays && V.rays.length) {
        const d = []; V.rays.forEach(r => d.push(...r[0], ...r[1]));
        this.setData(this.dyn, new Float32Array(d), 3);
        gl.useProgram(P.line.p); gl.uniformMatrix4fv(P.line.u.uVP, false, VP); gl.uniformMatrix4fv(P.line.u.uM, false, M.ident());
        gl.uniform4fv(P.line.u.uCol, [0.8, 0.85, 1.0, 0.55]); gl.uniform1f(P.line.u.uLightMul, 1);
        gl.bindVertexArray(this.dyn.vao); gl.drawArrays(gl.LINES, 0, this.dyn.n);
      }
      if (V.hud) {
        gl.useProgram(P.hud.p); gl.uniformMatrix4fv(P.hud.u.uVP, false, VP); gl.uniformMatrix4fv(P.hud.u.uM, false, V.hud.m);
        CymGL.bindTex(gl, 0, V.hud.tex); gl.uniform1i(P.hud.u.uT, 0);
        gl.bindVertexArray(this.hudQuad.vao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      gl.disable(gl.BLEND); gl.bindVertexArray(null);
    }
  }
  return { Renderer };
})();
