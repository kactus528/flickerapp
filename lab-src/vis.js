// ================= Cymatic Laboratory: music visuals =================
// Living Geometry (reaction-diffusion), Liquid Light (fluid with dye), Kaleidoscope (a mirror view of the 2D ones),
// Oscilloscope (3D Lissajous with trails), Particles (magnetic fields or a flock), Strange Attractors and Vector
// Dreamscape. Every one takes the same audio features F each frame:
//   F.e[0..3] band energies (bass, low mids, mids, highs) 0..1, F.level, F.punch, F.beat, F.hue, F.tdL/F.tdR waveforms,
//   F.spec (64 log bins), F.t seconds.
// Nothing here rotates on its own or moves the viewer unless a setting asks for it.
const CymVis = (() => {
  const { program, FULL_VS, target, free, bindTex, M } = CymGL;
  const TAU = Math.PI * 2;
  const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const fmt = () => CymSim.fmt === 'rgba32f' ? 'rgba32f' : 'rgba16f';

  // ---------- shared: the round window that shows 2D visuals (and the kaleidoscope) ----------
  const WIN_VS = `#version 300 es
  layout(location = 0) in vec3 aP; uniform mat4 uVP, uM; out vec2 vP;
  void main() { vP = aP.xy * 1.06; gl_Position = uVP * uM * vec4(aP.xy * 1.06, 0.0, 1.0); }`;
  const WIN_FS = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform sampler2D uT; uniform int uKind, uKal, uMirror, uRec; uniform float uN, uRot, uZoom, uLightMul, uGlow, uSrcScale;
  uniform vec2 uOff; uniform vec3 uC0, uC1, uC2, uRim;
  ${CymChroma.glsl(true)}
  vec2 kal(vec2 p) {
    float r = length(p), a = atan(p.y, p.x) + uRot, seg = 6.2831853 / uN;
    a = mod(a, seg); if (uMirror == 1) a = abs(a - seg * 0.5);
    if (uRec == 1) { float k = 2.4; r = pow(k, fract(log(max(r, 1e-4)) / log(k) + uZoom)) / k; }   // nested copies, endlessly
    return vec2(cos(a), sin(a)) * r;
  }
  vec3 pal(float v) { return v < 0.5 ? mix(uC0, uC1, v * 2.0) : mix(uC1, uC2, v * 2.0 - 1.0); }
  void main() {
    float r = length(vP);
    if (r > 1.06) discard;
    if (r > 1.0) { o = vec4(uRim * (0.6 + 0.4 * smoothstep(1.06, 1.0, r)) * uLightMul, 1.0); return; }   // the window's rim
    vec2 p = vP;
    if (uKal == 1) p = kal(p);
    vec2 uv = p * 0.5 * uSrcScale + 0.5 + uOff;
    vec2 tx = 1.0 / vec2(textureSize(uT, 0));
    vec3 col;
    if (uKind == 0) {   // reaction-diffusion: color by concentration, embossed by its slope
      float v = texture(uT, uv).g, vx = texture(uT, uv + vec2(tx.x, 0)).g - texture(uT, uv - vec2(tx.x, 0)).g, vy = texture(uT, uv + vec2(0, tx.y)).g - texture(uT, uv - vec2(0, tx.y)).g;
      vec3 n = normalize(vec3(-vx * 6.0, -vy * 6.0, 1.0)); float l = 0.55 + 0.45 * dot(n, normalize(vec3(-0.4, 0.5, 0.75)));
      float t = smoothstep(0.05, 0.42, v);
      cF = length(p) * 0.6 + t * 0.25;   // flow: outward through the window, bending around the cells
      vec3 pc = uChroma == 1 ? chroma(t, clamp(length(vec2(vx, vy)) * 8.0, 0.0, 1.0), vec3(p.x, t * 2.0 - 1.0, p.y), n, vec3(0.0, 0.0, 1.0)) * (uCFlow == 1 ? smoothstep(0.02, 0.3, t) : smoothstep(0.0, 0.25, t + 0.08)) : pal(t);
      col = pc * l + pow(max(dot(n, normalize(vec3(-0.3, 0.4, 1.0))), 0.0), 40.0) * 0.35 * t;
      col += pc * t * t * uGlow;
    } else {            // dye (liquid light) or phosphor trace: saturating color, bright where colors meet
      vec3 d = texture(uT, uv).rgb;
      float lx = dot(texture(uT, uv + vec2(tx.x, 0)).rgb - texture(uT, uv - vec2(tx.x, 0)).rgb, vec3(0.33)), ly = dot(texture(uT, uv + vec2(0, tx.y)).rgb - texture(uT, uv - vec2(0, tx.y)).rgb, vec3(0.33));
      col = 1.0 - exp(-d * 1.8);
      if (uChroma == 1 && (uCMap != 0 || uCFlow == 1)) {   // recolor the ink by the chosen mapping, keeping its brightness
        float lum = max(col.r, max(col.g, col.b)); cF = length(p) * 0.6 + lum * 0.3;
        col = chroma(lum, clamp(length(vec2(lx, ly)) * 4.0, 0.0, 1.0), vec3(p.x, lum * 2.0 - 1.0, p.y), vec3(-lx * 4.0, -ly * 4.0, 1.0), vec3(0.0, 0.0, 1.0)) * lum;
      }
      col += vec3(1.0) * smoothstep(0.08, 0.5, length(vec2(lx, ly))) * 0.25 * (1.0 + uGlow);
    }
    col *= smoothstep(1.0, 0.985, r);
    o = vec4(col * uLightMul, 1.0);
  }`;
  let winProg = null, winVao = null;
  function drawWindow(gl, VP, Mm, tex, kind, V, kal) {
    if (!winProg) {
      winProg = program(gl, WIN_VS, WIN_FS); winVao = gl.createVertexArray(); const b = gl.createBuffer();
      gl.bindVertexArray(winVao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null);
    }
    const u = winProg.u; gl.useProgram(winProg.p); gl.disable(gl.BLEND); CymChroma.bind(gl, u);
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm);
    bindTex(gl, 0, tex); gl.uniform1i(u.uT, 0); gl.uniform1i(u.uKind, kind);
    gl.uniform1i(u.uKal, kal ? 1 : 0); gl.uniform1f(u.uN, kal ? kal.n : 6); gl.uniform1f(u.uRot, kal ? kal.rot : 0); gl.uniform1i(u.uMirror, kal && kal.mirror ? 1 : 0);
    gl.uniform1i(u.uRec, kal && kal.rec ? 1 : 0); gl.uniform1f(u.uZoom, kal ? kal.zoom : 0); gl.uniform1f(u.uSrcScale, kal ? kal.scale : 1); gl.uniform2fv(u.uOff, kal ? kal.off : [0, 0]);
    gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uGlow, V.glow);
    gl.uniform3fv(u.uC0, V.pal[0]); gl.uniform3fv(u.uC1, V.pal[1]); gl.uniform3fv(u.uC2, V.pal[2]); gl.uniform3fv(u.uRim, [0.09, 0.1, 0.13]);
    gl.bindVertexArray(winVao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null);
  }

  // ---------- Living Geometry: Gray-Scott reaction-diffusion ----------
  const RD_FS = `#version 300 es
  precision highp float; uniform sampler2D uS; uniform float uF, uK, uVar; uniform vec4 uSeed[4]; uniform int uNs; out vec4 o;
  vec2 T(ivec2 q, ivec2 n) { return texelFetch(uS, (q + n) % n, 0).rg; }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy), n = textureSize(uS, 0);
    vec2 c = T(p, n);
    vec2 L = -c + 0.2 * (T(p + ivec2(1, 0), n) + T(p - ivec2(1, 0), n) + T(p + ivec2(0, 1), n) + T(p - ivec2(0, 1), n))
      + 0.05 * (T(p + ivec2(1, 1), n) + T(p + ivec2(-1, 1), n) + T(p + ivec2(1, -1), n) + T(p + ivec2(-1, -1), n));
    vec2 uv = (vec2(p) + 0.5) / vec2(n);
    float k = uK + uVar * 0.0025 * sin(uv.x * 6.2832) * cos(uv.y * 6.2832);   // a little variety across the window
    float r = c.r * c.g * c.g;
    vec2 nc = clamp(c + vec2(1.0 * L.r - r + uF * (1.0 - c.r), 0.5 * L.g + r - (uF + k) * c.g), 0.0, 1.0);
    for (int i = 0; i < 4; i++) { if (i >= uNs) break; vec2 d = uv - uSeed[i].xy; d -= round(d); if (length(d) < uSeed[i].z) nc.g = max(nc.g, uSeed[i].w); }
    o = vec4(nc, 0.0, 1.0);
  }`;
  const RD_PATTERNS = { coral: [0.0545, 0.062], mitosis: [0.0367, 0.0649], worms: [0.078, 0.061], spots: [0.03, 0.062], maze: [0.029, 0.057], waves: [0.014, 0.045] };
  // ---------- the Musical Intelligence Engine, as each visual uses it ----------
  // Everything reads 0 / the default when the engine isn't listening, so visuals behave as before without it.
  const MX = {
    amt: (F, k) => F.mind ? (F.mindMaps?.[k] ?? 1) : 0,
    echo: F => F.mind && F.mind.ev.echo ? Math.pow(0.62, F.mind.ev.echo.gen) * MX.amt(F, 'echo') : 0,          // gain of a fainter copy
    tau: (F, kind, def, mul, lo, hi) => { const d = F.mind && MX.amt(F, 'envelopes') > 0 && CymMind.S.decay[kind]; return d ? Math.max(lo, Math.min(hi, d * mul)) : def; },   // as long as this track's sounds ring
    tension: F => F.mind ? F.mind.tension * MX.amt(F, 'tension') : 0,
    resolve: F => !!(F.mind && F.mind.ev.resolve && MX.amt(F, 'tension') > 0),
    contour: F => F.mind ? F.mind.contour * MX.amt(F, 'contour') : 0,
    pad: F => F.mind ? F.mind.pad * MX.amt(F, 'pads') : 0,
    call: F => F.mind ? F.mind.roleA * MX.amt(F, 'call') : 0,
    resp: F => F.mind ? F.mind.roleB * MX.amt(F, 'call') : 0,
    note: F => F.mind ? F.mind.ev.note : null,                                                                   // { s, swell }
    ahead: F => F.mind ? F.mind.ahead * MX.amt(F, 'envelopes') : 0,
    motif: F => F.mind && MX.amt(F, 'motif') > 0 ? F.mind.motifId : -1,
    // a value that eases toward its target (fast when told to)
    ease: (o, k, target, dt, tau) => (o[k] = (o[k] ?? target) + (target - (o[k] ?? target)) * (1 - Math.exp(-dt / tau))),
  };
  class RD {
    constructor(gl, n) {
      this.gl = gl; this.n = n; this.prog = program(gl, FULL_VS, RD_FS); this.vao = gl.createVertexArray();
      const d = new Float32Array(n * n * 4);
      for (let i = 0; i < n * n; i++) { d[i * 4] = 1; d[i * 4 + 3] = 1; }
      for (let s = 0; s < 140; s++) { const cx = Math.random() * n | 0, cy = Math.random() * n | 0, r = 3 + Math.random() * 5;
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) { const i = (((cy + y) % n + n) % n) * n + (((cx + x) % n + n) % n); d[i * 4 + 1] = 0.6; } }
      const f = fmt(); this.S = [target(gl, n, n, f, d, gl.LINEAR), target(gl, n, n, f, d, gl.LINEAR)]; this.cur = 0;
    }
    update(dt, F, P) {
      const gl = this.gl, pr = this.prog, u = pr.u, base = RD_PATTERNS[P.pattern] || RD_PATTERNS.coral, m = P.mod;
      // music: bass feeds growth, highs raise the kill rate (dissolution), mids speed it all up, beats plant seeds
      const fF = base[0] + Math.max(0, F.e[0] - 0.3) * 0.004 * m, kK = base[1] + Math.max(-0.0015, Math.min(0.0005, (F.e[3] - 0.5) * 0.0015 * m));   // bass feeds, highs nudge toward dissolving, never past the living range
      const seeds = new Float32Array(16); let ns = 0;
      this.since = (this.since || 0) + dt;
      if ((F.beat && P.seeds) || this.since > 2.5) { this.since = 0; const k = Math.min(4, 1 + Math.floor(F.punch / 3)); this.lastSeeds = []; for (let i = 0; i < k; i++) { const sd = [Math.random(), Math.random(), 0.01 + 0.02 * Math.random(), 0.5]; this.lastSeeds.push(sd); seeds.set(sd, 4 * ns++); } }
      const eg = MX.echo(F); if (eg > 0 && P.seeds && this.lastSeeds) for (const sd of this.lastSeeds) if (ns < 4) seeds.set([sd[0], sd[1], sd[2] * (0.4 + 0.6 * eg), 0.5 * eg], 4 * ns++);   // echoes: fainter seeds where the last ones grew
      const nt = MX.note(F); if (nt && !nt.swell && P.seeds && ns < 4) seeds.set([0.15 + 0.7 * (F.mind.melody || 0.5), 0.3 + 0.4 * Math.random(), 0.006, 0.35 * nt.s], 4 * ns++);   // a plucked note: one small seed, placed by its pitch
      const steps = Math.round(P.speed * (0.6 + 0.8 * F.e[2]) * Math.min(2, dt * 60));
      gl.bindVertexArray(this.vao); gl.useProgram(pr.p); gl.viewport(0, 0, this.n, this.n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(u.uF, Math.max(0.005, fF)); gl.uniform1f(u.uK, Math.max(0.03, kK)); gl.uniform1f(u.uVar, 1); gl.uniform1i(u.uS, 0);
      for (let s = 0; s < steps; s++) {
        gl.uniform1i(u.uNs, s === 0 ? ns : 0); gl.uniform4fv(u.uSeed, seeds);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.S[1 - this.cur].fb); bindTex(gl, 0, this.S[this.cur].t); gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    get tex() { return this.S[this.cur].t; }
    draw(R, view, VP, V) { drawWindow(this.gl, VP, V.model, this.tex, 0, V, null); }
    dispose() { this.S.forEach(r => free(this.gl, r)); }
  }

  // ---------- Liquid Light: stable fluids with colored dye ----------
  const FL = {
    advect: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel, uSrc; uniform vec2 uTx; uniform float uDt, uDiss;
    void main() { vec2 c = vUv - uDt * texture(uVel, vUv).xy * uTx; o = texture(uSrc, c) / (1.0 + uDiss * uDt); }`,
    splat: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPt; uniform vec3 uCol; uniform float uR;
    void main() { vec2 p = vUv - uPt; o = vec4(texture(uT, vUv).rgb + exp(-dot(p, p) / uR) * uCol, 1.0); }`,
    curl: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel; uniform vec2 uTx;
    void main() { float L = texture(uVel, vUv - vec2(uTx.x, 0)).y, R = texture(uVel, vUv + vec2(uTx.x, 0)).y, T = texture(uVel, vUv + vec2(0, uTx.y)).x, B = texture(uVel, vUv - vec2(0, uTx.y)).x;
      o = vec4(0.5 * (R - L - T + B), 0, 0, 1); }`,
    vort: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel, uCurl; uniform vec2 uTx; uniform float uC, uDt;
    void main() { float L = texture(uCurl, vUv - vec2(uTx.x, 0)).x, R = texture(uCurl, vUv + vec2(uTx.x, 0)).x, T = texture(uCurl, vUv + vec2(0, uTx.y)).x, B = texture(uCurl, vUv - vec2(0, uTx.y)).x, C = texture(uCurl, vUv).x;
      vec2 f = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + 1e-4; f *= uC * C; f.y *= -1.0;
      o = vec4(texture(uVel, vUv).xy + f * uDt, 0, 1); }`,
    div: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel; uniform vec2 uTx;
    void main() { vec2 C = texture(uVel, vUv).xy; float L = texture(uVel, vUv - vec2(uTx.x, 0)).x, R = texture(uVel, vUv + vec2(uTx.x, 0)).x, T = texture(uVel, vUv + vec2(0, uTx.y)).y, B = texture(uVel, vUv - vec2(0, uTx.y)).y;
      if (vUv.x - uTx.x < 0.0) L = -C.x; if (vUv.x + uTx.x > 1.0) R = -C.x; if (vUv.y + uTx.y > 1.0) T = -C.y; if (vUv.y - uTx.y < 0.0) B = -C.y;
      o = vec4(0.5 * (R - L + T - B), 0, 0, 1); }`,
    pres: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uP, uDiv; uniform vec2 uTx;
    void main() { float L = texture(uP, vUv - vec2(uTx.x, 0)).x, R = texture(uP, vUv + vec2(uTx.x, 0)).x, T = texture(uP, vUv + vec2(0, uTx.y)).x, B = texture(uP, vUv - vec2(0, uTx.y)).x;
      o = vec4((L + R + B + T - texture(uDiv, vUv).x) * 0.25, 0, 0, 1); }`,
    grad: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uP, uVel; uniform vec2 uTx;
    void main() { float L = texture(uP, vUv - vec2(uTx.x, 0)).x, R = texture(uP, vUv + vec2(uTx.x, 0)).x, T = texture(uP, vUv + vec2(0, uTx.y)).x, B = texture(uP, vUv - vec2(0, uTx.y)).x;
      o = vec4(texture(uVel, vUv).xy - vec2(R - L, T - B), 0, 1); }`,
    fade: `#version 300 es
    precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform float uK; void main() { o = texture(uT, vUv) * uK; }`
  };
  const PALETTES = {
    psychedelic: ['#ff2fb4', '#ffd400', '#00e5ff', '#ff7a00'], ink: ['#1f4bff', '#00c2a8', '#8a2bff', '#e8f0ff'],
    fire: ['#ff3d00', '#ffb300', '#ff006a', '#fff2b0'], ocean: ['#00bcd4', '#1de9b6', '#2962ff', '#b2ebf2'], sunset: ['#ff5e62', '#ff9966', '#c86dd7', '#ffe29f']
  };
  const hex3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  class Fluid {
    constructor(gl, nv, nd) {
      this.gl = gl; this.nv = nv; this.nd = nd; this.vao = gl.createVertexArray();
      this.p = {}; for (const k in FL) this.p[k] = program(gl, FULL_VS, FL[k]);
      const f = 'rgba16f', mk = n => [target(gl, n, n, f, null, gl.LINEAR), target(gl, n, n, f, null, gl.LINEAR)];
      this.vel = mk(nv); this.dye = mk(nd); this.pres = mk(nv); this.divT = target(gl, nv, nv, f, null, gl.LINEAR); this.curlT = target(gl, nv, nv, f, null, gl.LINEAR);
      this.t = 0;
    }
    pass(name, dst, n, set) { const gl = this.gl, pr = this.p[name]; gl.useProgram(pr.p); gl.viewport(0, 0, n, n); set(pr.u); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    swap(pair) { pair.reverse(); }
    splat(x, y, vx, vy, col, r) {
      const gl = this.gl;
      this.pass('splat', this.vel[1], this.nv, u => { bindTex(gl, 0, this.vel[0].t); gl.uniform1i(u.uT, 0); gl.uniform2f(u.uPt, x, y); gl.uniform3f(u.uCol, vx, vy, 0); gl.uniform1f(u.uR, r); }); this.swap(this.vel);
      this.pass('splat', this.dye[1], this.nd, u => { bindTex(gl, 0, this.dye[0].t); gl.uniform1i(u.uT, 0); gl.uniform2f(u.uPt, x, y); gl.uniform3fv(u.uCol, col); gl.uniform1f(u.uR, r); }); this.swap(this.dye);
    }
    update(dt, F, P, palOv) {
      const gl = this.gl, nv = this.nv, txv = [1 / nv, 1 / nv]; dt = Math.min(0.033, dt); this.t += dt;
      gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      const pal = palOv || (PALETTES[P.palette] || PALETTES.psychedelic).map(hex3);
      // one emitter per band, each on its own side, aimed inward and swaying slowly; strength follows the band
      const EM = [[0.5, 0.12, 90], [0.12, 0.55, -10], [0.88, 0.55, 190], [0.5, 0.88, 270]];
      // call and response: the low voice pours from the left, the high voice answers from the right; a rising melody tilts the streams up
      const voice = [1, 1 + MX.call(F) * 1.5, 1 + MX.resp(F) * 1.5, 1], tilt = MX.contour(F) * 35;
      EM.forEach(([x, y, ang], i) => {
        const e = Math.min(1, F.e[i] * voice[i]); if (e < 0.08) return;
        const a = (ang + (i === 1 ? -tilt : i === 2 ? tilt : 0) + 28 * Math.sin(this.t * (0.31 + 0.17 * i) + i * 1.7)) * Math.PI / 180, sp = Math.pow(e, 1.5) * 900 * P.force;
        this.splat(x, y, Math.cos(a) * sp, Math.sin(a) * sp, pal[i].map(c => c * e * 0.35 * P.ink), 0.0006 + 0.0012 * e);
      });
      if (F.beat) { const x = 0.3 + 0.4 * Math.random(), y = 0.3 + 0.4 * Math.random(), a = Math.random() * TAU, sp = 600 * P.force * Math.min(2.5, 0.6 + F.punch / 4), ci = (Math.random() * 4) | 0;
        this.lastSplat = { x, y, a, sp, ci }; this.splat(x, y, Math.cos(a) * sp, Math.sin(a) * sp, pal[ci].map(c => c * 0.7 * P.ink), 0.0025); }
      const eg = MX.echo(F); if (eg > 0 && this.lastSplat) { const s = this.lastSplat;   // an echo: the same splash again, fainter, from the same spot
        this.splat(s.x, s.y, Math.cos(s.a) * s.sp * eg, Math.sin(s.a) * s.sp * eg, pal[s.ci].map(c => c * 0.7 * P.ink * eg), 0.0025 * (0.5 + 0.5 * eg)); }
      const nt = MX.note(F); if (nt) { const x = 0.15 + 0.7 * (F.mind.melody || 0.5), y = 0.5 + 0.25 * Math.sin(this.t);   // notes: a pluck flicks a small sharp drop, a swell pushes a broad soft wave
        if (nt.swell) this.splat(x, y, 0, 220 * P.force, pal[2].map(c => c * 0.25 * P.ink), 0.012); else this.splat(x, y, (Math.random() - 0.5) * 900 * P.force * nt.s, (Math.random() - 0.5) * 900 * P.force * nt.s, pal[3].map(c => c * 0.5 * P.ink * nt.s), 0.0007); }
      // the fluid: curl, vorticity, divergence-free projection, then carry velocity and dye along
      this.pass('curl', this.curlT, nv, u => { bindTex(gl, 0, this.vel[0].t); gl.uniform1i(u.uVel, 0); gl.uniform2fv(u.uTx, txv); });
      this.pass('vort', this.vel[1], nv, u => { bindTex(gl, 0, this.vel[0].t); bindTex(gl, 1, this.curlT.t); gl.uniform1i(u.uVel, 0); gl.uniform1i(u.uCurl, 1); gl.uniform2fv(u.uTx, txv); gl.uniform1f(u.uC, 25 * P.swirl * (1 + MX.tension(F) * 1.6)); gl.uniform1f(u.uDt, dt); }); this.swap(this.vel);   // tension: the fluid churns harder
      this.pass('div', this.divT, nv, u => { bindTex(gl, 0, this.vel[0].t); gl.uniform1i(u.uVel, 0); gl.uniform2fv(u.uTx, txv); });
      this.pass('fade', this.pres[1], nv, u => { bindTex(gl, 0, this.pres[0].t); gl.uniform1i(u.uT, 0); gl.uniform1f(u.uK, 0.8); }); this.swap(this.pres);
      for (let i = 0; i < 18; i++) { this.pass('pres', this.pres[1], nv, u => { bindTex(gl, 0, this.pres[0].t); bindTex(gl, 1, this.divT.t); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uDiv, 1); gl.uniform2fv(u.uTx, txv); }); this.swap(this.pres); }
      this.pass('grad', this.vel[1], nv, u => { bindTex(gl, 0, this.pres[0].t); bindTex(gl, 1, this.vel[0].t); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uVel, 1); gl.uniform2fv(u.uTx, txv); }); this.swap(this.vel);
      this.pass('advect', this.vel[1], nv, u => { bindTex(gl, 0, this.vel[0].t); gl.uniform1i(u.uVel, 0); gl.uniform1i(u.uSrc, 0); gl.uniform2fv(u.uTx, txv); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uDiss, 0.2); }); this.swap(this.vel);
      this.pass('advect', this.dye[1], this.nd, u => { bindTex(gl, 0, this.vel[0].t); bindTex(gl, 1, this.dye[0].t); gl.uniform1i(u.uVel, 0); gl.uniform1i(u.uSrc, 1); gl.uniform2fv(u.uTx, txv); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uDiss, P.fade * (1 - 0.6 * MX.pad(F))); }); this.swap(this.dye);   // pads: color lingers into slow fields
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    get tex() { return this.dye[0].t; }
    draw(R, view, VP, V) { drawWindow(this.gl, VP, V.model, this.tex, 1, V, null); }
    dispose() { [...this.vel, ...this.dye, ...this.pres, this.divT, this.curlT].forEach(r => free(this.gl, r)); }
  }

  // ---------- thick glowing lines, drawn entirely on the GPU from a data texture ----------
  // Each row of uPos is one polyline (xyz, w = 1 to draw, -1 = gap). Color comes from uCol (same layout) or, for
  // ring-buffer trails, from a gradient by age.
  const LN_VS = `#version 300 es
  uniform highp sampler2D uPos, uCol; uniform mat4 uVP, uM; uniform vec2 uRes; uniform float uWidth; uniform int uW, uH, uHead, uAge;
  uniform vec3 uC0, uC1, uEyeW; out vec4 vC; out float vS;
  ${CymChroma.glsl(false)}
  void main() {
    int seg = gl_VertexID / 6, k = gl_VertexID % 6, row = seg / (uW - 1), i = seg % (uW - 1);
    vec4 a = texelFetch(uPos, ivec2(i, row), 0), b = texelFetch(uPos, ivec2(i + 1, row), 0);
    vec4 ca = uVP * uM * vec4(a.xyz, 1.0), cb = uVP * uM * vec4(b.xyz, 1.0);
    if (a.w < 0.0 || b.w < 0.0 || ca.w < 0.02 || cb.w < 0.02) { gl_Position = vec4(2, 2, 2, 1); return; }
    vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes; d = length(d) > 1e-5 ? normalize(d) : vec2(1, 0);
    vec2 nrm = vec2(-d.y, d.x);
    bool endB = k == 2 || k == 3 || k == 5; float side = (k == 1 || k == 4 || k == 5) ? 1.0 : -1.0;
    vec4 c = endB ? cb : ca;
    c.xy += nrm * side * uWidth / uRes * c.w;
    gl_Position = c; vS = side;
    vec3 wp = (uM * vec4(endB ? b.xyz : a.xyz, 1.0)).xyz, tg = mat3(uM) * (b.xyz - a.xyz);
    float along = float(endB ? i + 1 : i) / float(uW - 1);   // flow: along each line, from its start to its end
    if (uAge == 1) { float age = float((uHead - row + uH) % uH) / float(uH); float f = pow(1.0 - age, 2.2);
      cF = along;
      vC = vec4((uChroma == 1 ? chroma(1.0 - age, f, endB ? b.xyz : a.xyz, tg, uEyeW - wp) : mix(uC0, uC1, age)) * f, f); }
    else {
      vC = texelFetch(uCol, ivec2(endB ? i + 1 : i, row), 0) * (endB ? b.w : a.w);
      if (uChroma == 1 && (uCMap != 0 || uCFlow == 1)) { float lum = max(vC.r, max(vC.g, vC.b)); cF = along * 0.5 + length(endB ? b.xyz : a.xyz) * 0.15; vC.rgb = chroma(lum, lum, endB ? b.xyz : a.xyz, tg, uEyeW - wp) * lum; }
    }
  }`;
  const LN_FS = `#version 300 es
  precision highp float; in vec4 vC; in float vS; out vec4 o; uniform float uLightMul, uGlow;
  void main() { float e = 1.0 - vS * vS; o = vec4(vC.rgb * (0.35 + 0.65 * e) * (1.0 + uGlow) * uLightMul, vC.a * e); }`;
  let lnProg = null, lnVao = null;
  class Lines {
    constructor(gl, W, H, withCol) {
      this.gl = gl; this.W = W; this.H = H; this.pos = new Float32Array(W * H * 4); this.col = withCol ? new Float32Array(W * H * 4) : null;
      this.tp = CymGL.tex(gl, W, H, 'rgba32f', this.pos); this.tc = withCol ? CymGL.tex(gl, W, H, 'rgba32f', this.col) : null;
      if (!lnProg) { lnProg = program(gl, LN_VS, LN_FS); lnVao = gl.createVertexArray(); }
    }
    upload(rowFrom, rows) {
      const gl = this.gl, W = this.W, r0 = rowFrom ?? 0, n = rows ?? this.H;
      gl.bindTexture(gl.TEXTURE_2D, this.tp); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, W, n, gl.RGBA, gl.FLOAT, this.pos.subarray(r0 * W * 4, (r0 + n) * W * 4));
      if (this.col) { gl.bindTexture(gl.TEXTURE_2D, this.tc); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, W, n, gl.RGBA, gl.FLOAT, this.col.subarray(r0 * W * 4, (r0 + n) * W * 4)); }
    }
    draw(VP, Mm, res, width, V, opt) {
      const gl = this.gl, u = lnProg.u;
      gl.useProgram(lnProg.p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); CymChroma.bind(gl, u);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform2fv(u.uRes, res); gl.uniform1f(u.uWidth, width);
      gl.uniform1i(u.uW, this.W); gl.uniform1i(u.uH, this.H); gl.uniform1i(u.uHead, opt?.head ?? 0); gl.uniform1i(u.uAge, opt?.age ? 1 : 0);
      gl.uniform3fv(u.uC0, opt?.c0 || [1, 1, 1]); gl.uniform3fv(u.uC1, opt?.c1 || [1, 1, 1]); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uGlow, V.glow);
      bindTex(gl, 0, this.tp); gl.uniform1i(u.uPos, 0); if (this.tc) { bindTex(gl, 1, this.tc); gl.uniform1i(u.uCol, 1); } else { bindTex(gl, 1, this.tp); gl.uniform1i(u.uCol, 1); }
      gl.bindVertexArray(lnVao); gl.drawArrays(gl.TRIANGLES, 0, (this.W - 1) * (opt?.rows ?? this.H) * 6);
      gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(null);
    }
  }
  const viewRes = gl => { const v = gl.getParameter(gl.VIEWPORT); return [v[2], v[3]]; };

  // ---------- Oscilloscope: the waveform itself, drawn in three dimensions ----------
  // x = left channel, y = right channel (or the signal a moment earlier, if mono), z = the signal twice that delay
  // earlier. A pure tone draws a ring, two tones a Lissajous knot, a voice or a chord a tangled sculpture.
  function scopePoints(F, P, n, out, off, g) {
    const L = F.tdL, Rr = F.tdR, N = L.length, tau = Math.max(1, Math.round(P.delay / 1000 * F.rate)), stride = Math.max(1, Math.floor((N - 2 * tau) / n));
    let rr = 0; for (let i = 0; i < N; i += 8) rr += Rr[i] * Rr[i];
    const stereo = rr / (N / 8) > 1e-7 && P.stereo;
    for (let i = 0; i < n; i++) {
      const j = 2 * tau + i * stride, x = L[j], y = stereo ? Rr[j] : L[j - tau], z = L[j - 2 * tau];
      out[off + i * 4] = x * g; out[off + i * 4 + 1] = y * g; out[off + i * 4 + 2] = z * g; out[off + i * 4 + 3] = 1;
    }
  }
  function scopeGain(F, st) {
    let s = 0; const L = F.tdL; for (let i = 0; i < L.length; i += 4) s += L[i] * L[i];
    const rms = Math.sqrt(s / (L.length / 4)), want = 0.55 / Math.max(rms * 2.2, 0.002);
    st.g = st.g ? st.g + (want - st.g) * 0.08 : want; return Math.min(st.g, 400);
  }
  class Scope {
    constructor(gl) { this.gl = gl; this.n = 512; this.lines = null; this.head = 0; this.st = {}; }
    update(dt, F, P) {
      const H = Math.max(4, Math.min(64, P.trail | 0));
      if (!this.lines || this.lines.H !== H) { this.lines = new Lines(this.gl, this.n, H, false); this.head = 0; }
      if (!F.tdL) return;
      this.head = (this.head + 1) % H;
      scopePoints(F, P, this.n, this.lines.pos, this.head * this.n * 4, scopeGain(F, this.st) * P.gain);
      this.lines.upload(this.head, 1);
    }
    draw(R, view, VP, V) { if (this.lines) this.lines.draw(VP, V.model, viewRes(this.gl), V.lineW, { lightMul: V.lightMul * 0.3, glow: V.glow }, { age: true, head: this.head, c0: V.tint, c1: V.tint2 }); }
  }
  // The same trace on a phosphor screen (for the kaleidoscope): it fades a little every frame, like a real scope.
  class Scope2D {
    constructor(gl, n) {
      this.gl = gl; this.n = n; this.T = [target(gl, n, n, 'rgba16f', null, gl.LINEAR), target(gl, n, n, 'rgba16f', null, gl.LINEAR)]; this.cur = 0;
      this.fade = program(gl, FULL_VS, FL.fade); this.vao = gl.createVertexArray(); this.lines = new Lines(gl, 512, 1, false); this.st = {};
      this.proj = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);   // flatten z
    }
    update(dt, F, P, tint, tint2) {
      const gl = this.gl, n = this.n;
      gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(this.fade.p); gl.viewport(0, 0, n, n);
      bindTex(gl, 0, this.T[this.cur].t); gl.uniform1i(this.fade.u.uT, 0); gl.uniform1f(this.fade.u.uK, Math.pow(0.9, 60 * dt * 64 / Math.max(4, P.trail)));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.T[1 - this.cur].fb); gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur;
      if (F.tdL) {
        scopePoints(F, P, 512, this.lines.pos, 0, scopeGain(F, this.st) * P.gain * 1.4); this.lines.upload(0, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.T[this.cur].fb); gl.viewport(0, 0, n, n);
        this.lines.draw(this.proj, M.ident(), [n, n], 1.6, { lightMul: 0.5, glow: 0 }, { age: true, head: 0, c0: tint, c1: tint2 });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    get tex() { return this.T[this.cur].t; }
  }

  // ---------- Particles: magnetic fields, or a flock ----------
  const PART_HEAD = `#version 300 es
  precision highp float;
  uniform sampler2D uP, uV; uniform float uDt, uT, uSeed; uniform vec4 uE; uniform float uBeat, uMode, uK1, uK2, uK3, uSpeed;
  layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
  vec3 rnd3(vec2 id) { return vec3(hash(id), hash(id + 3.1), hash(id + 7.7)) * 2.0 - 1.0; }`;
  const FIELD_FS = PART_HEAD + `
  // four sources, one per band: bass attracts, low mids and mids are opposite vortices, highs repel and stir
  const vec3 S0 = vec3(0.0, -0.45, 0.0), S1 = vec3(-0.55, 0.25, 0.2), S2 = vec3(0.55, 0.25, -0.2), S3 = vec3(0.0, 0.55, 0.0);
  void main() {
    vec2 id = gl_FragCoord.xy; vec4 P = texelFetch(uP, ivec2(id), 0), V = texelFetch(uV, ivec2(id), 0);
    vec3 p = P.xyz, v = V.xyz;
    if (P.w <= 0.0 || hash(id * 0.71) < 0.0015) { oP = vec4(rnd3(id) * 0.9, 1.0); oV = vec4(0); return; }
    vec3 a = vec3(0);
    vec3 d0 = S0 - p; a += d0 / (dot(d0, d0) + 0.25) * (0.1 + uE.x * 1.0) * uK1;
    vec3 d1 = p - S1; a += cross(normalize(vec3(0.3, 1.0, 0.1)), d1) / (dot(d1, d1) + 0.08) * (0.1 + uE.y * 1.8) * uK2;
    vec3 d2 = p - S2; a += cross(normalize(vec3(-0.2, -1.0, 0.3)), d2) / (dot(d2, d2) + 0.08) * (0.1 + uE.z * 1.8) * uK2;
    vec3 d3 = p - S3; a += d3 / (dot(d3, d3) + 0.08) * uE.w * 1.2 * uK3;
    a += vec3(sin(p.y * 4.0 + uT * 0.9), sin(p.z * 4.0 + uT * 1.1), sin(p.x * 4.0 + uT * 0.7)) * (0.05 + uE.w * 0.6) * uK3;
    a += normalize(p + 1e-4) * uBeat * 3.0;
    a -= p * max(0.0, length(p) - 1.0) * 4.0;
    v = (v + a * uDt * uSpeed) * pow(0.35, uDt);
    oP = vec4(p + v * uDt * uSpeed, 1.0); oV = vec4(v, length(v));
  }`;
  // Flock: every particle sees the average heading and crowding of its neighborhood through a coarse 32^3 grid.
  const FLOCK_FS = PART_HEAD + `
  uniform sampler2D uG;
  vec4 cell(ivec3 c) { c = clamp(c, ivec3(0), ivec3(31)); return texelFetch(uG, ivec2((c.z % 8) * 32 + c.x, (c.z / 8) * 32 + c.y), 0); }
  void main() {
    vec2 id = gl_FragCoord.xy; vec4 P = texelFetch(uP, ivec2(id), 0), V = texelFetch(uV, ivec2(id), 0);
    vec3 p = P.xyz, v = V.xyz;
    if (P.w <= 0.0) { oP = vec4(rnd3(id) * 0.8, 1.0); oV = vec4(rnd3(id + 1.3) * 0.3, 0); return; }
    ivec3 c = ivec3(clamp((p + 1.2) / 2.4 * 32.0, 0.0, 31.0));
    vec4 g = cell(c); float dens = g.w; vec3 avg = dens > 0.5 ? g.xyz / dens : v;
    vec3 grad = vec3(cell(c + ivec3(1,0,0)).w - cell(c - ivec3(1,0,0)).w, cell(c + ivec3(0,1,0)).w - cell(c - ivec3(0,1,0)).w, cell(c + ivec3(0,0,1)).w - cell(c - ivec3(0,0,1)).w);
    float coh = (0.4 + uE.x * 2.5) * uK1, sep = (0.3 + uE.w * 3.0) * uK3, swirl = (0.2 + uE.y * 2.0 + uE.z) * uK2;
    vec3 a = (avg - v) * 1.6;                                                     // alignment
    a += normalize(grad + 1e-5) * coh * smoothstep(0.0, 3.0, length(grad));      // cohesion: toward the crowd
    a -= normalize(grad + 1e-5) * sep * smoothstep(6.0, 18.0, dens);            // separation: away when too crowded
    a += cross(vec3(0, 1, 0), p) * swirl;                                         // the music turns the flock
    a += normalize(p + 1e-4) * uBeat * 6.0;                                       // beats scatter it
    a -= p * max(0.0, length(p) - 0.9) * 6.0;                                     // stay in view
    v += a * uDt;
    float sp = length(v), lo = 0.25 + uE.x * 0.3, hi = 0.9 + uE.w * 0.8; v *= clamp(sp, lo, hi) / max(sp, 1e-4);
    oP = vec4(p + v * uDt * uSpeed, 1.0); oV = vec4(v, sp);
  }`;
  const SPLAT_VS = `#version 300 es
  uniform sampler2D uP, uV; uniform int uW; out vec4 vV;
  void main() {
    ivec2 t = ivec2(gl_VertexID % uW, gl_VertexID / uW); vec3 p = texelFetch(uP, t, 0).xyz; vV = vec4(texelFetch(uV, t, 0).xyz, 1.0);
    ivec3 c = ivec3(clamp((p + 1.2) / 2.4 * 32.0, 0.0, 31.0)); vec2 px = vec2((c.z % 8) * 32 + c.x, (c.z / 8) * 32 + c.y) + 0.5;
    gl_Position = vec4(px / vec2(256.0, 128.0) * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = 1.0;
  }`;
  const SPLAT_FS = `#version 300 es
  precision highp float; in vec4 vV; out vec4 o; void main() { o = vV; }`;
  const PT_VS = `#version 300 es
  uniform sampler2D uP, uV; uniform int uW; uniform mat4 uVP, uM; uniform float uSize, uView, uVis; uniform vec3 uC0, uC1, uEyeW; uniform vec4 uCtr;
  out vec3 vC; out float vA;
  ${CymChroma.glsl(false)}
  void main() {
    ivec2 t = ivec2(gl_VertexID % uW, gl_VertexID / uW); vec4 P = texelFetch(uP, t, 0); float s = texelFetch(uV, t, 0).w;
    vec3 p = (P.xyz - uCtr.xyz) * uCtr.w;
    if (uVis > 0.5) p = vec3(p.x, p.z, -p.y);   // attractors: z up
    vec4 c = uVP * uM * vec4(p, 1.0); gl_Position = c;
    float k = clamp(s * 1.2, 0.0, 1.0); vC = mix(uC1, uC0, k); vA = 0.35 + 0.65 * k;
    // flow: attractors around their loops (and up their height), particle clouds around and outward
    cF = uVis > 0.5 ? atan(-p.z, p.x) / 6.2832 + 0.5 + p.y * 0.15 : atan(p.z, p.x) / 6.2832 + 0.5 + length(p) * 0.3;
    if (uChroma == 1) { vec3 vel = texelFetch(uV, t, 0).xyz; if (uVis > 0.5) vel = vec3(vel.x, vel.z, -vel.y); vC = chroma(k, k, p, mat3(uM) * vel, uEyeW - (uM * vec4(p, 1.0)).xyz); }
    if (uSpark == 1) { float sl = spark(sparkF(p.y * 0.5 + 0.5, gl_VertexID)); vC *= sl * 1.5; vA *= smoothstep(0.0, 0.08, sl); }   // ordered: low at the bottom
    gl_PointSize = clamp(uSize * uView / max(c.w, 0.02), 1.0, 24.0);
  }`;
  const PT_FS = `#version 300 es
  precision highp float; in vec3 vC; in float vA; out vec4 o; uniform float uLightMul, uGlow;
  void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; o = vec4(vC * vA * (0.9 + uGlow) * uLightMul, exp(-r * 2.5) * vA); }`;
  let ptProg = null;
  function drawPoints(gl, VP, Mm, P, Vt, W, count, size, view, V, ctr, attr) {
    if (!ptProg) ptProg = program(gl, PT_VS, PT_FS);
    const u = ptProg.u; gl.useProgram(ptProg.p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); CymChroma.bind(gl, u);
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, Mm); gl.uniform1i(u.uW, W); gl.uniform1f(u.uSize, size); gl.uniform1f(u.uView, view.pxScale);
    gl.uniform3fv(u.uC0, V.tint); gl.uniform3fv(u.uC1, V.tint2); gl.uniform4fv(u.uCtr, ctr || [0, 0, 0, 1]); gl.uniform1f(u.uVis, attr ? 1 : 0);
    gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uGlow, V.glow);
    bindTex(gl, 0, P); bindTex(gl, 1, Vt); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uV, 1);
    gl.bindVertexArray(V._emptyVao); gl.drawArrays(gl.POINTS, 0, count);
    gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  // particle state: position and velocity textures, ping-ponged together through one framebuffer (two outputs)
  function mrtPair(gl, W, H) {
    const mk = () => { const p = CymGL.tex(gl, W, H, 'rgba32f', null), v = CymGL.tex(gl, W, H, 'rgba32f', null), fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, v, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { p, v, fb }; };
    return [mk(), mk()];
  }
  class Swarm {
    constructor(gl, count) {
      this.gl = gl; this.W = 128; this.H = Math.max(1, Math.ceil(count / 128)); this.count = this.W * this.H;
      this.S = mrtPair(gl, this.W, this.H); this.cur = 0; this.vao = gl.createVertexArray(); this.t = 0;
      this.field = program(gl, FULL_VS, FIELD_FS); this.flock = program(gl, FULL_VS, FLOCK_FS); this.splat = program(gl, SPLAT_VS, SPLAT_FS);
      this.grid = target(gl, 256, 128, 'rgba16f');
    }
    update(dt, F, P) {
      const gl = this.gl, src = this.S[this.cur], dst = this.S[1 - this.cur]; dt = Math.min(0.033, dt); this.t += dt;
      gl.bindVertexArray(this.vao); gl.disable(gl.DEPTH_TEST);
      if (P.mode === 'flock') {   // splat everyone's velocity into the grid first
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.grid.fb); gl.viewport(0, 0, 256, 128); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(this.splat.p);
        bindTex(gl, 0, src.p); bindTex(gl, 1, src.v); gl.uniform1i(this.splat.u.uP, 0); gl.uniform1i(this.splat.u.uV, 1); gl.uniform1i(this.splat.u.uW, this.W);
        gl.drawArrays(gl.POINTS, 0, this.count); gl.disable(gl.BLEND);
      } else gl.disable(gl.BLEND);
      const pr = P.mode === 'flock' ? this.flock : this.field, u = pr.u;
      gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, this.W, this.H);
      bindTex(gl, 0, src.p); bindTex(gl, 1, src.v); bindTex(gl, 2, this.grid.t); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uV, 1); if (u.uG) gl.uniform1i(u.uG, 2);
      gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uT, this.t); gl.uniform1f(u.uSeed, Math.random() * 100); gl.uniform4fv(u.uE, F.e);
      gl.uniform1f(u.uBeat, Math.max(F.beat ? Math.min(2, F.punch / 4) : 0, MX.echo(F) * 1.5)); gl.uniform1f(u.uK1, P.k1); gl.uniform1f(u.uK2, P.k2 * (1 + MX.tension(F) * 0.6)); gl.uniform1f(u.uK3, P.k3); gl.uniform1f(u.uSpeed, P.speed * (1 + MX.tension(F) * 0.5));
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    draw(R, view, VP, V) { V._emptyVao = R.empty; const s = this.S[this.cur]; drawPoints(this.gl, VP, V.model, s.p, s.v, this.W, this.count, 0.013 * V.scale, view, V); }
  }

  // ---------- Strange attractors ----------
  // Particles follow the attractor's equations (midpoint steps). The music moves one parameter across the point where
  // the system tips between order and chaos; mids speed the flow; beats knock particles off and they fall back in.
  const ATTR = {
    lorenz: { c: [0, 0, 25], s: 1 / 24, dt: 0.006, f: 'vec3(10.0 * (x.y - x.x), x.x * (uA - x.z) - x.y, x.x * x.y - 2.6667 * x.z)', a: e => 20 + 16 * e },
    rossler: { c: [0, 0, 6], s: 1 / 13, dt: 0.03, f: 'vec3(-x.y - x.z, x.x + 0.2 * x.y, 0.2 + x.z * (x.x - uA))', a: e => 2.5 + 6.5 * e },
    aizawa: { c: [0, 0, 0.6], s: 0.62, dt: 0.012, f: 'vec3((x.z - 0.7) * x.x - 3.5 * x.y, 3.5 * x.x + (x.z - 0.7) * x.y, 0.6 + 0.95 * x.z - x.z * x.z * x.z / 3.0 - (x.x * x.x + x.y * x.y) * (1.0 + uA * x.z) + 0.1 * x.z * x.x * x.x * x.x)', a: e => 0.05 + 0.45 * e },
    thomas: { c: [0, 0, 0], s: 0.26, dt: 0.06, f: 'vec3(sin(x.y) - uA * x.x, sin(x.z) - uA * x.y, sin(x.x) - uA * x.z)', a: e => 0.33 - 0.15 * e },
    halvorsen: { c: [-3, -3, -3], s: 1 / 9, dt: 0.006, f: 'vec3(-uA * x.x - 4.0 * x.y - 4.0 * x.z - x.y * x.y, -uA * x.y - 4.0 * x.z - 4.0 * x.x - x.z * x.z, -uA * x.z - 4.0 * x.x - 4.0 * x.y - x.x * x.x)', a: e => 2.3 - 0.6 * e }
  };
  const ATTR_FS = f => PART_HEAD + `
  uniform float uA, uRes; uniform vec4 uCtr;
  vec3 F(vec3 x) { return ${f}; }
  void main() {
    vec2 id = gl_FragCoord.xy; vec4 P = texelFetch(uP, ivec2(id), 0); vec3 x = P.xyz;
    bool bad = P.w <= 0.0 || any(isnan(x)) || length((x - uCtr.xyz) * uCtr.w) > 4.0 || hash(id * 0.37) < uRes;
    if (bad) { x = uCtr.xyz + rnd3(id) / uCtr.w * 0.6; oP = vec4(x, 1.0); oV = vec4(0); return; }
    vec3 k1 = F(x), xm = x + k1 * uDt * 0.5, k2 = F(xm);
    vec3 nx = x + k2 * uDt;
    nx += rnd3(id + uT) * uBeat * 0.08 / uCtr.w;
    oP = vec4(nx, 1.0); oV = vec4(k2, length(k2) * uCtr.w * 0.35);
  }`;
  class Attractor {
    constructor(gl, count) {
      this.gl = gl; this.W = 128; this.H = Math.max(1, Math.ceil(count / 128)); this.count = this.W * this.H;
      this.S = mrtPair(gl, this.W, this.H); this.cur = 0; this.vao = gl.createVertexArray(); this.progs = {}; this.sys = ''; this.t = 0; this.a = null;
    }
    update(dt, F, P) {
      const gl = this.gl, A = ATTR[P.system] || ATTR.lorenz; this.t += dt;
      if (!this.progs[P.system]) this.progs[P.system] = program(gl, FULL_VS, ATTR_FS(A.f));
      const reset = this.sys !== P.system; this.sys = P.system;
      const target_ = A.a(Math.min(1, F.e[0] * P.mod + (1 - P.mod) * 0.6));
      this.a = this.a === null || reset ? target_ : this.a + (target_ - this.a) * Math.min(1, dt * 1.5);   // glide between order and chaos
      const pr = this.progs[P.system], u = pr.u, src = this.S[this.cur], dst = this.S[1 - this.cur];
      gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(pr.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, this.W, this.H);
      bindTex(gl, 0, src.p); bindTex(gl, 1, src.v); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uV, 1);
      const steps = Math.max(2, Math.round(P.speed * (3 + 4 * F.e[2])));
      gl.uniform1f(u.uDt, A.dt * (0.5 + 0.5 * Math.min(2, P.speed))); gl.uniform1f(u.uA, this.a); gl.uniform4f(u.uCtr, ...A.c, A.s);
      gl.uniform1f(u.uRes, reset ? 1 : 0.0015); gl.uniform1f(u.uT, this.t); gl.uniform1f(u.uSeed, Math.random() * 100);
      gl.uniform1f(u.uBeat, Math.max(F.beat ? Math.min(2, F.punch / 4) : 0, MX.echo(F) * 1.5));
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur;
      for (let s = 1; s < steps; s++) {   // extra steps without beats or re-seeding
        const a2 = this.S[this.cur], b2 = this.S[1 - this.cur];
        gl.bindFramebuffer(gl.FRAMEBUFFER, b2.fb); bindTex(gl, 0, a2.p); bindTex(gl, 1, a2.v); gl.uniform1f(u.uRes, 0); gl.uniform1f(u.uBeat, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.A = A;
    }
    draw(R, view, VP, V) { V._emptyVao = R.empty; const s = this.S[this.cur], A = this.A || ATTR.lorenz; drawPoints(this.gl, VP, V.model, s.p, s.v, this.W, this.count, 0.011 * V.scale, view, V, [...A.c, A.s], true); }
  }

  // ---------- Particle Odyssey ----------
  // A cloud of GPU particles that the music keeps building into enormous structures and tearing down again. Each
  // particle has its own place on the current structure (worked out from its index, so nothing is stored); springs
  // pull it there, curl-like turbulence swirls it, beats send shockwaves out from the structure's heart. Loudness and
  // bass hold a structure together, quiet passages loosen it into a drifting cloud, and when the music changes section
  // the structure scatters while the next one (new kind, new random proportions) gathers from the debris.
  const ODY_KINDS = ['temple', 'garden', 'leviathan', 'arch', 'well', 'forest'];
  const ODY_NAMES = { temple: 'Particle temple', garden: 'Celestial garden', leviathan: 'Cosmic leviathan', arch: 'Impossible architecture', well: 'Gravity well', forest: 'Crystal forest' };
  const ODY_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uP, uV; uniform int uW, uKind, uKind0;
  uniform float uDt, uT, uForm, uTurb, uFlowZ, uMel, uBloom, uOrbit, uDust, uInit, uMix, uScale, uShockA;
  uniform vec4 uSeed, uSeed0, uE, uShock; uniform vec3 uAnchor, uAnchor0;
  layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV;
  const float TAU = 6.2831853;
  float h(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
  vec3 axv(int i) { return i == 0 ? vec3(1.0, 0.0, 0.0) : i == 1 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0); }
  bool tele = false;
  vec3 spine(float s, vec4 S, float Lb) {
    float sw = uT * (0.6 + S.y * 0.4);
    return vec3((s - 0.5) * Lb + sin(uT * 0.07 + S.z * 6.0) * 1.2, 0.3 + sin(s * 7.0 - sw * 2.0) * 0.45 * (0.3 + s) + (S.w - 0.5), cos(s * 4.0 - sw) * 0.5);
  }
  // the place of one particle (hashes a, b, c, d) on structure 'kind' with random proportions S; w = its position along the structure 0..1
  vec4 shape(int kind, vec4 S, float a, float b, float c, float d) {
    vec3 p; float q;
    if (kind == 0) {   // temple: a ring of columns, arches between them, a ribbed dome, a floor of rings
      float nC = 8.0 + floor(S.x * 6.0), R = 2.6 + S.y * 1.4, top = 1.8 + S.z * 1.2, bot = -1.7, rot = S.w * 3.0;
      if (a < 0.55) { float an = floor(b * nC) / nC * TAU + rot, ba = c * TAU, rc = 0.15 + 0.08 * step(0.9, abs(d * 2.0 - 1.0));
        p = vec3(cos(an) * R + cos(ba) * rc, mix(bot, top, d), sin(an) * R + sin(ba) * rc); q = d * 0.6; }
      else if (a < 0.75) { float i = floor(b * nC), a0 = i / nC * TAU + rot, a1 = (i + 1.0) / nC * TAU + rot;
        vec3 p0 = vec3(cos(a0) * R, top, sin(a0) * R), p1 = vec3(cos(a1) * R, top, sin(a1) * R), m = (p0 + p1) * 0.5; float r = length(p1 - p0) * 0.5, t = c * 3.14159;
        p = m + normalize(p1 - p0) * cos(t) * r + vec3(0.0, sin(t) * r * 0.9, 0.0) + (d - 0.5) * 0.12 * normalize(m + 1e-4); q = 0.6 + 0.15 * sin(t); }
      else if (a < 0.95) { float el = c * 1.5708, th = b < 0.6 ? floor(d * 16.0) / 16.0 * TAU + rot : d * TAU, Rd = R * 1.08;
        p = vec3(cos(th) * cos(el) * Rd, top + 0.25 + sin(el) * Rd * 0.75, sin(th) * cos(el) * Rd); q = 0.75 + el / 1.5708 * 0.25; }
      else { float r = floor(R * 1.25 * sqrt(b) * 3.0) / 3.0 + d * 0.04, th = c * TAU; p = vec3(cos(th) * r, bot, sin(th) * r); q = 0.0; }
    } else if (kind == 1) {   // celestial garden: phyllotaxis flowers facing you, with smaller flowers sprouting from their rims
      float nF = 5.0 + floor(S.x * 5.0), f = floor(b * nF), f1 = h(f + S.y * 91.0), f2 = h(f * 3.7 + S.z * 17.0), f3 = h(f * 7.1 + S.w * 5.0);
      vec3 ctr = vec3((f1 - 0.5) * 8.0, -0.6 + f2 * 2.6, (f3 - 0.5) * 5.0);
      float Rf = (0.7 + f2 * 0.9) * (0.35 + 0.65 * uBloom), petals = 5.0 + floor(f1 * 4.0);
      if (a < 0.8) { float n = floor(c * 700.0), r = sqrt(n / 700.0), th = n * 2.39996 + f1 * 6.0, pr = r * (0.55 + 0.45 * abs(cos(petals * th * 0.5)));
        vec3 lp = vec3(cos(th) * pr, sin(th) * pr, r * r * 0.6 * uBloom) * Rf;
        if (d < 0.25 && r > 0.7) { float t2 = d * 4.0 * TAU * 3.0; lp += vec3(cos(t2), sin(t2), 0.0) * 0.2 * Rf * (0.5 + 0.5 * abs(cos(5.0 * t2))); }
        p = ctr + lp; q = r; }
      else { float t = c; vec3 base = vec3(ctr.x + (f1 - 0.5) * 1.5, -1.8, ctr.z);
        p = mix(base, ctr, t) + vec3(sin(t * 3.14159) * 0.5 * (f2 - 0.5), 0.0, 0.0) + (vec3(d, h(d * 13.0), h(d * 5.0)) - 0.5) * 0.05; q = 0.1 + t * 0.2; }
    } else if (kind == 2) {   // cosmic leviathan: an undulating body, flapping fins, a tail fan, swimming past
      float Lb = 7.0 + S.x * 3.0, rb0 = 0.55 + S.y * 0.3;
      if (a < 0.78) { float s = b, rb = rb0 * pow(sin(3.14159 * clamp(s * 0.95 + 0.04, 0.0, 1.0)), 0.7) * (1.0 + 0.12 * sin(s * 60.0)), ba = c * TAU;
        p = spine(s, S, Lb) + vec3(0.0, cos(ba) * rb, sin(ba) * rb); q = s; }
      else if (a < 0.93) { float side = d < 0.5 ? -1.0 : 1.0, fl = fract(d * 2.0), sr = 0.3 + c * 0.15, flap = sin(uT * 1.3 + S.x * 5.0) * 0.7;
        p = spine(sr, S, Lb) + vec3(fl * 0.9, sin(flap) * fl * 1.4, side * (rb0 + fl * 2.0)); q = 0.5 + fl * 0.5; }
      else { float v = (d - 0.5) * 1.4; p = spine(1.0, S, Lb) + vec3(c * 1.6, sin(v) * c * 1.3, cos(v * 2.0) * c * 0.3); q = 1.0; }
    } else if (kind == 3) {   // impossible architecture: a Menger frame whose cubes slide, breathe and telescope, rebuilding itself
      float ci = floor(a * 20.0), cnt = 0.0; vec3 g = vec3(0.0);
      for (int i = 0; i < 27; i++) { vec3 gg = vec3(float(i % 3), float((i / 3) % 3), float(i / 9)); float ones = dot(vec3(equal(gg, vec3(1.0))), vec3(1.0)); if (ones >= 2.0) continue; if (cnt == ci) { g = gg; break; } cnt += 1.0; }
      g -= 1.0;
      float ph = h(ci + S.x * 37.0) * TAU, spc = 1.6 + S.y * 0.6, sz = 0.55 + 0.25 * sin(uT * 0.31 + ph * 1.7);
      vec3 cc = g * spc + axv(int(mod(ci + floor(S.z * 3.0), 3.0))) * sin(uT * 0.25 + ph) * 0.7 * step(0.5, h(ci * 1.3 + S.w));
      float e = floor(b * 12.0), t = c * 2.0 - 1.0; int ei = int(e), ax = ei / 4; float u1 = ei % 2 == 0 ? -1.0 : 1.0, u2 = (ei / 2) % 2 == 0 ? -1.0 : 1.0;
      vec3 ep = ax == 0 ? vec3(t, u1, u2) : ax == 1 ? vec3(u1, t, u2) : vec3(u1, u2, t);
      float grow = 0.5 + 0.5 * sin(uT * 0.4 + ph + e);
      ep *= mix(vec3(1.0), vec3(mix(0.25, 1.0, grow)), axv(ax));
      p = cc + ep * sz + (vec3(d, h(d * 7.0), h(d * 3.0)) - 0.5) * 0.03 + vec3(0.0, 0.4, 0.0); q = (g.y + 1.0) * 0.4 + grow * 0.2;
    } else if (kind == 4) {   // gravity well: a luminous sphere; particles stream inward along fixed spiral arms and out of the poles
      float Rs = 0.8 + S.x * 0.4, tilt = 0.25 + S.z * 0.3, arms = 2.0 + floor(S.y * 3.0); vec3 c0 = vec3(0.0, 0.4, 0.0), dp;
      if (a < 0.22) { float z = c * 2.0 - 1.0, th = b * TAU; dp = vec3(sqrt(1.0 - z * z) * cos(th), z, sqrt(1.0 - z * z) * sin(th)) * Rs * (1.0 + uE.x * 0.15); q = 1.0; }
      else if (a < 0.88) { float ph = fract(c + uT * uOrbit * 0.08); tele = ph < uOrbit * 0.08 * uDt * 1.5 + 1e-5;
        float r = mix(Rs * 1.4 + 4.0 + S.w * 2.0, Rs * 1.3, pow(ph, 0.6)), th = floor(b * arms) / arms * TAU + 2.2 * log(r) + (d - 0.5) * 0.5;
        dp = vec3(cos(th) * r, (d - 0.5) * 0.06 * r, sin(th) * r); q = 1.0 - ph * 0.6; }
      else { float side = d < 0.5 ? -1.0 : 1.0, y = fract(c + uT * uOrbit * 0.1) * 4.5; tele = y < 0.05; float th = b * TAU + y * 2.0, rr = 0.08 + y * 0.12;
        dp = vec3(cos(th) * rr, side * (Rs + y), sin(th) * rr); q = 0.9 - y * 0.12; }
      p = c0 + vec3(dp.x, dp.y * cos(tilt) - dp.z * sin(tilt), dp.y * sin(tilt) + dp.z * cos(tilt));
    } else {   // crystal forest: branching trees that grow deeper as the music swells
      float nT = 6.0 + floor(S.x * 6.0), ti = floor(a * nT), t1 = h(ti + S.y * 13.0), t2 = h(ti * 2.3 + S.z * 7.0);
      vec3 pos = vec3((t1 - 0.5) * 9.0, -1.8, (t2 - 0.5) * 6.0), dir = vec3(0.0, 1.0, 0.0), side0 = normalize(vec3(h(ti * 3.3) - 0.5, 0.0, h(ti * 4.4) - 0.5) + 1e-3);
      float len = (1.0 + h(ti * 5.1) * 0.8) * (0.5 + 0.5 * uBloom), lev = min(floor(b * 6.0), floor(2.0 + uBloom * 4.0)), bits = floor(d * 64.0);
      for (int i = 0; i < 6; i++) {
        if (float(i) >= lev) break;
        pos += dir * len;
        float bit = mod(floor(bits / pow(2.0, float(i))), 2.0) * 2.0 - 1.0, ang = (0.45 + 0.2 * h(ti + float(i) * 1.7)) * bit;
        vec3 ax = normalize(cross(dir, side0) + 1e-4);
        dir = normalize(dir * cos(ang) + cross(ax, dir) * sin(ang)); side0 = normalize(cross(ax, dir) + 1e-4); len *= 0.72;
      }
      float t = c; vec3 pr = normalize(cross(dir, vec3(0.3, 0.1, 1.0))), pr2 = cross(dir, pr); float an = floor(h(c * 91.0) * 6.0) / 6.0 * TAU, w = 0.05 * (1.0 - t * 0.6) * (1.0 - lev * 0.12);
      p = pos + dir * len * t + (pr * cos(an) + pr2 * sin(an)) * w; q = (lev + t) / 6.0;
    }
    return vec4(p, q);
  }
  void main() {
    ivec2 id = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(uP, id, 0), V = texelFetch(uV, id, 0);
    float k = float(id.y * uW + id.x), a = h(k * 0.731 + 1.3), b = h(k * 1.37 + 2.1), c = h(k * 2.11 + 3.7), d = h(k * 0.917 + 5.3), w = h(k * 3.17 + 9.1), sw = h(k * 1.93 + 7.7);
    vec3 p = P.xyz, v = V.xyz; bool dust = w < uDust;
    if (uInit > 0.5 || P.w <= 0.0 || any(isnan(p)) || any(isnan(v)) || p.z > 3.0 || length(p) > 45.0) {   // (re)born ahead of you
      p = vec3((a - 0.5) * 18.0, (b - 0.5) * 10.0, -5.0 - c * 24.0); v = vec3(0.0);
    }
    bool nw = sw < uMix;   // each particle moves to the new structure at its own moment: a wave of reorganization
    vec4 T = nw ? shape(uKind, uSeed, a, b, c, d) : shape(uKind0, uSeed0, a, b, c, d);
    vec3 tgt = (nw ? uAnchor : uAnchor0) + T.xyz * uScale;
    float K = dust ? 0.0 : uForm * 9.0;
    vec3 acc = (tgt - p) * K - v * (0.6 + sqrt(K) * 1.1);
    vec3 q3 = p * 0.33 + vec3(0.0, uT * 0.07, uMel);   // turbulence, its flow bent by the melody
    vec3 n1 = vec3(sin(q3.y * 1.3 + sin(q3.z * 0.9)), sin(q3.z * 1.1 + sin(q3.x * 1.2)), sin(q3.x * 1.5 + sin(q3.y * 0.8)));
    acc += vec3(n1.z - n1.y, n1.x - n1.z, n1.y - n1.x) * uTurb * (dust ? 0.4 : 1.5);
    vec3 sd = p - uShock.xyz; float dd = length(sd);   // the beat's shockwave: an expanding shell pushing outward
    acc += sd / max(dd, 0.1) * exp(-pow((dd - uShock.w) / 0.7, 2.0)) * uShockA * 30.0;
    vec3 eh = p - vec3(0.0, 0.0, 0.2); float de = length(eh);   // a little room around your head
    if (de < 1.2) acc += eh / max(de, 0.05) * (1.2 - de) * 18.0;
    v += acc * uDt; float sp = length(v); if (sp > 14.0) { v *= 14.0 / sp; sp = 14.0; }
    p += v * uDt + vec3(0.0, 0.0, uFlowZ * uDt);   // as you travel, the world flows toward you
    if (nw && tele) { p = tgt; v = vec3(0.0); }   // the gravity well's streams jump back to their start
    oP = vec4(p, dust ? 3.0 : 1.0 + clamp(T.w, 0.0, 1.0)); oV = vec4(v, sp);
  }`;
  const ODY_VS = `#version 300 es
  uniform sampler2D uP, uV; uniform int uW; uniform mat4 uVP, uM; uniform float uSize, uView, uPalOff; uniform vec3 uC0, uC1, uC2, uC3, uEyeW;
  out vec3 vC; out float vA;
  ${CymChroma.glsl(false)}
  vec3 pal4(float t) { t = fract(t) * 4.0; float f = fract(t); f = f * f * (3.0 - 2.0 * f);
    return t < 1.0 ? mix(uC0, uC1, f) : t < 2.0 ? mix(uC1, uC2, f) : t < 3.0 ? mix(uC2, uC3, f) : mix(uC3, uC0, f); }
  void main() {
    ivec2 t = ivec2(gl_VertexID % uW, gl_VertexID / uW); vec4 P = texelFetch(uP, t, 0), Vv = texelFetch(uV, t, 0);
    bool dust = P.w > 2.5; float q = dust ? 0.5 : clamp(P.w - 1.0, 0.0, 1.0), e = clamp(Vv.w * 0.22, 0.0, 1.0);
    vec4 w = uM * vec4(P.xyz, 1.0), c = uVP * w; gl_Position = c;
    cF = q;   // flowing color runs up the columns, along the leviathan, out along the branches
    vC = uChroma == 1 ? chroma(q, e, P.xyz * 0.25, mat3(uM) * Vv.xyz, uEyeW - w.xyz) : pal4(q * 0.75 + uPalOff);
    vC *= 0.75 + 0.6 * e;
    if (dust) vC = mix(vec3(0.75, 0.82, 1.0), vC, 0.45);
    if (uSpark == 1) { float sl = spark(sparkF(q, gl_VertexID)); vC *= sl * 1.5; vA *= smoothstep(0.0, 0.08, sl); }   // ordered: low at a structure's base, high at its top
    vA = (dust ? 0.3 : 0.5 + 0.5 * e) * smoothstep(0.15, 0.7, c.w) * (1.0 - smoothstep(24.0, 34.0, c.w));
    gl_PointSize = clamp(uSize * (dust ? 0.6 : 1.0) * uView / max(c.w, 0.05), 1.0, 14.0);
  }`;
  let odyDraw = null;
  class Odyssey {
    constructor(gl, count) {
      this.gl = gl; this.W = 128; this.H = Math.max(1, Math.ceil(count / 128)); this.count = this.W * this.H;
      this.S = mrtPair(gl, this.W, this.H); this.cur = 0; this.vao = gl.createVertexArray(); this.prog = program(gl, FULL_VS, ODY_FS);
      this.t = 0; this.init = true; this.form = 0; this.scatter = 0.6; this.mix = 1; this.secT = 0; this.mel = 0; this.bloom = 0.5; this.lvl = 0; this.eS = 0; this.eL = 0; this.palOff = 0;
      this.shock = { c: [0, 0, -6], r: 99, a: 0 }; this.lastShock = 0;
      this.kind = 'temple'; this.seed = this.rs(); this.anchor = [0, 0, -6.5]; this.kind0 = this.kind; this.seed0 = this.seed; this.anchor0 = this.anchor.slice(); this.started = false;
    }
    rs() { return [Math.random(), Math.random(), Math.random(), Math.random()]; }
    pick(P) { const on = ODY_KINDS.filter(k => !P.kinds || P.kinds[k] !== false), pool = on.length ? on : ODY_KINDS, c = pool.filter(k => k !== this.kind); const l = c.length ? c : pool; return l[Math.floor(Math.random() * l.length)]; }
    get name() { return ODY_NAMES[this.kind]; }
    // the current structure scatters; the next gathers (in place, or ahead of you while you travel)
    next(P, ahead) {
      this.kind0 = this.kind; this.seed0 = this.seed; this.anchor0 = this.anchor.slice(); this.mix = 0;
      this.kind = this.pick(P); this.seed = this.rs(); this.secT = 0; this.scatter = 1;
      this.anchor = ahead ? [0, 0, -12] : this.anchor[2] < -4 ? this.anchor.slice() : [0, 0, -6.5];
      this.shock = { c: [this.anchor0[0], this.anchor0[1] + 0.4, this.anchor0[2]], r: 0.3, a: 1.2 * (P.shock ?? 1) };
      return this.name;
    }
    update(dt, F, P, pal) {
      const gl = this.gl; dt = Math.min(0.033, dt); this.t += dt;
      if (!this.started) { this.started = true; this.kind = this.pick(P); this.kind0 = this.kind; }
      const e = F.e, lvl = F.level || 0, kS = 1 - Math.exp(-dt / 1), kL = 1 - Math.exp(-dt / 10);
      this.lvl += (lvl - this.lvl) * (1 - Math.exp(-dt / 0.4)); this.eS += (lvl - this.eS) * kS; this.eL += (lvl - this.eL) * kL;
      // travel: the structures move toward you; pass one and the next gathers ahead
      const travel = (P.travel || 0) * (P.musicTravel ? 0.4 + 1.2 * lvl : 1);
      this.anchor[2] += travel * dt; this.anchor0[2] += travel * dt; this.shock.c[2] += travel * dt;
      if (travel > 0.01 && this.anchor[2] > 2.0) this.toast = this.next(P, true);
      // sections: a jump in energy after a while, or a long enough stretch (64 beats when the tempo is known)
      this.secT += dt;
      const bpm = CymChroma.S.bpm, maxHold = P.change === 'timer' ? P.every : bpm ? Math.max(25, Math.min(75, 64 * 60 / bpm)) : 45;
      if (P.change === 'timer' && this.secT > P.every) this.toast = this.next(P, travel > 0.01 && this.anchor[2] > -4);
      else if (P.change === 'music' && this.secT > 16 / (F.mindMaps?.scene ?? 1) && ((F.beat && this.eS > this.eL * 1.35 + 0.05) || this.secT > maxHold / (F.mindMaps?.scene ?? 1))) this.toast = this.next(P, travel > 0.01 && this.anchor[2] > -4);
      this.mix = Math.min(1, this.mix + dt / 5);
      this.scatter = Math.max(0, this.scatter - dt * 0.35);
      // the music holds it together: loudness and bass tighten, quiet passages loosen into a cloud
      const hold = (P.cohesion ?? 1) * (0.3 + 0.7 * Math.min(1, this.lvl * 2.2)) * (0.7 + 0.8 * e[0]) * (1 + 0.35 * MX.ahead(F));   // it gathers itself just before a hit
      this.form += (hold * (1 - this.scatter * 0.85) - this.form) * (1 - Math.exp(-dt / 0.5));
      // tension unsettles the structure; a resolution lets it settle back into clean form at once
      if (MX.resolve(F)) this.calm = 1; this.calm = Math.max(0, (this.calm || 0) - dt / 1.5);
      const turb = (P.turb ?? 1) * (0.15 + 0.5 * e[2] + this.scatter * 2.5 + (1 - Math.min(1, this.lvl * 2.2)) * 0.4 + MX.tension(F) * 1.3) * (1 - 0.75 * this.calm);
      this.bloom += (0.3 + 0.7 * Math.min(1, lvl * 1.6 + e[0] * 0.3 + MX.pad(F) * 0.5) - this.bloom) * (1 - Math.exp(-dt / 1.5));   // pads swell the glow slowly
      this.mel += dt * (0.15 + e[2] * 0.6 + e[3] * 0.4) * 0.35 + ((F.hue ?? 0.7) - 0.7) * dt * 0.5;
      this.palOff += dt * 0.01 + ((F.hue ?? 0.7) - 0.7) * dt * 0.05 + (MX.call(F) - MX.resp(F)) * dt * 0.12;   // the two voices pull the colors opposite ways as they take turns
      // musical memory: when a motif returns, the structure it first appeared with returns too
      const mo = MX.motif(F); if (mo >= 0 && mo !== this.lastMotif) { this.lastMotif = mo; this.motifKind = this.motifKind || {};
        const k = this.motifKind[mo]; if (k && k !== this.kind && this.secT > 6 && (!P.kinds || P.kinds[k] !== false)) { this.next(P, travel > 0.01 && this.anchor[2] > -4); this.kind = k; this.toast = this.name; } else if (!k) this.motifKind[mo] = this.kind; }
      if (F.beat && this.t - this.lastShock > 0.35 && (P.shock ?? 1) > 0) { this.lastShock = this.t; this.shock = { c: [this.anchor[0], this.anchor[1] + 0.4, this.anchor[2]], r: 0.3, a: Math.min(1, (F.punch || 3) / 4) * (P.shock ?? 1) }; this.shockA0 = this.shock.a; }
      const eg = MX.echo(F); if (eg > 0 && (P.shock ?? 1) > 0) this.shock = { c: this.shock.c.slice(), r: 0.3, a: (this.shockA0 || 1) * eg };   // an echo: the shockwave sets out again, fainter
      this.shock.r += dt * 7; this.shock.a *= Math.exp(-dt / MX.tau(F, 'kick', 0.5, 4, 0.25, 1.4));
      this.pal = pal || (PALETTES[P.palette] || PALETTES.psychedelic).map(hex3);
      // one physics step on the GPU
      const pr = this.prog, u = pr.u, src = this.S[this.cur], dst = this.S[1 - this.cur], K = ODY_KINDS;
      gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(pr.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, this.W, this.H);
      bindTex(gl, 0, src.p); bindTex(gl, 1, src.v); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uV, 1); gl.uniform1i(u.uW, this.W);
      gl.uniform1i(u.uKind, K.indexOf(this.kind)); gl.uniform1i(u.uKind0, K.indexOf(this.kind0)); gl.uniform4fv(u.uSeed, this.seed); gl.uniform4fv(u.uSeed0, this.seed0);
      gl.uniform3fv(u.uAnchor, this.anchor); gl.uniform3fv(u.uAnchor0, this.anchor0); gl.uniform1f(u.uMix, this.mix); gl.uniform1f(u.uScale, (P.scale ?? 1) * (1 + 0.16 * MX.ease(this, 'cont', MX.contour(F), dt, 0.6)));   // a rising melody opens the structure, a falling one draws it in
      gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uT, this.t); gl.uniform1f(u.uForm, this.form); gl.uniform1f(u.uTurb, turb); gl.uniform1f(u.uFlowZ, travel);
      gl.uniform1f(u.uMel, this.mel); gl.uniform1f(u.uBloom, this.bloom); gl.uniform1f(u.uOrbit, P.orbit ?? 0.35); gl.uniform1f(u.uDust, P.dust === false ? 0 : 0.12);
      gl.uniform1f(u.uInit, this.init ? 1 : 0); gl.uniform4fv(u.uE, e); gl.uniform4f(u.uShock, ...this.shock.c, this.shock.r); gl.uniform1f(u.uShockA, this.shock.a);
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur; this.init = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    draw(R, view, VP, V) {
      const gl = this.gl, s = this.S[this.cur], P = V.visP || {};
      if (!odyDraw) odyDraw = program(gl, ODY_VS, PT_FS);
      const u = odyDraw.u; gl.useProgram(odyDraw.p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); CymChroma.bind(gl, u);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, V.model); gl.uniform1i(u.uW, this.W);
      gl.uniform1f(u.uSize, 0.04 * (P.size ?? 1) * V.scale); gl.uniform1f(u.uView, view.pxScale); gl.uniform1f(u.uPalOff, this.palOff);
      const c = this.pal || PALETTES.psychedelic.map(hex3); gl.uniform3fv(u.uC0, c[0]); gl.uniform3fv(u.uC1, c[1]); gl.uniform3fv(u.uC2, c[2]); gl.uniform3fv(u.uC3, c[3]);
      gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uGlow, V.glow);
      bindTex(gl, 0, s.p); bindTex(gl, 1, s.v); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uV, 1);
      gl.bindVertexArray(R.empty); gl.drawArrays(gl.POINTS, 0, this.count);
      gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  // ---------- Op-Art Pulse: a starburst of thin rays with split-color fringes ----------
  // Pure shader, nothing simulated. Each ray is drawn three times, a hair apart, as red, green and blue; subtracted from
  // a pale ground that gives cyan, blue, black, red and yellow fringes, added on black it glows like separated light.
  // Lobes and pulses travelling outward bend the rays; the pattern itself never turns. Stripes finer than a pixel fade
  // to their average instead of shimmering.
  const OP_FS = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform float uN, uSplit, uThin, uContrast, uRing, uBass, uTwist, uWarp, uWarpPh, uLightMul, uPulse; uniform int uDay; uniform vec3 uRim, uC0, uC1, uC2;
  uniform int uStyle; uniform float uZ, uFork, uHW, uFD, uGrowR, uAlpha;
  // Nervous System
  uniform float uCx, uWarpA, uShim, uMelPh, uT, uFreqAmt, uBaseI; uniform vec4 uPul[6], uRip[4], uHarm[3]; uniform vec3 uK0, uK1, uK2, uK3; uniform sampler2D uStereo;
  ${CymChroma.glsl(true)}
  float ln(float ph, float fw, float k) {
    float v = pow(0.5 + 0.5 * cos(ph), k), avg = 0.56 / sqrt(k);
    return mix(avg, v, clamp(1.4 - fw * sqrt(k) / 5.0, 0.0, 1.0));
  }
  // Mitosis: straight rays that fork into straight Ys. In octave n of the radius (n = floor(log2 r) + 5, from the
  // innermost 1/32 out to the rim) there are uN * 2^n rays, so the spacing stays even all the way out; just past the
  // start of each octave every ray forks into a straight Y. Everything beyond the growth front uGrowR is not there yet.
  const float PI = 3.14159265;
  float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
  vec2 pol(float r, float a) { return vec2(cos(a), sin(a)) * r; }
  float mitoCov(vec2 p, float px) {
    float r = max(length(p), 1e-4), th = atan(p.y, p.x), u = log2(r) - uZ + 5.0, n = max(floor(u), 0.0), f = u - n;
    float N = uN * exp2(n), dc = 2.0 * PI / N, rs = exp2(n + uZ - 5.0), re = exp2(n + uZ - 5.0 + uFork), i = floor(th / dc), d = 1e9;
    bool fork = f < uFork && u >= 1.0;
    for (int k = -1; k <= 1; k++) {
      float ci = i + float(k), ac = (ci + 0.5) * dc, ap = (floor(ci * 0.5) + 0.5) * 2.0 * dc;
      d = min(d, fork ? segD(p, pol(rs, ap), pol(re, ac)) : r * abs(sin(th - ac)));
    }
    float cov = 1.0 - smoothstep(uHW - px, uHW + px, d), sp = r * dc;
    cov = mix(clamp(2.0 * uHW / max(sp, 1e-5), 0.0, 1.0), cov, smoothstep(2.0 * px, 4.0 * px, sp));   // too dense to draw: its average
    return cov * smoothstep(uGrowR + px * 2.0, uGrowR - px * 2.0, r) * uAlpha;                      // not grown yet
  }
  // Nervous System: the same straight forking rays, but how many times they fork follows the music's long-term energy
  // (uCx, fractional: the newest fork opens gradually). Beyond that the rays run on unforked.
  float nsCov(vec2 p, float px) {
    float r = max(length(p), 1e-4), th = atan(p.y, p.x), u = log2(r) - uZ + 5.0, n = max(floor(u), 0.0), f = u - n;
    float Cf = floor(uCx), sp = fract(uCx), L = min(n, Cf + 1.0);
    float N = uN * exp2(L), dc = 2.0 * PI / N, i = floor(th / dc), d = 1e9;
    bool partial = L > Cf + 0.5, fork = n == L && f < uFork && L >= 1.0;
    float rs = exp2(n + uZ - 5.0), re = exp2(n + uZ - 5.0 + uFork);
    for (int k = -1; k <= 1; k++) {
      float ci = i + float(k), ac = (ci + 0.5) * dc, ap = (floor(ci * 0.5) + 0.5) * 2.0 * dc, a = partial ? mix(ap, ac, sp) : ac;
      d = min(d, fork ? segD(p, pol(rs, ap), pol(re, a)) : r * abs(sin(th - a)));
    }
    float cov = 1.0 - smoothstep(uHW - px, uHW + px, d), spc = r * dc;
    return mix(clamp(2.0 * uHW / max(spc, 1e-5), 0.0, 1.0), cov, smoothstep(2.0 * px, 4.0 * px, spc));
  }
  vec3 kpal(float t) { t = fract(t) * 4.0; float f = smoothstep(0.0, 1.0, fract(t));
    return t < 1.0 ? mix(uK0, uK1, f) : t < 2.0 ? mix(uK1, uK2, f) : t < 3.0 ? mix(uK2, uK3, f) : mix(uK3, uK0, f); }
  vec2 rotp(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  void main() {
    float r = length(vP);
    if (r > 1.06) discard;
    if (r > 1.0) { o = vec4(uRim * (0.6 + 0.4 * smoothstep(1.06, 1.0, r)) * uLightMul, 1.0); return; }
    if (uStyle == 2) {
      float th0 = atan(vP.y, vP.x), sym = uN;
      // elastic bending (sub-bass, springing back) and snare ripples, both with the pattern's own symmetry
      float wa = uWarpA * sin(PI * min(r, 1.0)) * sin(sym * th0) * 0.05;
      for (int k = 0; k < 4; k++) wa += uRip[k].y * exp(-pow((r - uRip[k].x) / 0.05, 2.0)) * sin(sym * 2.0 * th0) * 0.05;
      vec2 q = rotp(vP, -wa);
      float px = length(fwidth(vP)) * 0.7, sh = uFD / max(r, 1e-3);
      float cg = nsCov(q, px), cr = uFD > 0.0 ? nsCov(rotp(q, sh), px) : cg, cb = uFD > 0.0 ? nsCov(rotp(q, -sh), px) : cg;
      // frequency spokes: the left half plays the left channel, the right half the right, bass at the top, treble at the bottom
      float fa = abs(atan(vP.x, vP.y)) / PI, spec = mix(texture(uStereo, vec2(fa, 0.25)).r, texture(uStereo, vec2(fa, 0.75)).r, smoothstep(-0.06, 0.06, vP.x));
      float li = uBaseI + uFreqAmt * spec;
      // melody: the slow gradient travelling out along the branches; currents: one color wave per band, crossing and blending
      vec3 base = uChroma == 1 ? cLut(r * 0.8 - uMelPh) : kpal(r * 0.8 - uMelPh), cur = vec3(0.0);
      for (int b = 0; b < 3; b++) { float w = 0.5 + 0.5 * sin(6.2832 * (r * uHarm[b].w - uHarm[b].x) + 0.6 * sin(sym * th0));
        cur += pow(w, 3.0) * uHarm[b].y * (uChroma == 1 ? cLut(float(b) * 0.33 + 0.15) : (b == 0 ? uK1 : b == 1 ? uK2 : uK3)); }
      // kick waves: rings of energy running out along every branch
      float pw = 0.0; for (int k = 0; k < 6; k++) pw += uPul[k].y * exp(-pow((r - uPul[k].x) / 0.045, 2.0));
      vec3 lc = (base * 0.55 + cur) * li + (uChroma == 1 ? cLut(0.9) : uK0) * pw * 0.9;
      // hi-hats: a fine shimmer along the lines
      lc += vec3(pow(0.5 + 0.5 * sin(r * 420.0 + uT * 37.0) * sin(th0 * 90.0 - uT * 23.0), 10.0)) * uShim * 0.35;
      lc = min(lc, vec3(1.3));
      vec3 cov = vec3(cr, cg, cb) * uContrast, col;
      if (uDay == 1) col = mix(vec3(0.86, 0.9, 0.97), lc * 0.75, cov); else col = lc * cov * 1.15;
      o = vec4(col * smoothstep(1.0, 0.985, r) * uLightMul, 1.0); return;
    }
    if (uStyle == 1) {
      float px = length(fwidth(vP)) * 0.7, sh = uFD / max(r, 1e-3);   // the fringes: the same lines a hair to either side
      float m1 = mitoCov(rotp(vP, sh), px), m0 = mitoCov(vP, px), m2 = mitoCov(rotp(vP, -sh), px);
      vec3 cA = uC0, c0 = uC1, cB = uC2;
      if (uChroma == 1) { float q = clamp(r, 0.0, 1.0); cF = r; cA = chroma(q, uBass, vec3(vP.x, 0.0, vP.y), vec3(0.0), vec3(0.0));
        cF = r + 0.12; c0 = chroma(fract(q + 0.12), uBass, vec3(vP.x, 0.0, vP.y), vec3(0.0), vec3(0.0)); cF = r + 0.24; cB = chroma(fract(q + 0.24), uBass, vec3(vP.x, 0.0, vP.y), vec3(0.0), vec3(0.0)); }
      float tip = exp(-pow((r - uGrowR) / 0.025, 2.0)) * m0 * 1.5;   // the growing tips glow
      vec3 lit = (cA * m1 + c0 * m0 + cB * m2) * uContrast + c0 * tip * (uDay == 1 ? 0.0 : 1.0), col;
      if (uDay == 1) col = vec3(0.86, 0.9, 0.97) * clamp(1.0 - lit, 0.0, 1.0); else col = lit * 1.15;
      o = vec4(col * smoothstep(1.0, 0.985, r) * uLightMul, 1.0); return;
    }
    float rr = max(r * (1.0 - 0.07 * uBass), 1e-3), th = atan(vP.y, vP.x);
    float B = uWarp * (2.2 * sin(3.0 * th + uWarpPh) * rr + 0.9 * sin(5.0 * th - uWarpPh * 0.7 + rr * 3.0) * rr)
            + uTwist * uN * 0.12 * log(rr)
            + uPulse * (0.6 + uBass * 3.5) * sin(rr * 9.0 - uRing) * rr;
    float ph = uN * th + B;
    // how fast the stripes change per pixel, measured twice with the angle's wrap-around in different places so the seam never shows
    float ph2 = uN * (atan(-vP.y, -vP.x) + 3.14159265) + B, fw = min(fwidth(ph), fwidth(ph2));
    float k = mix(1.5, 14.0, uThin), d = uSplit;
    float m1 = ln(ph + d, fw, k), m0 = ln(ph, fw, k), m2 = ln(ph - d, fw, k);
    vec3 cA = uC0, c0 = uC1, cB = uC2;
    if (uChroma == 1) { float q = clamp(r, 0.0, 1.0);   // flowing color travels outward along the rays
      cF = r; cA = chroma(q, uBass, vec3(vP.x, 0.0, vP.y), vec3(0.0), vec3(0.0));
      cF = r + 0.12; c0 = chroma(fract(q + 0.12), uBass, vec3(vP.x, 0.0, vP.y), vec3(0.0), vec3(0.0));
      cF = r + 0.24; cB = chroma(fract(q + 0.24), uBass, vec3(vP.x, 0.0, vP.y), vec3(0.0), vec3(0.0)); }
    vec3 lit = cA * m1 + c0 * m0 + cB * m2, mean = (cA + c0 + cB) * 0.56 / sqrt(k), col;
    if (uDay == 1) { vec3 bg = vec3(0.86, 0.9, 0.97); col = bg * clamp(1.0 - mix(mean, lit, uContrast), 0.0, 1.0); }
    else col = mix(mean, lit, uContrast) * 1.15;
    col *= smoothstep(1.0, 0.985, r);
    o = vec4(col * uLightMul, 1.0);
  }`;
  let opProg = null, opVao = null;
  class OpArt {
    constructor(gl) { this.gl = gl; this.ring = 0; this.wph = 0; this.bass = 0; this.flare = 0; this.twist = 0; this.thin = 0.5; this.kick = 0; this.gL = -5.2; this.alpha = 1; this.ph = 'grow';
      this.pul = []; this.rip = []; this.harm = [{ ph: 0, a: 0 }, { ph: 0, a: 0 }, { ph: 0, a: 0 }]; this.wx = 0; this.wv = 0; this.cx = 2; this.eLong = 0; this.mel = 0; this.mpc = [1, 0]; this.shim = 0;
      this.pe = [0, 0, 0, 0]; this.snT = 0; this.spec = new Uint8Array(256); this.sv = new Float32Array(256); this.top = -60; }
    update(dt, F, P, pal) {
      dt = Math.min(0.05, dt); const e = F.e, lvl = F.level || 0, re = P.react ?? 1, k = 1 - Math.exp(-dt / 0.15);
      this.bass += (e[0] * re - this.bass) * k;
      if (F.beat) this.flare = Math.max(this.flare, Math.min(1, (F.punch || 3) / 4) * re);
      this.flare = Math.max(this.flare, MX.echo(F) * re);   // echoes flare again, fainter
      this.flare *= Math.exp(-dt * 3);                        // eases off over about a third of a second, never snaps
      this.ring += dt * (P.speed ?? 0.4) * (0.4 + lvl * 1.6) * 4;   // pulses travel outward faster when it's loud
      this.wph += dt * (0.05 + e[2] * 0.25 * re);
      this.twist += ((P.twist ?? 0) + (e[2] - 0.5) * 0.25 * re - this.twist) * (1 - Math.exp(-dt / 0.8));
      this.thin += (Math.min(1, (P.thin ?? 0.5) + e[3] * 0.25 * re) - this.thin) * (1 - Math.exp(-dt / 0.3));
      // mitosis: the lines grow outward an octave at a time (log2 of the front's radius), splitting as they go; beats
      // push the growth forward a little, eased in. Grown to the rim: hold, fade gently, grow again.
      if (F.beat) this.kick += 0.08 * re;
      const kd = this.kick * (1 - Math.exp(-dt / 0.25)); this.kick -= kd;
      if (P.cycle === false) { this.gL = 0.2; this.alpha = 1; this.ph = 'grow'; }
      else if (this.ph === 'grow') { this.gL += dt * (P.grow ?? 0.3) * (0.25 + lvl * 1.5) + kd; if (this.gL > 0.1) { this.ph = 'hold'; this.ht = 0; } }
      else if (this.ph === 'hold') { this.ht += dt; if (this.ht > (P.hold ?? 4)) this.ph = 'fade'; }
      else { this.alpha -= dt / 1.5; if (this.alpha <= 0) { this.alpha = 1; this.gL = -5.2; this.ph = 'grow'; } }
      if (P.style === 'nerve') this.nerve(dt, F, P);
      this.pal = pal; this.P = P;
    }
    // Nervous System: each musical element drives one response, each with its own amount and its own speed
    nerve(dt, F, P) {
      const N = P.nerve || {}, el = k => N[k] || {}, on = k => el(k).on !== false, amt = k => el(k).amt ?? 1, spd = (k, d) => el(k).spd ?? d;
      const e = F.e, lvl = F.level || 0, A = CymAudio.A, spec = F.spec || [];
      // rises over the last ~0.1 s: a kick lifts the bass, a snare the mids and highs
      const H = this.hist || (this.hist = []); H.push(e.slice()); if (H.length > 7) H.shift();
      const lo = k => Math.min(...H.map(x => x[k])), dB = e[0] - lo(0), dHi = Math.max(e[2] - lo(2), e[3] - lo(3));
      // kick: an outward wave
      const exact = F.kick !== undefined;   // lookahead timing: kicks, snares and hi-hats found at their exact samples
      const isKick = exact ? F.kick > 0 : F.beat && (dB > 0.08 || dB >= dHi);
      // musical intelligence (when it's listening): waves live as long as this track's sounds ring, echoes repeat them
      const Mi = F.mind, mm = F.mindMaps || {}, Ms = typeof CymMind !== 'undefined' ? CymMind.S : null;
      const kTau = Mi && Ms.decay.kick && (mm.envelopes ?? 1) > 0 ? Math.max(0.5, Math.min(2.6, Ms.decay.kick * 6)) : 1.4;
      const sTau = Mi && Ms.decay.snare && (mm.envelopes ?? 1) > 0 ? Math.max(0.25, Math.min(1.5, Ms.decay.snare * 4)) : 0.6;
      if (isKick && on('kick')) { this.pul.push({ r: 0.02, a: Math.min(1, 0.4 + (F.punch || 3) / 6) * amt('kick') }); if (this.pul.length > 6) this.pul.shift(); }
      if (Mi && Mi.ev.echo && (mm.echo ?? 1) > 0 && on('kick')) {   // an echo: a fainter copy of the last wave or ripple sets out again
        const g = Math.pow(0.62, Mi.ev.echo.gen) * (mm.echo ?? 1);
        if (Mi.ev.echo.kind === 'kick' || !this.rip.length) { this.pul.push({ r: 0.02, a: g * amt('kick') }); if (this.pul.length > 6) this.pul.shift(); }
        else { this.rip.push({ r: 0.05, a: g * amt('snare') }); if (this.rip.length > 4) this.rip.shift(); } }
      for (const q of this.pul) { q.r += dt * 0.45 * spd('kick', 1); q.a *= Math.exp(-dt / kTau); }
      this.pul = this.pul.filter(q => q.r < 1.2 && q.a > 0.02);
      // snare: a ripple that displaces the branches as it passes
      this.snT -= dt;
      if (on('snare') && this.snT <= 0 && (exact ? F.snare > 0 : (F.beat && !isKick && dHi > 0.12) || (dHi > 0.4 && dB < 0.1))) { this.snT = 0.2; this.rip.push({ r: 0.05, a: amt('snare') }); if (this.rip.length > 4) this.rip.shift(); }
      for (const q of this.rip) { q.r += dt * 0.6 * spd('snare', 1); q.a *= Math.exp(-dt / sTau); }
      this.rip = this.rip.filter(q => q.r < 1.2 && q.a > 0.02);
      // sub-bass: a spring that sub-bass pushes and that swings back (speed = how stiff)
      // the spring is pushed by sub-bass surges above its recent level, so between them it settles back to straight
      let sub = 0; for (let i = 0; i < 5; i++) sub += spec[i] || 0; sub /= 5;
      this.subAvg = (this.subAvg ?? sub) + (sub - (this.subAvg ?? sub)) * (1 - Math.exp(-dt / 1.5));
      const kk = Math.pow(2 * Math.PI * 0.9 * spd('sub', 1), 2), force = on('sub') ? Math.max(0, sub - this.subAvg) * 4 * amt('sub') * kk * 0.5 : 0;
      // tension pulls the branches out of true; a resolution lets them spring back into symmetry
      const tens = Mi ? Mi.tension * (mm.tension ?? 1) : 0; this.tens = (this.tens || 0) + (tens - (this.tens || 0)) * (1 - Math.exp(-dt / (Mi && Mi.ev.resolve ? 0.08 : 0.8)));
      if (Mi && Mi.ev.resolve) { this.wv *= 0.2; this.tens *= 0.3; }
      this.wv += (force + this.tens * kk * 0.18 - kk * this.wx - 2 * 0.35 * Math.sqrt(kk) * this.wv) * dt; this.wx += this.wv * dt;
      // hi-hats: shimmer from the rise of the top band, fading quickly
      this.shim = Math.min(1, Math.max(on('hats') ? (Mi && (mm.envelopes ?? 1) > 0 ? Mi.hatSpark : exact ? (F.hat || 0) * 0.9 : Math.max(0, e[3] - lo(3)) * 2.5) * amt('hats') : 0, this.shim * Math.exp(-dt / (0.12 * spd('hats', 1)))));
      // currents: three bands, three color waves at their own speeds and directions
      const bands = [e[1], e[2], (spec[44] + spec[48] + spec[52]) / 3 || e[3]], dir = [1, -1, 1];
      // pads widen the slow color field; the call (low voice) and the response (high voice) each own a current and take turns
      if (Mi) { const pd = Mi.pad * (mm.pads ?? 1), cr = mm.call ?? 1; bands[0] = Math.max(bands[0] * (1 - 0.5 * cr), Mi.roleA * cr, pd * 0.7); bands[1] = Math.max(bands[1], pd); bands[2] = Math.max(bands[2] * (1 - 0.5 * cr), Mi.roleB * cr); }
      this.harm.forEach((h, b) => { h.a += ((on('currents') ? bands[b] * amt('currents') : 0) - h.a) * (1 - Math.exp(-dt / 0.25)); h.ph += dt * dir[b] * (0.12 + h.a * 0.5) * spd('currents', 1); });
      // melody: the gradient drifts outward and glides toward the pitch of the melody
      const f0 = A && A.voiced && A.f0 > 0 ? A.f0 : (A && A.dom) || 0;
      if (on('melody') && f0 > 60 && lvl > 0.05) { const pc = Math.log2(f0 / 261.63) % 1 * 2 * Math.PI, k2 = 1 - Math.exp(-dt / (0.6 / spd('melody', 1))); this.mpc[0] += (Math.cos(pc) - this.mpc[0]) * k2; this.mpc[1] += (Math.sin(pc) - this.mpc[1]) * k2; }
      this.mel += dt * 0.04 * spd('melody', 1);
      this.melPh = this.mel + (on('melody') ? Math.atan2(this.mpc[1], this.mpc[0]) / (2 * Math.PI) * amt('melody') : 0);
      // phrases: branching complexity follows the energy of the last few bars
      this.eLong += (lvl - this.eLong) * (1 - Math.exp(-dt / (8 / spd('phrase', 1))));
      const cT = on('phrase') ? 1.2 + Math.min(1, this.eLong * 1.8 * amt('phrase')) * 3.6 : 4;
      this.cx += (cT - this.cx) * (1 - Math.exp(-dt / 3));
      // breathing: the branching center expands and contracts over 4, 8 or 16 beats
      const S = CymChroma.S, per = N.breathBeats || 8;
      this.breath = on('breath') ? amt('breath') * 0.35 * Math.sin(2 * Math.PI * (S.bpm ? S.beatPh / per : this.t2 / (per * 0.5))) : 0;
      if (Mi) {   // a rising melody opens the pattern outward, a falling one draws it in; it gathers itself just before a kick
        this.cont = (this.cont || 0) + (Mi.contour * (mm.contour ?? 1) * 0.3 - (this.cont || 0)) * (1 - Math.exp(-dt / 0.5));
        this.breath += this.cont - Mi.ahead * 0.12 * (mm.envelopes ?? 1); }
      this.t2 = (this.t2 || 0) + dt;
      // stereo spectrum for the frequency spokes: each channel's bands against the loudest lately
      if (A && A.stL) { let mx = -200; for (let i = 0; i < 128; i++) mx = Math.max(mx, A.stL[i], A.stR[i]); this.top = Math.max(mx, this.top - 8 * dt);
        const rel = Math.exp(-dt / (0.15 * spd('spokes', 1)));
        for (let i = 0; i < 256; i++) { const v = i < 128 ? A.stL[i] : A.stR[i - 128], x = A.active ? Math.pow(Math.max(0, Math.min(1, (v - (this.top - 36)) / 36)), 1.4) : 0;
          this.sv[i] = Math.max(x, this.sv[i] * rel); this.spec[i] = Math.min(255, this.sv[i] * 255); } }
    }
    draw(R, view, VP, V) {
      const gl = this.gl, P = this.P || {};
      if (!opProg) { opProg = program(gl, WIN_VS, OP_FS); opVao = gl.createVertexArray(); const b = gl.createBuffer(); gl.bindVertexArray(opVao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null); }
      const u = opProg.u; gl.useProgram(opProg.p); gl.disable(gl.BLEND); CymChroma.bind(gl, u);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, V.model);
      gl.uniform1f(u.uN, Math.round(P.spokes ?? 96)); gl.uniform1f(u.uSplit, (P.split ?? 1) * (0.55 + this.flare * 0.9)); gl.uniform1f(u.uThin, this.thin); gl.uniform1f(u.uContrast, P.contrast ?? 0.85);
      gl.uniform1f(u.uRing, this.ring); gl.uniform1f(u.uBass, this.bass); gl.uniform1f(u.uTwist, this.twist); gl.uniform1f(u.uWarp, P.warp ?? 1); gl.uniform1f(u.uWarpPh, this.wph); gl.uniform1f(u.uPulse, P.pulse ?? 1);
      gl.uniform1i(u.uStyle, P.style === 'mitosis' ? 1 : P.style === 'nerve' ? 2 : 0);
      if (P.style === 'nerve') {
        const N = P.nerve || {}, pl = new Float32Array(24), rp = new Float32Array(16), hm = new Float32Array(12);
        (this.pul || []).forEach((q, k) => { pl[k * 4] = q.r; pl[k * 4 + 1] = q.a; }); (this.rip || []).forEach((q, k) => { rp[k * 4] = q.r; rp[k * 4 + 1] = q.a; });
        (this.harm || []).forEach((h, k) => { hm[k * 4] = h.ph; hm[k * 4 + 1] = h.a; hm[k * 4 + 3] = [3, 5, 8][k]; });
        gl.uniform4fv(u.uPul, pl); gl.uniform4fv(u.uRip, rp); gl.uniform4fv(u.uHarm, hm);
        gl.uniform1f(u.uCx, this.cx); gl.uniform1f(u.uWarpA, this.wx); gl.uniform1f(u.uShim, Math.min(1, this.shim)); gl.uniform1f(u.uMelPh, this.melPh || 0); gl.uniform1f(u.uT, this.t2 || 0);
        gl.uniform1f(u.uFreqAmt, N.spokes?.on === false ? 0 : 0.9 * (N.spokes?.amt ?? 1)); gl.uniform1f(u.uBaseI, N.spokes?.on === false ? 1 : 0.4);
        const K = (this.pal && this.pal.length >= 4 ? this.pal : (P.mode === 'night' ? [[1, 0.95, 0.85], [0.1, 0.95, 0.85], [0.95, 0.25, 0.9], [1, 0.65, 0.15]] : [[0.1, 0.1, 0.25], [0.0, 0.55, 0.6], [0.6, 0.1, 0.55], [0.75, 0.4, 0.0]]));
        gl.uniform3fv(u.uK0, K[0]); gl.uniform3fv(u.uK1, K[1]); gl.uniform3fv(u.uK2, K[2]); gl.uniform3fv(u.uK3, K[3]);
        if (!this.stTex) { this.stTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, this.stTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 2, 0, gl.RED, gl.UNSIGNED_BYTE, this.spec);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, this.stTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 2, gl.RED, gl.UNSIGNED_BYTE, this.spec); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uStereo, 9);
      } gl.uniform1f(u.uZ, P.style === 'nerve' ? (this.breath || 0) : 0.0); gl.uniform1f(u.uGrowR, Math.pow(2, this.gL)); gl.uniform1f(u.uAlpha, Math.max(0, this.alpha)); gl.uniform1f(u.uFork, P.fork ?? 0.3);
      gl.uniform1f(u.uHW, 0.0022 * (0.6 + (1 - this.thin) * 1.2) * (1 + this.bass * 0.5)); gl.uniform1f(u.uFD, 0.0038 * (P.split ?? 0.8) * (0.7 + this.flare * 1.2));
      gl.uniform1i(u.uDay, P.mode === 'night' ? 0 : 1); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform3fv(u.uRim, [0.09, 0.1, 0.13]);
      gl.uniform3fv(u.uC0, [1, 0, 0]); gl.uniform3fv(u.uC1, [0, 1, 0]); gl.uniform3fv(u.uC2, [0, 0, 1]);
      gl.bindVertexArray(opVao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null);
    }
  }

  // ---------- Plasma Ball ----------
  // A glass sphere with a glowing electrode at its heart. Jagged filaments crawl from the core to the glass, their
  // ends wandering, drifting upward and pushing each other apart like the real thing. Each filament listens to its own
  // slice of the spectrum; bass thickens them and swells the core, beats fork fresh lightning, treble makes them crackle.
  // In VR, bring a controller to the glass and the nearest filaments reach for it. Nothing turns by itself.
  const PLASMA_PALS = { classic: [[1, 0.88, 1], [0.95, 0.35, 1], [0.45, 0.3, 1]], neon: [[0.9, 1, 0.92], [0.3, 1, 0.5], [0.1, 0.6, 1]], fire: [[1, 0.95, 0.8], [1, 0.55, 0.15], [1, 0.15, 0.3]],
    ice: [[1, 1, 1], [0.5, 0.85, 1], [0.3, 0.4, 1]], aurora: [[0.9, 1, 1], [0.2, 1, 0.7], [0.8, 0.3, 1]] };
  const GLASS_VS = `#version 300 es
  layout(location = 0) in vec3 aP; uniform mat4 uVP, uM; uniform float uR; out vec3 vN, vW;
  void main() { vec4 w = uM * vec4(aP * uR, 1.0); vW = w.xyz; vN = mat3(uM) * aP; gl_Position = uVP * w; }`;
  const GLASS_FS = `#version 300 es
  precision highp float; in vec3 vN, vW; out vec4 o; uniform vec3 uEye, uTint; uniform float uLightMul, uAmt; uniform int uMode;
  void main() {
    vec3 n = normalize(vN), v = normalize(uEye - vW); float nv = abs(dot(n, v)), f = pow(1.0 - nv, 2.5);
    if (uMode == 1) { o = vec4(uTint * (0.5 + 1.5 * pow(nv, 2.0)) * uAmt * uLightMul, 1.0); return; }   // the electrode
    float sp = pow(max(dot(reflect(-v, n), normalize(vec3(-0.4, 0.8, 0.5))), 0.0), 80.0);
    o = vec4((uTint * (0.03 + 0.45 * f) + vec3(sp * 0.6)) * uAmt * uLightMul, 1.0);
  }`;
  const GLOW_VS = `#version 300 es
  layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aC; uniform mat4 uVP, uM; uniform float uView, uScale; out vec4 vC;
  void main() { vec4 c = uVP * uM * vec4(aP.xyz, 1.0); gl_Position = c; vC = aC; gl_PointSize = clamp(aP.w * uScale * uView / max(c.w, 0.02), 1.0, 256.0); }`;
  const GLOW_FS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o; uniform float uLightMul;
  void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; float g = exp(-r * 4.0) + exp(-r * 18.0) * 0.8; o = vec4(vC.rgb * g * vC.a * uLightMul, 1.0); }`;
  let glassProg = null, glowProg = null;
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const rdir = () => nrm([Math.random() * 2 - 1, Math.random() * 1.6 - 0.4, Math.random() * 2 - 1]);
  class Plasma {
    constructor(gl) {
      this.gl = gl; this.W = 40; this.H = 112; this.lines = new Lines(gl, this.W, this.H, true);
      this.R = 0.8; this.rc = 0.12; this.t = 0; this.core = 0.6; this.flash = 0; this.forks = []; this.lvl = 0;
      this.fil = Array.from({ length: 40 }, () => this.mk());
      if (!glassProg) { glassProg = program(gl, GLASS_VS, GLASS_FS); glowProg = program(gl, GLOW_VS, GLOW_FS); }
      // a unit sphere mesh for the glass and the electrode
      const la = 24, lo = 48, v = [], idx = [];
      for (let i = 0; i <= la; i++) for (let j = 0; j <= lo; j++) { const th = i / la * Math.PI, ph = j / lo * 2 * Math.PI; v.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
      for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = i * (lo + 1) + j, b = a + lo + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      this.nIdx = idx.length; this.svao = gl.createVertexArray(); gl.bindVertexArray(this.svao);
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      this.gdata = new Float32Array(96 * 8); this.gvao = gl.createVertexArray(); gl.bindVertexArray(this.gvao);
      this.gbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.gbuf); gl.bufferData(gl.ARRAY_BUFFER, this.gdata.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      gl.bindVertexArray(null); this.nGlow = 0;
    }
    mk() { const d = rdir(); return { d, d0: nrm(d.map(x => x + (Math.random() - 0.5) * 0.8)), v: [0, 0, 0], seed: Math.random() * 100, br: Math.random() < 0.55 ? { s0: 0.35 + Math.random() * 0.35, off: rdir() } : null, b: 0.5 }; }
    update(dt, F, P, pal, hands) {
      dt = Math.min(0.05, dt); this.t += dt; const t = this.t, R = this.R, rc = this.rc, e = F.e, lvl = F.level || 0, spec = F.spec;
      this.lvl += (lvl - this.lvl) * (1 - Math.exp(-dt / 0.3));
      const n = Math.max(4, Math.min(40, Math.round((P.count || 24) * (0.45 + 0.55 * Math.min(1, this.lvl * 1.8)))));
      this.core += (0.45 + this.lvl * 0.7 + e[0] * 0.8 + MX.pad(F) * 0.3 + MX.contour(F) * 0.2 - MX.ahead(F) * 0.25 - this.core) * (1 - Math.exp(-dt / 0.12));   // pads and a rising melody swell the core; it draws in before a hit
      if (F.beat && (P.beat ?? 1) > 0) { this.flash = Math.max(this.flash, Math.min(1, (F.punch || 3) / 4) * (P.beat ?? 1));
        for (let k = 0; k < 1 + Math.floor(Math.random() * 2); k++) this.forks.push({ d: rdir(), d0: rdir(), seed: Math.random() * 100, life: 0.28 }); }
      const eg = MX.echo(F); if (eg > 0 && (P.beat ?? 1) > 0) { this.flash = Math.max(this.flash, eg * (P.beat ?? 1)); this.forks.push({ d: rdir(), d0: rdir(), seed: Math.random() * 100, life: 0.2 * (0.5 + eg) }); }   // echoes: fainter lightning
      this.flash *= Math.exp(-dt / MX.tau(F, 'kick', 1 / 6, 2, 0.08, 0.5)); this.forks = this.forks.filter(f => (f.life -= dt) > 0);
      // hands near the glass (local units): the closest filaments reach for them
      const touch = (hands || []).map(h => ({ d: nrm(h), w: Math.max(0, Math.min(1, (R * 2.0 - Math.hypot(...h)) / (R * 1.0))) })).filter(h => h.w > 0);
      const fil = this.fil, wander = P.wander ?? 1;
      for (let i = 0; i < n; i++) {
        const f = fil[i], d = f.d, sd = f.seed, acc = [Math.sin(t * 0.7 + sd) * 0.9 * wander + (MX.resp(F) - MX.call(F)) * 1.4, Math.sin(t * 0.53 + sd * 1.7) * 0.9 * wander + 0.3, Math.sin(t * 0.61 + sd * 2.3) * 0.9 * wander];   // call and response: the filaments lean toward whichever voice is speaking
        for (let j = 0; j < n; j++) { if (j === i) continue; const o = fil[j].d, df = [d[0] - o[0], d[1] - o[1], d[2] - o[2]], dd = Math.hypot(...df); if (dd < 0.55 && dd > 1e-4) for (let k = 0; k < 3; k++) acc[k] += df[k] / dd * (0.55 - dd) * 2.5; }
        if (d[1] < -0.7) acc[1] += (-0.7 - d[1]) * 8;   // keep off the stand
        f.touch = 0;
        for (const h of touch) { const dot = d[0] * h.d[0] + d[1] * h.d[1] + d[2] * h.d[2], pull = h.w * (dot > 0.2 ? 9 : 1.5); for (let k = 0; k < 3; k++) acc[k] += (h.d[k] - d[k]) * pull; f.touch = Math.max(f.touch, h.w * Math.max(0, dot)); }
        for (let k = 0; k < 3; k++) f.v[k] = f.v[k] * Math.exp(-dt * 2.5) + acc[k] * dt;
        f.d = nrm(d.map((x, k) => x + f.v[k] * dt * 0.6));
      }
      // ---- the filaments as jagged lines ----
      const W = this.W, pos = this.lines.pos, col = this.lines.col; pos.fill(-1); col.fill(0); let row = 0;
      const C = pal && pal.length >= 3 ? pal : PLASMA_PALS[P.palette] || PLASMA_PALS.classic;
      const cAt = (s, k) => { const a = s < 0.5 ? C[0] : C[1], b = s < 0.5 ? C[1] : C[2], u = s < 0.5 ? s * 2 : s * 2 - 2 * 0.5; return [0, 1, 2].map(j => (a[j] + (b[j] - a[j]) * u) * k); };
      const crack = (P.crackle ?? 1) * (0.4 + e[3] * 1.4 + MX.tension(F) * 1.8);   // tension: jagged, crackling filaments
      const path = (d0, d1, s0, s1, sd, amp, bright, fade) => {
        if (row >= this.H) return; const o = row * W * 4;
        const up = Math.abs(d1[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], p1 = nrm([d1[1] * up[2] - d1[2] * up[1], d1[2] * up[0] - d1[0] * up[2], d1[0] * up[1] - d1[1] * up[0]]),
          p2 = [d1[1] * p1[2] - d1[2] * p1[1], d1[2] * p1[0] - d1[0] * p1[2], d1[0] * p1[1] - d1[1] * p1[0]];
        for (let k = 0; k < W; k++) {
          const s = k / (W - 1), ss = s0 + (s1 - s0) * s, dir = nrm(d0.map((x, j) => x + (d1[j] - x) * Math.pow(s, 0.6))), r = rc + (R - rc) * ss;
          const env = Math.pow(Math.sin(Math.PI * s), 0.8) * amp * R;
          const na = Math.sin(s * 7 + t * 3 + sd) + 0.5 * Math.sin(s * 17 - t * 6 + sd * 2) + 0.3 * crack * Math.sin(s * 43 + t * 31 + sd * 3);
          const nb = Math.sin(s * 6.3 - t * 2.6 + sd * 1.3) + 0.5 * Math.sin(s * 19 + t * 7 + sd) + 0.3 * crack * Math.sin(s * 47 - t * 29 + sd * 5);
          const fl = 0.75 + 0.25 * Math.sin(t * 23 + sd * 7 + s * 5);
          pos.set([dir[0] * r + (p1[0] * na + p2[0] * nb) * env, dir[1] * r + (p1[1] * na + p2[1] * nb) * env, dir[2] * r + (p1[2] * na + p2[2] * nb) * env, 1], o + k * 4);
          const c = cAt(ss, bright * fl * (fade ? 1 - 0.5 * s : 1)); col.set([c[0], c[1], c[2], 1], o + k * 4);
        }
        row++;
      };
      const ends = [];
      for (let i = 0; i < n; i++) {
        const f = fil[i], bin = spec ? Math.min(63, 4 + Math.floor(i / n * 52)) : 0;
        const band = spec ? Math.pow(spec[bin], 1.5) : 0.6;
        f.b += (band - f.b) * (1 - Math.exp(-dt / 0.06));
        const bright = (0.3 + 0.9 * f.b) * (0.7 + 0.5 * this.lvl) + this.flash * 0.6 + f.touch * 1.2;
        path(f.d0, f.d, 0, 1, f.seed, 0.045, bright, false);
        if (f.br && P.branches !== false) { const d2 = nrm(f.d.map((x, k) => x + f.br.off[k] * 0.45)), s0 = f.br.s0, a = nrm(f.d0.map((x, k) => x + (f.d[k] - x) * Math.pow(s0, 0.6)));
          path(a, d2, s0, 1, f.seed + 5, 0.03, bright * 0.55, true); ends.push([d2, bright * 0.4]); }
        ends.push([f.d, bright]);
        f.d0 = nrm(f.d0.map((x, k) => x + (Math.sin(t * 0.3 + f.seed * (k + 1)) * 0.2) * dt));
      }
      for (const fk of this.forks) { const k = fk.life / 0.28; path(fk.d0, fk.d, 0, 1, fk.seed + t * 40, 0.08, 1.6 * k, false); ends.push([fk.d, 1.4 * k]); }
      // the stand: a few dim rings under the glass
      for (let k = 0; k < 4 && row < this.H; k++) { const o = row * W * 4, y = -R - 0.04 - k * 0.09, rr = 0.32 + k * 0.07; for (let j = 0; j < W; j++) { const a = j / (W - 1) * 2 * Math.PI; pos.set([Math.cos(a) * rr, y, Math.sin(a) * rr, 1], o + j * 4); col.set([0.12, 0.12, 0.16, 1], o + j * 4); } row++; }
      this.lines.upload(); this.rows = row;
      // glows: the core, its halo, and every spot where a filament meets the glass
      const g = this.gdata; let gi = 0; const put = (p, size, c, a) => { if (gi >= 96) return; g.set([p[0], p[1], p[2], size, c[0], c[1], c[2], a], gi * 8); gi++; };
      put([0, 0, 0], rc * 5 * this.core, C[0], 0.8); put([0, 0, 0], R * 2.6, C[1], 0.12 + this.lvl * 0.1 + this.flash * 0.15);
      for (const [d, b] of ends) put([d[0] * R, d[1] * R, d[2] * R], 0.16 + 0.12 * Math.min(1.5, b), C[2], Math.min(1, 0.35 * b));
      for (const h of touch) put(h.d.map(x => x * R * 1.01), 0.3 * h.w, C[1], h.w * 0.8);
      this.nGlow = gi; this.C = C;
      const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.gbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.subarray(0, gi * 8));
      this.width = (P.thick ?? 1) * (0.6 + e[0] * 0.7 + this.flash * 0.4);
    }
    draw(R, view, VP, V, P) {
      const gl = this.gl, C = this.C || PLASMA_PALS.classic;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      let u = glassProg.u; gl.useProgram(glassProg.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, V.model); gl.uniform3fv(u.uEye, view.eye); gl.uniform1f(u.uLightMul, V.lightMul);
      gl.bindVertexArray(this.svao);
      if ((P?.glass ?? 1) > 0) { gl.uniform1i(u.uMode, 0); gl.uniform1f(u.uR, this.R); gl.uniform3fv(u.uTint, [0.55, 0.6, 0.8]); gl.uniform1f(u.uAmt, P?.glass ?? 1); gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_SHORT, 0); }
      gl.uniform1i(u.uMode, 1); gl.uniform1f(u.uR, this.rc); gl.uniform3fv(u.uTint, C[0]); gl.uniform1f(u.uAmt, 0.5 + this.core * 0.6); gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_SHORT, 0);
      u = glowProg.u; gl.useProgram(glowProg.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, V.model); gl.uniform1f(u.uView, view.pxScale); gl.uniform1f(u.uScale, V.scale); gl.uniform1f(u.uLightMul, V.lightMul);
      gl.bindVertexArray(this.gvao); gl.drawArrays(gl.POINTS, 0, this.nGlow);
      gl.bindVertexArray(null); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true);
      this.lines.draw(VP, V.model, viewRes(gl), V.lineW * 0.55 * (this.width || 1), { lightMul: V.lightMul, glow: V.glow }, { rows: this.rows });
    }
  }

  // ---------- Vector Dreamscape ----------
  // A fixed floor grid (your anchor), a spectrum wall, ribbons, pulsing wire shapes and a hexagon tunnel, all glowing
  // lines. Travel (flying into the tunnel) is off unless you turn it on, at the speed you choose.
  const POLY = {
    oct: { v: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], e: [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [2, 5], [3, 4], [3, 5]] },
    cube: { v: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(p => p.map(c => c * 0.62)), e: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] },
    tet: { v: [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(p => p.map(c => c * 0.7)), e: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] }
  };
  class Vector {
    constructor(gl) { this.gl = gl; this.W = 96; this.H = 96; this.lines = new Lines(gl, this.W, this.H, true); this.travel = 0; this.t = 0; this.hist = []; this.pulse = 0; }
    update(dt, F, P, pal) {
      this.t += dt; const W = this.W, pos = this.lines.pos, col = this.lines.col; let row = 0;
      pos.fill(-1); col.fill(0);
      const put = (pts, c, alpha) => { if (row >= this.H) return; const o = row * W * 4; pts.slice(0, W).forEach((p, i) => { pos.set([p[0], p[1], p[2], 1], o + i * 4); col.set([c[0] * (alpha ?? 1), c[1] * (alpha ?? 1), c[2] * (alpha ?? 1), alpha ?? 1], o + i * 4); }); row++; };
      const sp = P.travel * (P.musicTravel ? 0.4 + 1.2 * F.level : 1);
      this.travel += sp * dt;
      this.pulse = Math.max(F.beat ? Math.min(1, F.punch / 4) : 0, MX.echo(F), this.pulse * Math.exp(-dt / MX.tau(F, 'kick', 0.33, 3, 0.12, 0.8)));   // echoes pulse again, fainter; pulses last as long as the kicks ring
      const tens = MX.tension(F), cont = MX.ease(this, 'cont', MX.contour(F), dt, 0.6);
      const e = F.e, c = pal;
      // floor grid: still unless you're travelling
      if (P.grid) {
        const zoff = this.travel % 0.5;
        for (let i = -6; i <= 6; i++) put([[i * 0.5, -1, 2], [i * 0.5, -1, -8]], [0.1, 0.35, 0.55], 0.55);
        for (let j = 0; j < 20; j++) { const z = 2 - j * 0.5 + zoff; put([[-3, -1, z], [3, -1, z]], [0.1, 0.35, 0.55], 0.55 * Math.max(0, 1 - j / 20)); }
      }
      // spectrum wall: newest row at the bottom, older rows climbing (64 log-frequency columns poke toward you)
      if (P.wall && F.spec) {
        this.hist.unshift(Array.from(F.spec)); if (this.hist.length > 14) this.hist.pop();
        this.hist.forEach((sp_, k) => {
          const pts = []; for (let b = 0; b < 64; b++) { const x = -1.5 + 3 * b / 63, a = sp_[b]; pts.push([x, -0.55 + k * 0.1 + a * 0.22, -2.2 + a * 0.35]); }
          put(pts, c[k % 4], Math.pow(1 - k / 14, 1.3));
        });
      }
      // ribbons: one per band, their size and shape set by that band
      if (P.ribbons) for (let b = 0; b < 4; b++) {
        const pts = [], r = (0.35 + e[b] * 0.55) * (1 + 0.2 * cont), ph = this.t * (0.21 + b * 0.07) + tens * Math.sin(this.t * 7 + b) * 0.6;   // ribbons widen with a rising melody and shudder with tension
        for (let i = 0; i < 90; i++) { const th = i / 89 * TAU; pts.push([Math.sin(th * (2 + b) + ph) * r * 1.2, 0.15 + Math.sin(th * (3 + (b % 2)) + ph * 1.3) * 0.35 * (0.4 + e[b]), -1.4 + Math.cos(th * (1 + b) - ph) * r * 0.5]); }
        put(pts, c[b], 0.6 + 0.4 * e[b]);
      }
      // wire shapes: they swell with the bass and jolt on beats (spin only if you ask for it)
      if (P.shapes) [['oct', [-1.25, 0.25, -1.6], 0], ['cube', [1.25, 0.25, -1.6], 1], ['tet', [0, 0.75, -2.0], 2]].forEach(([k, at, i]) => {
        const s = 0.22 * (1 + e[0] * 0.7 + this.pulse * 0.5), ang = this.t * P.spin * (i % 2 ? 1 : -1), ca = Math.cos(ang), sa = Math.sin(ang);
        POLY[k].v.length; POLY[k].e.forEach(([a, b]) => { const tr = v => [at[0] + (v[0] * ca - v[2] * sa) * s, at[1] + v[1] * s, at[2] + (v[0] * sa + v[2] * ca) * s];
          put([tr(POLY[k].v[a]), tr(POLY[k].v[b])], c[(i + 1) % 4], 0.9); });
      });
      // hexagon tunnel ahead of you: each ring breathes with one band
      if (P.tunnel) for (let j = 0; j < 14; j++) {
        const z = -3 - ((j * 0.7 - this.travel) % 9.8 + 9.8) % 9.8, rr = (1.3 + e[j % 4] * 0.35 + this.pulse * 0.2 * (j % 2)) * (1 + 0.15 * cont), pts = [];
        for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU + Math.PI / 6; pts.push([Math.cos(a) * rr * 1.3, 0.1 + Math.sin(a) * rr, z]); }
        put(pts, c[j % 4], Math.max(0.15, 1 - (-z - 3) / 9.8));
      }
      this.lines.upload(0, this.H);
    }
    draw(R, view, VP, V) { this.lines.draw(VP, V.model, viewRes(this.gl), V.lineW * 0.6, { lightMul: V.lightMul * 0.7, glow: V.glow }, null); }
  }

  // ---------- Kaleidoscope: any of the 2D visuals, seen through mirrors ----------
  class Kaleido {
    constructor(gl) { this.gl = gl; this.src = null; this.kind = ''; this.zoom = 0; }
    update(dt, F, P, L, sub) {
      if (this.kind !== P.src) { this.src?.dispose?.(); this.src = P.src === 'rd' ? new RD(this.gl, 256) : P.src === 'scope' ? new Scope2D(this.gl, 512) : new Fluid(this.gl, 128, 256); this.kind = P.src; }
      if (P.src === 'scope') this.src.update(dt, F, sub.scope, sub.tint, sub.tint2); else this.src.update(dt, F, P.src === 'rd' ? sub.rd : sub.fluid, sub.pal);
      this.zoom = (this.zoom + P.zoom * dt) % 1000;
    }
    draw(R, view, VP, V, P) {
      const kal = { n: P.n, rot: P.rot * Math.PI / 180, mirror: P.mirror, rec: P.rec, zoom: this.zoom, scale: 0.8, off: [0.08, 0.05] };
      drawWindow(this.gl, VP, V.model, this.src.tex, this.kind === 'rd' ? 0 : 1, V, kal);
    }
  }

  return { RD, Fluid, Scope, Swarm, Attractor, Vector, Plasma, OpArt, PLASMA_PALS, Odyssey, ODY_KINDS, ODY_NAMES, Kaleido, PALETTES, RD_PATTERNS, ATTR, hex3 };
})();
