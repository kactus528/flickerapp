// ================= Cymatic Laboratory: physics =================
// Liquid and plate are solved on the GPU as height fields on a square grid (one texel per cell), with the container
// shape as a mask. Real-world parameters (gravity, surface tension, depth, viscosity, plate stiffness, sizes, Hz)
// are mapped onto the grid each time they change:
//   1. the real dispersion relation gives the wavelength the medium would show at the response frequency;
//   2. the grid equation's own dispersion is fitted to it (value and slope) at that wavelength;
//   3. sim time is tied to real time by a fixed number of steps per response period.
// So pattern scale, which modes compete, damping and the excitation threshold all follow the physics, while the
// solver stays stable at any setting. When the Quest can't run enough steps per second it runs in slow motion and
// says so (`slowmo`), instead of quietly changing the physics.
const CymSim = (() => {
  const { program, FULL_VS, target, free, bindTex } = CymGL;
  const TAU = Math.PI * 2, G0 = 9.80665;

  // ---------- shape masks ----------
  // Container/plate outline in normalized coords (-1..1). n sides for polygons; circle when n = 0.
  function insideShape(x, y, shape, sides) {
    if (shape === 'circle') return x * x + y * y <= 1;
    const n = { square: 4, triangle: 3, hexagon: 6, polygon: Math.max(3, sides | 0) }[shape] || 4;
    const rot = shape === 'square' ? Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : shape === 'hexagon' ? 0 : -Math.PI / 2;
    const apo = Math.cos(Math.PI / n);   // polygon inscribed in the unit circle
    for (let i = 0; i < n; i++) {
      const a = rot + (i + 0.5) * TAU / n;
      if (x * Math.cos(a) + y * Math.sin(a) > apo) return false;
    }
    return true;
  }
  function maskData(N, shape, sides) {
    const d = new Uint8Array(N * N * 4), R = 0.96;   // leave a one-cell rim outside the wall
    const ins = (i, j) => i >= 0 && j >= 0 && i < N && j < N && insideShape(((i + 0.5) / N * 2 - 1) / R, ((j + 0.5) / N * 2 - 1) / R, shape, sides);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (j * N + i) * 4, a = ins(i, j);
      d[o] = a ? 255 : 0;
      d[o + 1] = a && (!ins(i + 1, j) || !ins(i - 1, j) || !ins(i, j + 1) || !ins(i, j - 1)) ? 255 : 0;   // wall cell
      d[o + 3] = 255;
    }
    return d;
  }

  // ---------- shaders ----------
  // State texture: r = h(now), g = h(previous step), b = envelope (recent peak |h|), a = unused.
  const LAP_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uS, uM; out vec4 o;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy), n = textureSize(uS, 0);
    vec4 c = texelFetch(uS, p, 0);
    if (texelFetch(uM, p, 0).r < 0.5) { o = vec4(0); return; }
    vec2 s = vec2(0);
    ivec2 d[4] = ivec2[4](ivec2(1,0), ivec2(-1,0), ivec2(0,1), ivec2(0,-1));
    for (int i = 0; i < 4; i++) {
      ivec2 q = clamp(p + d[i], ivec2(0), n - 1);
      vec4 v = texelFetch(uM, q, 0).r > 0.5 ? texelFetch(uS, q, 0) : c;   // reflecting wall: mirror the cell itself
      s += v.rg;
    }
    o = vec4(s - 4.0 * c.rg, 0, 0);
  }`;
  // One explicit leapfrog step of
  //   h_tt = (1 + A F(t) gf) (c2 lap h - s lap^2 h) + nu lap(h_t) - (gam + mu h^2) h_t + wall forcing + noise
  // for the liquid (Faraday: shaking the dish modulates effective gravity, gf = gravity's share of the restoring
  // force), and   w_tt = -D lap^2 w - gam w_t + F(t) at the driver   for the plate.
  const STEP_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uS, uL, uM;
  uniform int uKind;                // 0 liquid, 1 plate
  uniform float uC2, uSv, uNu, uGam, uMu, uA, uGf, uWall, uNoise, uEnv, uSeed, uDrv, uNl;
  uniform float uPh[8], uAmp[8]; uniform int uNc;
  uniform vec4 uTap;                // x, y (0..1), radius (cells), strength
  out vec4 o;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453) - 0.5; }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy), n = textureSize(uS, 0);
    vec4 m = texelFetch(uM, p, 0);
    if (m.r < 0.5) { o = vec4(0); return; }
    vec4 c = texelFetch(uS, p, 0);
    vec2 L = texelFetch(uL, p, 0).rg;
    float l2 = 0.0;
    ivec2 d[4] = ivec2[4](ivec2(1,0), ivec2(-1,0), ivec2(0,1), ivec2(0,-1));
    float hq = 0.0, hc = clamp(c.r, -1.0, 1.0);
    for (int i = 0; i < 4; i++) {
      ivec2 q = clamp(p + d[i], ivec2(0), n - 1);
      bool in_ = texelFetch(uM, q, 0).r > 0.5;
      l2 += in_ ? texelFetch(uL, q, 0).r : L.r;
      float hn = in_ ? clamp(texelFetch(uS, q, 0).r, -1.0, 1.0) : hc; hq += hn * hn;
    }
    l2 -= 4.0 * L.r;                // lap^2 h
    hq = 0.5 * (hq - 4.0 * hc * hc); // div(h grad h) = lap(h^2)/2: conserves the liquid's volume
    float F = 0.0;
    for (int i = 0; i < 8; i++) { if (i >= uNc) break; F += uAmp[i] * cos(uPh[i]); }
    float h = c.r, v = c.r - c.g, acc;
    vec2 uv = (vec2(p) + 0.5) / vec2(n);
    if (uKind == 0) {
      // at very strong shaking effective gravity would turn negative (the liquid leaves the dish floor): hold it just above zero
      acc = max(0.05, 1.0 + uA * clamp(F, -1.5, 1.5) * uGf) * (uC2 * L.r - uSv * l2) + uNu * (L.r - L.g) + uWall * m.g * F * uA
          + uNl * uC2 * hq;   // quadratic nonlinearity (part of div(h grad h)): couples wave trains, favors hexagons and stars
      v *= max(0.0, 1.0 - (uGam + uMu * h * h));   // amplitude-dependent loss: the waves saturate instead of growing forever
    } else {
      float drv = exp(-dot(uv - 0.5, uv - 0.5) * uDrv);   // the shaker at the plate's center
      acc = -uSv * l2 + uA * F * drv;
      v *= 1.0 - uGam;
    }
    acc += uNoise * hash(uv * 977.0);
    float tr = length((uv - uTap.xy) * vec2(n)) / max(uTap.z, 1.0);
    acc += uTap.w * exp(-tr * tr);
    float hn = clamp(h + v + acc, -6.0, 6.0);
    o = vec4(hn, h, max(abs(hn), c.b * uEnv), 0.0);
  }`;
  const COPY_FS = `#version 300 es
  precision highp float; uniform sampler2D uS; out vec4 o; void main() { o = texelFetch(uS, ivec2(gl_FragCoord.xy), 0); }`;

  // Sand on the plate: each grain hops in a random direction by an amount set by how strongly the plate moves
  // under it, and slides down the slope of that motion. Where the plate is still (nodal lines) grains stop.
  const SAND_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uP, uS, uM; uniform float uSeed, uKick, uDrift, uScale, uDt; out vec4 o;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
  uniform sampler2D uGM;   // the simulation grid's own mask: only cells on the plate count
  float envAt(vec2 uv) {   // bilinear over on-plate cells only, so the plate's edge doesn't look like a still line
    vec2 n = vec2(textureSize(uS, 0)), f = uv * n - 0.5; ivec2 i = ivec2(floor(f)); vec2 t = fract(f);
    float s = 0.0, w = 0.0;
    for (int k = 0; k < 4; k++) {
      ivec2 o = ivec2(k & 1, k >> 1), c = clamp(i + o, ivec2(0), ivec2(n) - 1);
      float wk = (o.x == 1 ? t.x : 1.0 - t.x) * (o.y == 1 ? t.y : 1.0 - t.y);
      if (texelFetch(uGM, c, 0).r > 0.5) { s += texelFetch(uS, c, 0).b * wk; w += wk; }
    }
    return w > 1e-4 ? s / w * uScale : 0.0;
  }
  bool inside(vec2 uv) { return texelFetch(uM, ivec2(uv * vec2(textureSize(uM, 0))), 0).r > 0.5 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))); }
  void main() {
    vec4 q = texelFetch(uP, ivec2(gl_FragCoord.xy), 0);
    vec2 uv = q.xy, id = gl_FragCoord.xy;
    if (!inside(uv)) {   // fell off (or first frame): put it back somewhere on the plate
      for (int k = 0; k < 12; k++) { vec2 r = vec2(hash(id + float(k) * 1.7), hash(id.yx + float(k) * 3.1)); if (inside(r)) { uv = r; break; } }
      o = vec4(uv, 0.0, q.w); return;
    }
    float e = envAt(uv), px = 1.0 / float(textureSize(uS, 0).x);
    vec2 g = vec2(envAt(uv + vec2(px, 0)) - envAt(uv - vec2(px, 0)), envAt(uv + vec2(0, px)) - envAt(uv - vec2(0, px))) / (2.0 * px);
    float a = hash(id + uSeed * 0.37) * 6.2832;
    float hop = min(e, 1.5) * uKick * uDt;
    vec2 nu = uv + vec2(cos(a), sin(a)) * hop * (0.5 + hash(id.yx + uSeed)) - g * uDrift * uDt * px * 40.0;
    if (!inside(nu)) nu = uv;
    o = vec4(nu, min(e, 2.0), q.w);
  }`;

  // ---------- physics mapping ----------
  // Liquid: solve (g k + s k^3) tanh(k d) = w^2 for k (s = surface tension / density).
  function liquidK(w, g, s, d) {
    const G = k => (g * k + s * k * k * k) * Math.tanh(k * d);
    let lo = 1e-3, hi = 1e7;
    for (let i = 0; i < 80; i++) { const m = Math.sqrt(lo * hi); if (G(m) < w * w) lo = m; else hi = m; }
    return Math.sqrt(lo * hi);
  }
  const LIQUIDS = {   // density kg/m3, surface tension mN/m, viscosity mm2/s (cSt)
    water: { rho: 1000, sigma: 72, nu: 1.0 }, oil: { rho: 920, sigma: 32, nu: 50 }, mercury: { rho: 13534, sigma: 485, nu: 0.115 },
    glycerin: { rho: 1200, sigma: 66, nu: 30 }, ferro: { rho: 1200, sigma: 30, nu: 8 }
  };
  const PLATES = {   // Young's modulus GPa, density kg/m3
    steel: { E: 200, rho: 7850 }, aluminum: { E: 69, rho: 2700 }, brass: { E: 100, rho: 8500 }, glass: { E: 70, rho: 2500 }, wood: { E: 11, rho: 600 }
  };

  // Fit the grid equation to the medium at the strongest driving frequency. Returns everything the step needs.
  function fitLiquid(L, fd, N) {
    const g = L.gravity, s = L.sigma / 1000 / L.rho, d = L.depth / 1000, D = L.size / 1000, nu = L.nu * 1e-6;
    const fr = Math.max(0.5, fd / 2), wr = TAU * fr;                         // Faraday waves answer at half the drive frequency
    const k = liquidK(wr, g, s, d), Gk = x => (g * x + s * x * x * x) * Math.tanh(x * d);
    const n = (Math.log(Gk(k * 1.01)) - Math.log(Gk(k / 1.01))) / (2 * Math.log(1.01));   // local slope of w^2(k)
    let fc = Math.max(0, Math.min(1, (4 - n) / 2)), fs = Math.max(0, Math.min(1, (n - 2) / 2));
    const sum = fc + fs || 1; fc /= sum; fs /= sum;
    const cells = N * 0.96, dx = D / cells;
    let kap = k * dx, resolved = true;
    if (kap > 1.1) { kap = 1.1; resolved = false; }                         // finer than 6 cells per wave: show at the limit
    // The surface-tension term (lap^2) is stiff: resolved exactly it can need hundreds of steps per wave period.
    // Keep at most ~25% more steps than pure gravity waves would need; the wavelength at the drive frequency stays
    // exact, only how strongly other wavelengths disperse is simplified.
    const gf = g * k * Math.tanh(k * d) / Gk(k), Amod = (1 + Math.min(1.5 * L.accel * G0 / g * gf, 8)) * (1 + (L.nl ?? 0));   // shaking boost x wave-interaction boost   // peak boost of the restoring force while shaking
    const a8 = 8 / (kap * kap), b64 = 64 / kap ** 4, Pmax = Math.max(24, 1.25 * TAU / Math.sqrt(3.0 / (a8 * Amod))), Lm = 3.0 / (TAU / Pmax) ** 2 / Amod;
    const fsMax = Math.max(0, (Lm - a8) / (b64 - a8)), simplified = fs > fsMax + 1e-6;
    if (simplified) { fs = fsMax; fc = 1 - fs; }
    const load = fc * a8 + fs * b64;
    const P = Math.max(14, TAU / Math.sqrt(3.0 / (load * Amod)));                    // steps per response period (stability)
    const W = (TAU / P) ** 2, dtr = 1 / (fr * P);
    const kReal = kap / dx;                                                   // the wavenumber actually shown
    let nuG = Math.min(0.1, 2 * nu * dtr / (dx * dx));
    const gam = Math.min(0.2, 2 * L.diss * dtr + 2 * Math.sqrt(nu * wr / 2) / Math.max(d, 1e-4) * dtr * 0.5);   // extra loss + bottom boundary layer
    // Mathieu estimate of the Faraday threshold: amplitude growth needs  eps * w / 4 > decay rate.
    const decay = (gam / 2 + nuG * kap * kap / 2) / dtr, aThr = 4 * decay / (wr * gf) * g / G0;
    return { c2: W * fc / (kap * kap), sv: W * fs / (kap ** 4), nu: nuG, gam, gf, dtr, stepsPerSec: fr * P, P,
      wavelength: TAU / kReal * 1000, kap, resolved, aThr, fr, simplified, A: L.accel * G0 / g, regime: n < 1.6 ? 'gravity' : n > 2.4 ? 'capillary' : 'mixed' };
  }
  function fitPlate(Pl, fd, N) {
    const m = PLATES[Pl.material] || PLATES.steel, t = Pl.thick / 1000, Lm = Pl.size / 1000;
    const Dflex = m.E * 1e9 * t ** 3 / (12 * (1 - 0.09)), beta = Math.sqrt(Dflex / (m.rho * t));
    const w = TAU * Math.max(1, fd), k = Math.sqrt(w / beta);
    const cells = N * 0.96, dx = Lm / cells; let kap = k * dx, resolved = true;
    if (kap > 1.0) { kap = 1.0; resolved = false; }
    const P = Math.max(12, TAU / (kap * kap * Math.sqrt(3.0 / 64)));
    const ws = TAU / P;
    return { sv: (ws / (kap * kap)) ** 2, gam: Math.min(0.3, ws / Math.max(2, Pl.q)), dtr: 1 / (Math.max(1, fd) * P), stepsPerSec: Math.max(1, fd) * P, P,
      wavelength: TAU / (kap / dx) * 1000, resolved, kap };
  }

  // ---------- grid simulator (liquid or plate) ----------
  class Grid {
    constructor(gl, N, kind) {
      this.gl = gl; this.kind = kind; this.N = N;
      if (!Grid.progs) Grid.progs = {
        lap: program(gl, FULL_VS, LAP_FS), step: program(gl, FULL_VS, STEP_FS), copy: program(gl, FULL_VS, COPY_FS), sand: program(gl, FULL_VS, SAND_FS)
      };
      const fmt = CymSim.fmt;
      const seed = new Float32Array(N * N * 4);
      for (let i = 0; i < N * N; i++) { const r = (Math.random() - 0.5) * 1e-3; seed[i * 4] = r; seed[i * 4 + 1] = r; }
      this.S = [target(gl, N, N, fmt, seed), target(gl, N, N, fmt, seed)];
      this.L = target(gl, N, N, fmt); this.H = target(gl, N, N, fmt, seed);
      this.mask = null; this.shapeKey = '';
      this.phase = new Float64Array(8); this.t = 0; this.cur = 0; this.held = false; this.fit = null;
      this.vao = gl.createVertexArray();
    }
    setShape(shape, sides) {
      const key = shape + sides; if (key === this.shapeKey) return; this.shapeKey = key;
      const gl = this.gl; if (this.mask) gl.deleteTexture(this.mask);
      this.mask = CymGL.tex(gl, this.N, this.N, 'rgba8', maskData(this.N, shape, sides), gl.LINEAR);
    }
    reset() {
      const gl = this.gl, N = this.N, seed = new Float32Array(N * N * 4);
      for (let i = 0; i < N * N; i++) { const r = (Math.random() - 0.5) * 1e-3; seed[i * 4] = r; seed[i * 4 + 1] = r; }
      for (const r of [...this.S, this.H]) { gl.bindTexture(gl.TEXTURE_2D, r.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, seed); }
    }
    get state() { return this.S[this.cur]; }
    dispose() { const gl = this.gl; [...this.S, this.L, this.H].forEach(r => free(gl, r)); if (this.mask) gl.deleteTexture(this.mask); }
    // Run n steps with drive components [{ w (rad per step), a }]. strobe: { period (rad), at (rad) } or null.
    run(n, comps, fit, opt, strobe) {
      const gl = this.gl, N = this.N, Pg = Grid.progs;
      gl.bindVertexArray(this.vao); gl.viewport(0, 0, N, N); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      const amps = new Float32Array(8), ph = new Float32Array(8), nc = Math.min(8, comps.length);
      for (let i = 0; i < nc; i++) amps[i] = comps[i].a;
      gl.useProgram(Pg.step.p);
      const u = Pg.step.u;
      gl.uniform1i(u.uKind, this.kind === 'plate' ? 1 : 0);
      gl.uniform1f(u.uC2, fit.c2 || 0); gl.uniform1f(u.uSv, fit.sv); gl.uniform1f(u.uNu, fit.nu || 0); gl.uniform1f(u.uGam, fit.gam);
      gl.uniform1f(u.uMu, opt.mu); gl.uniform1f(u.uA, opt.A); gl.uniform1f(u.uGf, fit.gf || 0); gl.uniform1f(u.uWall, opt.wall || 0);
      gl.uniform1f(u.uNoise, opt.noise); gl.uniform1f(u.uNl, opt.nl || 0); gl.uniform1f(u.uEnv, opt.env); gl.uniform1f(u.uDrv, opt.drv || 900);
      gl.uniform1fv(u.uAmp, amps); gl.uniform1i(u.uNc, nc); gl.uniform1i(u.uS, 0); gl.uniform1i(u.uL, 1); gl.uniform1i(u.uM, 2);
      let tap = opt.tap || [0, 0, 1, 0];
      gl.useProgram(Pg.lap.p); gl.uniform1i(Pg.lap.u.uS, 0); gl.uniform1i(Pg.lap.u.uM, 2);
      bindTex(gl, 2, this.mask);
      for (let s = 0; s < n; s++) {
        const src = this.S[this.cur], dst = this.S[1 - this.cur];
        gl.useProgram(Pg.lap.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.L.fb); bindTex(gl, 0, src.t); gl.drawArrays(gl.TRIANGLES, 0, 3);
        for (let i = 0; i < nc; i++) { this.phase[i] = (this.phase[i] + comps[i].w) % (TAU * 64); ph[i] = this.phase[i]; }
        gl.useProgram(Pg.step.p); gl.uniform1fv(u.uPh, ph); gl.uniform1f(u.uSeed, Math.random() * 100);
        gl.uniform4fv(u.uTap, s === 0 ? tap : [0, 0, 1, 0]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); bindTex(gl, 0, src.t); bindTex(gl, 1, this.L.t); gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.cur = 1 - this.cur; this.t++;
        if (strobe && nc) {   // phase-sampled illumination: keep a snapshot taken at the chosen drive phase
          const k = Math.floor((this.phase[0] - strobe.at) / strobe.period);
          if (this.lastK !== undefined && k !== this.lastK) {
            gl.useProgram(Pg.copy.p); gl.uniform1i(Pg.copy.u.uS, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, this.H.fb); bindTex(gl, 0, this.S[this.cur].t); gl.drawArrays(gl.TRIANGLES, 0, 3);
            this.held = true;
          }
          this.lastK = k;
        }
      }
      if (!strobe) this.held = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    get display() { return this.held ? this.H : this.state; }
  }

  // ---------- sand particles for the plate ----------
  class Sand {
    constructor(gl, count) {
      this.gl = gl; this.resize(count); this.vao = gl.createVertexArray();
    }
    resize(count) {
      const gl = this.gl, W = 128, H = Math.max(1, Math.ceil(count / W));
      if (this.P) this.P.forEach(r => free(gl, r));
      const d = new Float32Array(W * H * 4);
      for (let i = 0; i < W * H; i++) { d[i * 4] = -1; d[i * 4 + 1] = -1; d[i * 4 + 3] = Math.random(); }   // off the plate: placed on first update
      this.P = [target(gl, W, H, 'rgba32f', d), target(gl, W, H, 'rgba32f', d)]; this.cur = 0; this.W = W; this.H = H; this.count = W * H;
    }
    scatter() { const d = new Float32Array(this.W * this.H * 4).fill(-1), gl = this.gl;
      for (const r of this.P) { gl.bindTexture(gl.TEXTURE_2D, r.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.W, this.H, gl.RGBA, gl.FLOAT, d); } }
    update(grid, dt, kick, drift, scale, mask) {
      const gl = this.gl, pr = Grid.progs.sand;
      gl.bindVertexArray(this.vao); gl.useProgram(pr.p); gl.viewport(0, 0, this.W, this.H);
      gl.uniform1i(pr.u.uP, 0); gl.uniform1i(pr.u.uS, 1); gl.uniform1i(pr.u.uM, 2); gl.uniform1i(pr.u.uGM, 4);
      gl.uniform1f(pr.u.uSeed, Math.random() * 100); gl.uniform1f(pr.u.uKick, kick); gl.uniform1f(pr.u.uDrift, drift); gl.uniform1f(pr.u.uScale, scale); gl.uniform1f(pr.u.uDt, dt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.P[1 - this.cur].fb);
      bindTex(gl, 0, this.P[this.cur].t); bindTex(gl, 1, grid.state.t); bindTex(gl, 2, mask || grid.mask); bindTex(gl, 4, grid.mask);
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    get tex() { return this.P[this.cur]; }
  }


  // ---------- 3D containers beyond the box, sphere and cylinder ----------
  // The tetrahedron, octahedron, dodecahedron and icosahedron have no textbook closed-form modes, so their field is
  // built from standing waves between opposite faces (plane waves along every face normal, summed with weights that
  // step around the faces). Each pattern keeps the solid's symmetry and its pitch is set by the distance between faces.
  // All solids fit inside the unit sphere (circumradius 1) so they sit in the same baked texture as the others.
  const PHI = (1 + Math.sqrt(5)) / 2, unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const signs = (v) => { let out = [[...v]]; v.forEach((x, i) => { if (x) out = out.flatMap(w => [w, w.map((y, j) => j === i ? -y : y)]); }); return out; };
  const cyc = v => [v, [v[1], v[2], v[0]], [v[2], v[0], v[1]]];
  const ICO_V = cyc([0, 1, PHI]).flatMap(signs), DOD_V = [...signs([1, 1, 1]), ...cyc([0, 1 / PHI, PHI]).flatMap(signs)];
  function turnTo(n0, to) {   // rotation (as a function) taking unit vector n0 onto unit vector to
    const ax = [n0[1] * to[2] - n0[2] * to[1], n0[2] * to[0] - n0[0] * to[2], n0[0] * to[1] - n0[1] * to[0]], s = Math.hypot(...ax), c = n0[0] * to[0] + n0[1] * to[1] + n0[2] * to[2];
    if (s < 1e-9) return v => c > 0 ? v : [v[0], -v[1], -v[2]];
    const k = ax.map(x => x / s);
    return v => { const kv = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]], kd = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
      return v.map((x, i) => x * c + kv[i] * s + k[i] * kd * (1 - c)); };
  }
  function solid(verts, normals, flat) {
    let V = verts.map(unit), N = normals.map(unit);
    if (flat) { const r = turnTo(N[0], [0, -1, 0]); V = V.map(r); N = N.map(r); }   // rest on a face
    const rin = Math.max(...V.map(v => v[0] * N[0][0] + v[1] * N[0][1] + v[2] * N[0][2]));
    const sym = N.every(n => N.some(m => Math.abs(m[0] + n[0]) + Math.abs(m[1] + n[1]) + Math.abs(m[2] + n[2]) < 1e-6));
    const dirs = sym ? N.filter((n, i) => !N.slice(0, i).some(m => Math.abs(m[0] + n[0]) + Math.abs(m[1] + n[1]) + Math.abs(m[2] + n[2]) < 1e-6)) : N;
    let dmin = 9; V.forEach((a, i) => V.forEach((b, j) => { if (j > i) dmin = Math.min(dmin, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }));
    const edges = []; V.forEach((a, i) => V.forEach((b, j) => { if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < dmin * 1.01) edges.push([a, b]); }));
    return { dirs, sym, rin, edges, c0: [0, 0, 0] };
  }
  const SOLIDS = {
    tetra: solid([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], [[-1, -1, -1], [-1, 1, 1], [1, -1, 1], [1, 1, -1]], true),
    octa: solid([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], signs([1, 1, 1]), false),
    dodeca: solid(DOD_V, cyc([0, PHI, 1]).flatMap(signs), true),
    icosa: solid(ICO_V, DOD_V, true),
    // a cone (apex up, base radius 1) is treated the same way: its base plus a ring of six slanted sides
    cone: { dirs: [[0, -1, 0], ...[0, 1, 2, 3, 4, 5].map(i => unit([2 * Math.cos(i * Math.PI / 3), 1, 2 * Math.sin(i * Math.PI / 3)]))], sym: false, rin: 2 / (1 + Math.sqrt(5)), c0: [0, -1 + 2 / (1 + Math.sqrt(5)), 0] },
  };
  const TOR_R = 0.62, TOR_r = 0.36;
  // shape codes shared by every shader that masks the volume
  const SHAPE_I = { cube: 0, sphere: 1, cylinder: 2, free: 3, tetra: 4, octa: 5, dodeca: 6, icosa: 7, cone: 8, torus: 9 };
  const gv = v => `vec3(${v.map(x => x.toFixed(6)).join(', ')})`;
  const polyTest = (name, i) => { const S = SOLIDS[name], n = S.dirs.length;
    return `if (uShape == ${i}) { const vec3 D[${n}] = vec3[${n}](${S.dirs.map(gv).join(', ')}); for (int i = 0; i < ${n}; i++) if (${S.sym ? 'abs(dot(D[i], p))' : 'dot(D[i], p)'} > ${(S.rin * 1.0001).toFixed(6)}) return false; return true; }`; };
  const INSIDE_GLSL = `
  bool inside(vec3 p) {
    if (uShape == 1 || uShape == 3) return dot(p, p) <= 1.0;
    if (uShape == 2) return dot(p.xz, p.xz) <= 1.0 && abs(p.y) <= 1.0;
    ${polyTest('tetra', 4)}
    ${polyTest('octa', 5)}
    ${polyTest('dodeca', 6)}
    ${polyTest('icosa', 7)}
    if (uShape == 8) return abs(p.y) <= 1.0 && length(p.xz) <= (1.0 - p.y) * 0.5;
    if (uShape == 9) { vec2 q = vec2(length(p.xz) - ${TOR_R}, p.y); return dot(q, q) <= ${(TOR_r * TOR_r).toFixed(5)}; }
    return all(lessThanEqual(abs(p), vec3(1.0)));
  }
  // a point certainly inside the current shape, near r (used when random tries all land outside)
  vec3 anyInside(vec3 r) { return uShape == 9 ? vec3(normalize(r.xz + 1e-3) * ${TOR_R}, 0.0).xzy + r * 0.2 * ${TOR_r} : r * 0.15; }`;
  // Wire outlines for the container (pairs of points)
  function solidLines(shape) {
    const v = [], seg = (a, b) => v.push(...a, ...b), ring = (f, n = 96) => { for (let i = 0; i < n; i++) seg(f(i / n * TAU), f((i + 1) / n * TAU)); };
    if (SOLIDS[shape]?.edges) SOLIDS[shape].edges.forEach(([a, b]) => seg(a, b));
    else if (shape === 'cone') { ring(t => [Math.cos(t), -1, Math.sin(t)]); for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; seg([Math.cos(t), -1, Math.sin(t)], [0, 1, 0]); } }
    else if (shape === 'torus') { ring(t => [Math.cos(t) * (TOR_R + TOR_r), 0, Math.sin(t) * (TOR_R + TOR_r)]); ring(t => [Math.cos(t) * (TOR_R - TOR_r), 0, Math.sin(t) * (TOR_R - TOR_r)]);
      ring(t => [Math.cos(t) * TOR_R, TOR_r, Math.sin(t) * TOR_R]); ring(t => [Math.cos(t) * TOR_R, -TOR_r, Math.sin(t) * TOR_R]);
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; ring(t => [Math.cos(a) * (TOR_R + TOR_r * Math.cos(t)), TOR_r * Math.sin(t), Math.sin(a) * (TOR_R + TOR_r * Math.cos(t))], 32); } }
    else return null;
    return new Float32Array(v);
  }
  // ---------- volumetric acoustics: modal superposition ----------
  // Inside rigid walls the pressure field is a sum of the volume's standing-wave modes. Each mode responds to a
  // driving frequency like a damped resonator, weighted by how strongly the source (a small speaker at srcPos)
  // couples to it. Nothing about the shape of the result is chosen: it follows from which modes the drive excites.
  const SPH_ROOTS = [[4.4934, 7.7253], [2.0816, 5.9404, 9.2058], [3.3421, 7.2899], [4.5141, 8.5838], [5.6467, 9.8404]];   // zeros of j_l'
  const CYL_ROOTS = [[3.8317, 7.0156], [1.8412, 5.3314], [3.0542, 6.7061], [4.2012, 8.0152], [5.3176, 9.2824]];         // zeros of J_m'
  function sphj(l, x) {
    if (x < 1e-4) return l === 0 ? 1 : 0;
    const s = Math.sin(x), c = Math.cos(x);
    let j0 = s / x; if (l === 0) return j0;
    let j1 = s / (x * x) - c / x; if (l === 1) return j1;
    for (let i = 1; i < l; i++) { const j2 = (2 * i + 1) / x * j1 - j0; j0 = j1; j1 = j2; }
    return j1;
  }
  function besJ(m, x) { let s = 0; const n = 24; for (let i = 0; i <= n; i++) { const t = Math.PI * i / n, w = i === 0 || i === n ? 0.5 : 1; s += w * Math.cos(m * t - x * Math.sin(t)); } return s / n; }
  // Real spherical harmonics (unnormalized polynomials, scaled to similar size), m = -l..l mapped to index 0..2l.
  function ylm(l, i, x, y, z) {
    switch (l) {
      case 0: return 1;
      case 1: return [y, z, x][i] * 1.7;
      case 2: return [x * y * 3.9, y * z * 3.9, (3 * z * z - 1) * 1.1, x * z * 3.9, (x * x - y * y) * 1.9][i];
      case 3: return [y * (3 * x * x - y * y) * 1.2, x * y * z * 7, y * (5 * z * z - 1) * 0.9, z * (5 * z * z - 3) * 0.75, x * (5 * z * z - 1) * 0.9, z * (x * x - y * y) * 3.4, x * (x * x - 3 * y * y) * 1.2][i];
      default: { const z2 = z * z;
        return [x * y * (x * x - y * y) * 5, y * z * (3 * x * x - y * y) * 3.5, x * y * (7 * z2 - 1) * 1.9, y * z * (7 * z2 - 3) * 1.3, (35 * z2 * z2 - 30 * z2 + 3) * 0.13,
          x * z * (7 * z2 - 3) * 1.3, (x * x - y * y) * (7 * z2 - 1) * 0.95, x * z * (x * x - 3 * y * y) * 3.5, (x * x * (x * x - 3 * y * y) - y * y * (3 * x * x - y * y)) * 0.6][i]; }
    }
  }
  // Mode shape at a normalized point (-1..1 box, unit sphere/cylinder). Mirrors the GLSL psi() below.
  function psi(md, x, y, z) {
    const [a, b, c, d] = md.p;
    switch (md.t) {
      case 0: return Math.cos(a * Math.PI * (x + 1) / 2) * Math.cos(b * Math.PI * (y + 1) / 2) * Math.cos(c * Math.PI * (z + 1) / 2);
      case 1: { const r = Math.hypot(x, y, z) || 1e-6; return sphj(a, c * r) / (a === 0 ? 1 : 0.3) * ylm(a, b, x / r, y / r, z / r); }
      case 2: { const r = Math.hypot(x, z), th = Math.atan2(z, x); return besJ(a, b * r) * (d ? Math.sin(a * th) : Math.cos(a * th)) * Math.cos(c * Math.PI * (y + 1) / 2) * 2; }
      case 3: return (Math.cos(a * x) + Math.cos(a * y) + Math.cos(a * z)) / 3;
      case 5: { const S = md.S, N = S.dirs.length; let sum = 0;
        S.dirs.forEach((n, i) => { sum += Math.cos(b * TAU * i / N + d * Math.PI / 2) * Math.cos(a * (n[0] * (x - S.c0[0]) + n[1] * (y - S.c0[1]) + n[2] * (z - S.c0[2]))); });
        return sum * (b ? 2 : 1) / N; }
      case 6: { const rr = Math.hypot(x, z) - TOR_R, rho = Math.hypot(rr, y) / TOR_r, ph = Math.atan2(y, rr), th = Math.atan2(z, x);
        return besJ(a, b * rho) * (d ? Math.sin(a * ph) : Math.cos(a * ph)) * Math.cos(c * th) * 2; }
      default: { const r = Math.hypot(x, y, z); return a * r < 1e-4 ? 1 : Math.sin(a * r) / (a * r); }
    }
  }
  const PSI_GLSL = `
  float sphj(int l, float x) {
    if (x < 1e-3) return l == 0 ? 1.0 : 0.0;
    float s = sin(x), c = cos(x), j0 = s / x; if (l == 0) return j0;
    float j1 = s / (x * x) - c / x;
    for (int i = 1; i < 4; i++) { if (i >= l) break; float j2 = float(2 * i + 1) / x * j1 - j0; j0 = j1; j1 = j2; }
    return j1;
  }
  float besJ(float m, float x) { float s = 0.0; for (int i = 0; i <= 12; i++) { float t = 3.14159265 * float(i) / 12.0, w = (i == 0 || i == 12) ? 0.5 : 1.0; s += w * cos(m * t - x * sin(t)); } return s / 12.0; }
  float ylm(int l, int i, vec3 n) {
    float x = n.x, y = n.y, z = n.z;
    if (l == 0) return 1.0;
    if (l == 1) return (i == 0 ? y : i == 1 ? z : x) * 1.7;
    if (l == 2) return i == 0 ? x*y*3.9 : i == 1 ? y*z*3.9 : i == 2 ? (3.0*z*z - 1.0)*1.1 : i == 3 ? x*z*3.9 : (x*x - y*y)*1.9;
    if (l == 3) return i == 0 ? y*(3.0*x*x - y*y)*1.2 : i == 1 ? x*y*z*7.0 : i == 2 ? y*(5.0*z*z - 1.0)*0.9 : i == 3 ? z*(5.0*z*z - 3.0)*0.75 : i == 4 ? x*(5.0*z*z - 1.0)*0.9 : i == 5 ? z*(x*x - y*y)*3.4 : x*(x*x - 3.0*y*y)*1.2;
    float z2 = z * z;
    return i == 0 ? x*y*(x*x - y*y)*5.0 : i == 1 ? y*z*(3.0*x*x - y*y)*3.5 : i == 2 ? x*y*(7.0*z2 - 1.0)*1.9 : i == 3 ? y*z*(7.0*z2 - 3.0)*1.3 : i == 4 ? (35.0*z2*z2 - 30.0*z2 + 3.0)*0.13
      : i == 5 ? x*z*(7.0*z2 - 3.0)*1.3 : i == 6 ? (x*x - y*y)*(7.0*z2 - 1.0)*0.95 : i == 7 ? x*z*(x*x - 3.0*y*y)*3.5 : (x*x*(x*x - 3.0*y*y) - y*y*(3.0*x*x - y*y))*0.6;
  }
  uniform int uMt[12]; uniform vec4 uMa[12]; uniform vec4 uMb[12]; uniform int uNm; uniform vec3 uNrm[10], uC0; uniform int uNn;
  float psi(int t, vec4 a, vec3 p) {
    if (t == 0) return cos(a.x * 1.5707963 * (p.x + 1.0)) * cos(a.y * 1.5707963 * (p.y + 1.0)) * cos(a.z * 1.5707963 * (p.z + 1.0));
    if (t == 1) { float r = max(length(p), 1e-4); int l = int(a.x + 0.5); return sphj(l, a.z * r) / (l == 0 ? 1.0 : 0.3) * ylm(l, int(a.y + 0.5), p / r); }
    if (t == 2) { float r = length(p.xz), th = atan(p.z, p.x); return besJ(a.x, a.y * r) * (a.w > 0.5 ? sin(a.x * th) : cos(a.x * th)) * cos(a.z * 1.5707963 * (p.y + 1.0)) * 2.0; }
    if (t == 3) return (cos(a.x * p.x) + cos(a.x * p.y) + cos(a.x * p.z)) / 3.0;
    if (t == 5) { float s = 0.0, N = float(uNn); for (int i = 0; i < 10; i++) { if (i >= uNn) break; s += cos(a.y * 6.2831853 * float(i) / N + a.w * 1.5707963) * cos(a.x * dot(uNrm[i], p - uC0)); } return s * (a.y > 0.5 ? 2.0 : 1.0) / N; }
    if (t == 6) { float rr = length(p.xz) - ${TOR_R}, rho = length(vec2(rr, p.y)) / ${TOR_r}, ph = atan(p.y, rr), th = atan(p.z, p.x); return besJ(a.x, a.y * rho) * (a.w > 0.5 ? sin(a.x * ph) : cos(a.x * ph)) * cos(a.z * th) * 2.0; }
    float r = length(p); return a.x * r < 1e-4 ? 1.0 : sin(a.x * r) / (a.x * r);
  }
  // Complex amplitude of the field for drive component 0 (xy) and component 1 (zw): baked into a 3D texture.
  vec4 fieldC(vec3 p) {
    vec4 c = vec4(0);
    for (int i = 0; i < 12; i++) {
      if (i >= uNm) break;
      float v = psi(uMt[i], uMa[i], p) * uMb[i].x;
      vec2 z = v * vec2(cos(uMb[i].y), sin(uMb[i].y));
      if (uMb[i].z < 0.5) c.xy += z; else c.zw += z;
    }
    return c;
  }`;
  // Everything that draws or moves through the volume reads the baked texture: instantaneous pressure at the drive
  // phases uPh = (cos t0, sin t0, cos t1, sin t1), and the time-averaged pressure squared.
  const FIELD_TEX = `
  uniform highp sampler3D uF, uF0; uniform vec4 uPh; uniform float uGain, uMixF;
  vec2 field(vec3 p) { vec3 t = p * 0.5 + 0.5; vec4 s = mix(texture(uF0, t), texture(uF, t), uMixF) * uGain; return vec2(dot(s, uPh), 0.5 * dot(s, s)); }`;
  const BAKE_FS = `#version 300 es
  precision highp float; uniform float uZ; uniform int uN; out vec4 o;
  ${PSI_GLSL}
  void main() { vec3 p = vec3((gl_FragCoord.xy) / float(uN), uZ) * 2.0 - 1.0; o = fieldC(p); }`;
  class VolField {
    constructor(gl, n) {
      this.gl = gl; this.n = n; this.key = ''; this.vao = gl.createVertexArray();
      // Two fields: a new one is baked into the back texture and cross-faded in, so shapes morph instead of snapping.
      this.ts = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, n, n, n, 0, gl.RGBA, gl.HALF_FLOAT, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
        return t; });
      this.cur = 0; this.mix = 1; this.baked = false;
      this.fb = gl.createFramebuffer();
      if (!VolField.prog) VolField.prog = program(gl, FULL_VS, BAKE_FS);
    }
    // Recompute the field (only when the modes change). Slices are spread over a few frames when asked.
    bake(modes, from, to) {
      const gl = this.gl, pr = VolField.prog, n = this.n;
      gl.bindVertexArray(this.vao); gl.useProgram(pr.p); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      modeUniforms(gl, pr.u, modes); gl.uniform1i(pr.u.uN, n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
      const back = this.baked ? 1 - this.cur : this.cur;
      for (let z = from ?? 0; z < (to ?? n); z++) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.ts[back], 0, z);
        gl.uniform1f(pr.u.uZ, (z + 0.5) / n); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (this.baked) { this.cur = back; this.mix = 0; } else { this.baked = true; this.mix = 1; }
    }
    get t() { return this.ts[this.cur]; }
    get t0() { return this.ts[1 - this.cur]; }
    step(dt, secs) { this.mix = Math.min(1, this.mix + dt / secs); }
    dispose() { this.ts.forEach(t => this.gl.deleteTexture(t)); this.gl.deleteFramebuffer(this.fb); }
  }
  function fieldUniforms(gl, u, field, cph, unit, gain) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, field.t); gl.uniform1i(u.uF, unit); gl.uniform1f(u.uGain, gain ?? 1);
    gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_3D, field.t0); gl.uniform1i(u.uF0, 6); gl.uniform1f(u.uMixF, field.mix);
    gl.uniform4f(u.uPh, Math.cos(cph[0]), Math.sin(cph[0]), Math.cos(cph[1]), Math.sin(cph[1]));
  }
  function inVolume(shape, x, y, z) {
    if (shape === 'sphere' || shape === 'free') return x * x + y * y + z * z <= 1;
    if (shape === 'cylinder') return x * x + z * z <= 1 && Math.abs(y) <= 1;
    const S = SOLIDS[shape];
    if (shape === 'cone') return Math.abs(y) <= 1 && Math.hypot(x, z) <= (1 - y) / 2;
    if (S) return S.dirs.every(n => { const d = n[0] * x + n[1] * y + n[2] * z; return (S.sym ? Math.abs(d) : d) <= S.rin; });
    if (shape === 'torus') return (Math.hypot(x, z) - TOR_R) ** 2 + y * y <= TOR_r * TOR_r;
    return Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) <= 1;
  }
  // Pick the strongest 12 modes for the current drive. comps: [{ f (Hz), a }]
  function volumeModes(V, comps) {
    const c = V.sound, R = V.size, Q = V.q, all = [];
    // keep the source inside the container: pull it toward the shape's middle until it is
    let src = V.src; const mid = V.shape === 'torus' ? [TOR_R, 0, 0] : SOLIDS[V.shape]?.c0 || [0, 0, 0];
    for (let i = 0; i < 12 && !inVolume(V.shape, ...src); i++) src = src.map((x, j) => mid[j] + (x - mid[j]) * 0.8);
    const cs = comps.slice(0, 2);   // the baked field holds two drive frequencies
    const list = [];
    if (V.shape === 'cube') { for (let l = 0; l <= 7; l++) for (let m = 0; m <= 7; m++) for (let n = 0; n <= 7; n++) if (l + m + n) list.push({ t: 0, p: [l, m, n, 0], f: c / (2 * 2 * R) * Math.hypot(l, m, n) }); }
    else if (V.shape === 'sphere') { SPH_ROOTS.forEach((rs, l) => rs.forEach(kr => { for (let i = 0; i <= 2 * l; i++) list.push({ t: 1, p: [l, i, kr, 0], f: c * kr / (TAU * R) }); })); }
    else if (V.shape === 'cylinder') { CYL_ROOTS.forEach((rs, m) => [0, ...rs].forEach((kr, ri) => { if (m > 0 && ri === 0) return; for (let n = 0; n <= 6; n++) for (const sc of m ? [0, 1] : [0]) { if (!kr && !n) continue; list.push({ t: 2, p: [m, kr, n, sc], f: c / TAU * Math.hypot(kr / R, n * Math.PI / (2 * R)) }); } })); }
    else if (SOLIDS[V.shape]) { const S = SOLIDS[V.shape], N = S.dirs.length;
      for (let m = 1; m <= 8; m++) for (let j = 0; j <= N >> 1; j++) for (const w of j && 2 * j !== N ? [0, 1] : [0])
        list.push({ t: 5, S, p: [m * Math.PI / S.rin, j, N, w], f: c * m / (4 * S.rin * R) * (1 + 0.12 * j / N) }); }
    else if (V.shape === 'torus') { CYL_ROOTS.forEach((rs, m) => [0, ...rs].forEach((kr, ri) => { if (m > 0 && ri === 0) return; for (let n = 0; n <= 6; n++) for (const sc of m ? [0, 1] : [0]) { if (!kr && !n) continue; list.push({ t: 6, p: [m, kr, n, sc], f: c / TAU * Math.hypot(kr / (TOR_r * R), n / (TOR_R * R)) }); } })); }
    cs.forEach((cp, ci) => {
      if (V.shape === 'free') {   // open space: standing waves between opposed sources, plus the spherical wave from the center
        const k = TAU * cp.f / c * R;
        all.push({ t: 3, p: [k, 0, 0, 0], amp: cp.a, ph: 0, ci, f: cp.f }, { t: 4, p: [k, 0, 0, 0], amp: cp.a * 0.8, ph: 0, ci, f: cp.f });
        return;
      }
      for (const md of list) {
        const coup = psi(md, src[0], src[1], src[2]);
        if (Math.abs(coup) < 1e-3) continue;
        const re = md.f * md.f - cp.f * cp.f, im = cp.f * md.f / Q, mag = Math.hypot(re, im) || 1;
        all.push({ t: md.t, p: md.p, S: md.S, amp: cp.a * coup * md.f * md.f / Q / mag, ph: Math.atan2(im, re), ci, f: md.f });
      }
    });
    all.sort((a, b) => Math.abs(b.amp) - Math.abs(a.amp));
    const top = all.slice(0, 12), mx = Math.max(1e-6, ...top.map(m => Math.abs(m.amp)));
    top.forEach(m => m.amp /= mx);
    return top;
  }
  function modeUniforms(gl, u, modes) {
    const t = new Int32Array(12), a = new Float32Array(48), b = new Float32Array(48);
    modes.forEach((m, i) => { t[i] = m.t; a.set(m.p, i * 4); b[i * 4] = m.amp; b[i * 4 + 1] = m.ph; b[i * 4 + 2] = m.ci; });
    gl.uniform1iv(u.uMt, t); gl.uniform4fv(u.uMa, a); gl.uniform4fv(u.uMb, b); gl.uniform1i(u.uNm, modes.length);
    const S = modes.find(m => m.S)?.S;
    if (S && u.uNrm) { const nv = new Float32Array(30); S.dirs.forEach((d, i) => nv.set(d, i * 3)); gl.uniform3fv(u.uNrm, nv); gl.uniform1i(u.uNn, S.dirs.length); gl.uniform3fv(u.uC0, S.c0); }
  }
  // Volume particles: drift toward low time-averaged pressure (the pressure nodes), the way small particles gather
  // in an acoustic standing wave, plus a little random motion so they keep tracing the field.
  const VOLP_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uP; uniform float uSeed, uDt, uPull, uJit, uRespawn; uniform int uShape; out vec4 o;
  ${FIELD_TEX}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
  ${INSIDE_GLSL}
  void main() {
    vec2 id = gl_FragCoord.xy; vec4 q = texelFetch(uP, ivec2(id), 0); vec3 p = q.xyz;
    if (q.w < 0.0 || !inside(p) || hash(id * 0.37 + 5.1) < uRespawn) {   // a few re-seed every frame so the cloud keeps tracing a changing field
      bool ok = false; vec3 r = vec3(0); for (int k = 0; k < 16; k++) { r = vec3(hash(id + float(k)), hash(id.yx + float(k) * 2.3), hash(id * 1.7 + float(k))) * 2.0 - 1.0; if (inside(r)) { p = r; ok = true; break; } } if (!ok) p = anyInside(r);
      o = vec4(p, 1.0); return;
    }
    float e = 0.03, U = field(p).y;
    vec3 g = vec3(field(p + vec3(e,0,0)).y - field(p - vec3(e,0,0)).y, field(p + vec3(0,e,0)).y - field(p - vec3(0,e,0)).y, field(p + vec3(0,0,e)).y - field(p - vec3(0,0,e)).y) / (2.0 * e);
    vec3 j = vec3(hash(id + 0.3), hash(id + 1.7), hash(id + 2.9)) - 0.5;
    vec3 np = p - g * uPull * uDt / (1.0 + length(g) * uPull * uDt * 4.0) + j * uJit * uDt * (0.3 + sqrt(U));
    if (!inside(np)) np = p;
    o = vec4(np, U);
  }`;
  class VolParticles {
    constructor(gl, count) { this.gl = gl; this.vao = gl.createVertexArray(); this.resize(count); }
    resize(count) {
      const gl = this.gl, W = 128, H = Math.max(1, Math.ceil(count / W));
      if (this.P) this.P.forEach(r => free(gl, r));
      const d = new Float32Array(W * H * 4); for (let i = 0; i < W * H; i++) d[i * 4 + 3] = -1;
      this.P = [target(gl, W, H, 'rgba32f', d), target(gl, W, H, 'rgba32f', d)]; this.cur = 0; this.W = W; this.H = H; this.count = W * H;
      if (!VolParticles.prog) VolParticles.prog = program(gl, FULL_VS, VOLP_FS);
    }
    update(field, cph, shape, dt, pull, jit, gain, respawn) {
      const gl = this.gl, pr = VolParticles.prog;
      gl.bindVertexArray(this.vao); gl.useProgram(pr.p); gl.viewport(0, 0, this.W, this.H); gl.disable(gl.BLEND);
      fieldUniforms(gl, pr.u, field, cph, 3, gain);
      gl.uniform1i(pr.u.uP, 0); gl.uniform1f(pr.u.uSeed, Math.random() * 100); gl.uniform1f(pr.u.uDt, dt); gl.uniform1f(pr.u.uPull, pull); gl.uniform1f(pr.u.uJit, jit); gl.uniform1f(pr.u.uRespawn, respawn || 0);
      gl.uniform1i(pr.u.uShape, SHAPE_I[shape] ?? 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.P[1 - this.cur].fb); CymGL.bindTex(gl, 0, this.P[this.cur].t);
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    get tex() { return this.P[this.cur]; }
  }

  return { maskData, Grid, Sand, VolParticles, VolField, fieldUniforms, FIELD_TEX, fitLiquid, fitPlate, liquidK, LIQUIDS, PLATES, volumeModes, modeUniforms, PSI_GLSL, psi, insideShape, inVolume, INSIDE_GLSL, SHAPE_I, SOLIDS, solidLines, fmt: 'rgba32f', TAU, G0 };
})();
