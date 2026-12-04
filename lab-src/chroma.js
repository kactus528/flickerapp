// ================= Cymatic Laboratory: Chromatic Engine =================
// One color system shared by every visual. A palette (a gradient of color stops) becomes a 256-entry lookup texture
// each frame, after palette blending, hue rotation, saturation, accent and the modulation matrix have been applied
// on the CPU in OKLab (a perceptual color space). Every shader then picks its colors from that texture through one
// mapping function (height, energy, contours, spatial, iridescence, diffraction). Brightness is kept separate:
// modulation changes hue and saturation, not lightness, and every color change is speed-limited, so the music can
// never make the colors flash faster than about twice a second.
const CymChroma = (() => {
  // ---------- color math: sRGB <-> OKLab ----------
  const s2l = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const l2s = c => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const rgbHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  function toLab(c) {
    const r = s2l(c[0]), g = s2l(c[1]), b = s2l(c[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function linOf(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  const inG = c => c[0] > -1e-4 && c[0] < 1.0001 && c[1] > -1e-4 && c[1] < 1.0001 && c[2] > -1e-4 && c[2] < 1.0001;
  // OKLab -> sRGB, reducing saturation (not changing hue or lightness) when the color is outside what a screen shows
  function fromLab(L, a, b) {
    L = Math.max(0, Math.min(1, L)); let c = linOf(L, a, b);
    if (!inG(c)) { let lo = 0, hi = 1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (inG(linOf(L, a * m, b * m))) lo = m; else hi = m; } c = linOf(L, a * lo, b * lo); }
    return [l2s(Math.max(0, Math.min(1, c[0]))), l2s(Math.max(0, Math.min(1, c[1]))), l2s(Math.max(0, Math.min(1, c[2])))];
  }
  const lch = (L, C, hDeg) => [L, C * Math.cos(hDeg * Math.PI / 180), C * Math.sin(hDeg * Math.PI / 180)];

  // ---------- palettes ----------
  const P = (name, hexes, accent, note) => ({ name, note, accent, stops: hexes.map((c, i) => ({ c, p: i / (hexes.length - 1) })) });
  const PALS = {
    alien: P('Alien Bioluminescence', ['#020a1a', '#063b4f', '#00b3a4', '#3dffcf', '#a8ff3e'], '#c45cff', 'Abyssal blue to living cyan and acid green'),
    sunset2: P('Psychedelic Sunset', ['#2b0a3d', '#8f1d6b', '#ff3d6e', '#ff8a3d', '#ffd166'], '#3de0ff', 'Violet dusk through rose and tangerine to gold'),
    opal: P('Liquid Opal', ['#e9f3ff', '#a7d8ff', '#c7b8ff', '#ffc6e8', '#b8fff0', '#fff4c2'], '#ff6fd0', 'Milky pastels with a play of fire; made for iridescence'),
    jungle: P('Acid Jungle', ['#0b1f0c', '#1f6b1a', '#7cff1a', '#e5ff3d', '#ff3df2'], '#00f0ff', 'Deep canopy, toxic greens, a magenta bloom'),
    ember: P('Cosmic Ember', ['#05020c', '#2a0b3d', '#7a1438', '#ff4d1a', '#ffb347', '#fff1c9'], '#5ad1ff', 'Space-black to embers and white heat'),
    psydub: P('Deep Psydub', ['#03040f', '#13235c', '#3b1f8a', '#00a3a3', '#5effb0'], '#ff2fb4', 'Sub-bass blues and indigo, a teal glow'),
    llama: P('Retro Llamasoft', ['#ff00ff', '#00ffff', '#ffff00', '#ff2a2a', '#2aff2a', '#3a3aff'], '#ffffff', 'Full-saturation vector arcade colors'),
    gold: P('Alchemical Gold', ['#120a02', '#4a2a06', '#a8650c', '#f2b632', '#fff0b3', '#ffffff'], '#2fd4c0', 'Molten gold with a verdigris accent'),
    psychedelic: P('Psychedelic', ['#ff2fb4', '#ffd400', '#00e5ff', '#ff7a00'], '#7a3dff'),
    ink: P('Ink', ['#1f4bff', '#00c2a8', '#8a2bff', '#e8f0ff'], '#ff3d8a'),
    fire: P('Fire', ['#ff3d00', '#ffb300', '#ff006a', '#fff2b0'], '#3db8ff'),
    ocean: P('Ocean', ['#00bcd4', '#1de9b6', '#2962ff', '#b2ebf2'], '#ff8a3d'),
    sunset: P('Sunset', ['#ff5e62', '#ff9966', '#c86dd7', '#ffe29f'], '#3dffb0'),
    // optical art: monochromes, and chromatic sets built for vibrating edges
    bw: P('Classic Black and White', ['#000000', '#ffffff'], '#ff2a2a'), graphite: P('Graphite', ['#141416', '#4b4b52', '#a9a9b0', '#ececef'], '#5ad1ff'),
    silver: P('Silver and Charcoal', ['#26282c', '#6f747c', '#c3c8ce', '#f4f6f8'], '#ffcf6b'), sepia: P('Sepia Geometry', ['#22150a', '#6b4423', '#c49a6c', '#f3e3c6'], '#2f8f9d'),
    tangerine: P('Electric Tangerine', ['#1b0a00', '#ff5f00', '#ffb000', '#fff1d6'], '#00b3ff'), violet: P('Acid Violet', ['#12001f', '#6a00ff', '#c13cff', '#e8ff3d'], '#00ffd0'),
    cymag: P('Cyan Magenta', ['#00e5ff', '#0b0b1e', '#ff00c8', '#f4f4ff'], '#ffe600'), solar: P('Solar Flare', ['#2b0000', '#ff2a00', '#ffb300', '#fff6c2'], '#2a7fff'),
    infrared: P('Infrared', ['#0a0008', '#5e0030', '#ff1f4b', '#ffb3a0'], '#3dffb0'), jewel: P('Jewel Spectrum', ['#0b3d91', '#008a5e', '#7a1fa2', '#c41e3a', '#e0a400'], '#ffffff'),
    petrol: P('Iridescent Petrol', ['#0d1b2a', '#1b6b73', '#5e3c99', '#c2a83e', '#2e8b57'], '#ff6fd0'), pastel: P('Pastel Interference', ['#ffd6e7', '#c9f2ff', '#e6ffd1', '#fff2c2', '#e2d6ff'], '#ff5f9e'),
    bauhaus: P('Bauhaus Primary', ['#111111', '#e63022', '#f5c400', '#1f4ba5', '#f2efe6'], '#ffffff'), aurora: P('Arctic Aurora', ['#03121f', '#0b5e6e', '#36e0a5', '#a8f7ff', '#7b5cff'], '#ff9de2')
  };
  const CURATED = ['alien', 'sunset2', 'opal', 'jungle', 'ember', 'psydub', 'llama', 'gold'], CLASSIC = ['psychedelic', 'ink', 'fire', 'ocean', 'sunset'];
  const OPTICAL = ['bw', 'graphite', 'silver', 'sepia', 'tangerine', 'violet', 'cymag', 'solar', 'infrared', 'jewel', 'petrol', 'pastel', 'bauhaus', 'aurora'];
  let libCache = null;
  const lib = () => libCache || (libCache = (typeof store !== 'undefined' && store.get('gf-cym-pals')) || []);
  const saveLib = l => { libCache = l; store.set('gf-cym-pals', l); };
  function resolve(id, C) {
    if (id === 'custom' && C.custom && C.custom.stops && C.custom.stops.length >= 2) return C.custom;
    if (id && id.startsWith('u:')) { const m = lib().find(x => x.name === id.slice(2)); if (m) return m; }
    return PALS[id] || PALS.alien;
  }
  const allIds = () => [...CURATED, ...OPTICAL, ...CLASSIC, ...lib().map(m => 'u:' + m.name)];
  const nameOf = (id, C) => id === 'custom' ? (C.custom?.name || 'Custom') : resolve(id, C).name;
  const cssGrad = pal => `linear-gradient(90deg, ${pal.stops.slice().sort((a, b) => a.p - b.p).map(s => `${s.c} ${(s.p * 100).toFixed(1)}%`).join(', ')})`;

  // A palette as 256 OKLab colors from its first stop to its last (cached).
  const cache = new Map();
  function baseLut(pal, interp) {
    const key = interp + JSON.stringify(pal.stops);
    let out = cache.get(key); if (out) return out;
    const st = pal.stops.slice().sort((a, b) => a.p - b.p).map(s => ({ p: s.p, rgb: hexRgb(s.c), lab: toLab(hexRgb(s.c)) }));
    out = new Float32Array(768);
    for (let i = 0; i < 256; i++) {
      const u = i / 255; let c;
      if (u <= st[0].p) c = st[0].lab; else if (u >= st[st.length - 1].p) c = st[st.length - 1].lab;
      else {
        let j = 0; while (j < st.length - 2 && u > st[j + 1].p) j++;
        const A = st[j], B = st[j + 1]; let f = (u - A.p) / Math.max(1e-6, B.p - A.p);
        if (interp === 'steps') c = f < 0.5 ? A.lab : B.lab;
        else if (interp === 'rgb') c = toLab(A.rgb.map((v, k) => v + (B.rgb[k] - v) * f));
        else { if (interp === 'smooth') f = f * f * (3 - 2 * f); c = A.lab.map((v, k) => v + (B.lab[k] - v) * f); }
      }
      out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
    }
    if (cache.size > 48) cache.clear();
    cache.set(key, out); return out;
  }
  function sampleBase(pal, interp, u) { const b = baseLut(pal, interp), i = Math.max(0, Math.min(255, Math.round(u * 255))); return rgbHex(fromLab(b[i * 3], b[i * 3 + 1], b[i * 3 + 2])); }

  // ---------- modulation ----------
  const SOURCES = [['sub', 'Sub-bass'], ['bass', 'Bass'], ['lowmid', 'Low mids'], ['mid', 'Mids'], ['high', 'Treble'], ['level', 'Loudness'], ['beat', 'Percussion'], ['pitch', 'Dominant pitch'], ['bright', 'Brightness of the sound'], ['lfo', 'LFO'], ['random', 'Slow random'], ...CymMind.SOURCES];
  const DESTS = [['shift', 'Gradient position'], ['pos', 'Palette position (wraps around)'], ['hue', 'Hue rotation'], ['sat', 'Saturation'], ['iri', 'Iridescence'], ['accent', 'Accent color'], ['morph', 'Palette blend'], ['spread', 'Gradient spread']];
  const MAPS = [['natural', 'Natural'], ['height', 'Height'], ['energy', 'Energy'], ['contour', 'Contours'], ['radial', 'Radial'], ['spherical', 'Spherical'], ['directional', 'Directional'], ['iridescent', 'Iridescent'], ['diffraction', 'Spectral diffraction']];
  const MAP_I = Object.fromEntries(MAPS.map(([k], i) => [k, i]));
  const mod = (src, dst, depth, att, rel, on, smooth) => ({ on: on !== false, src, dst, depth, att, rel, smooth: smooth || 0 });
  const DEFAULT_MODS = () => [
    mod('sub', 'shift', 0.35, 40, 700), mod('bass', 'sat', 0.3, 30, 400), mod('mid', 'hue', 0.15, 150, 900, true, 0.3), mod('high', 'iri', 0.5, 20, 300),
    mod('beat', 'accent', 0.6, 10, 350), mod('pitch', 'pos', 1, 5, 250, false), mod('lfo', 'shift', 0.2, 5, 5), mod('random', 'morph', 0.35, 5, 5)
  ];
  const DEF = () => ({
    on: false, pal: 'alien', palB: 'sunset2', blend: 0, morph: 'off', morphMins: 3, interp: 'oklab',
    map: 'natural', spread: 1, dir: 0, bands: 6, iri: 0, hue: 0, sat: 1, shift: 0, cycle: 0,
    modsOn: true, lumaLock: true, evenL: false, level: 0.7, rate: 1.2, lfo: 0.1, rnd: 0.05,
    mods: DEFAULT_MODS(), custom: null,
    gen: { harmony: 'analogous', bias: 'any', style: 'neon', order: 'ramp', n: 5, evolve: 0 },
    flow: { on: false, speed: 0.04, dir: 'fwd', mode: 'cont', reps: 2, shape: 1, sync: 0, audio: 0, phase: 0, pause: false }
  });

  // ---------- runtime state ----------
  const S = { on: false, tex: null, gl: null, bytes: new Uint8Array(1024), cur: null, tgt: new Float32Array(768), t: 0, cyc: 0, env: [], vals: [],
    spread: 1, iri: 0, mapI: 0, bands: 6, dir: [1, 0, 0], eye: [0, 0, 0], fph: 0, fth: 0, beatPh: 0, beats: [], bpm: 0, fam: 1, fRate: 0, subPk: 0, rnd: { a: 0.5, b: 0.5, t: 0 }, jr: { i: 0, ph: 0 }, palName: '', evo: null, dst: {} };
  function ensureTex(gl) {
    if (S.tex && S.gl === gl) return;
    S.gl = gl; S.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, S.tex);
    S.bytes.fill(255);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, S.bytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
  }
  const fract = x => x - Math.floor(x), clamp01 = x => Math.max(0, Math.min(1, x));

  // Each frame: read the sound, run the modulation matrix, build the color table and send it to the GPU.
  function update(gl, dt, F, A, C) {
    ensureTex(gl); S.C = C;
    S.t += dt; dt = Math.min(0.1, dt);
    tempo(F, dt);   // the beat clock runs even with the engine off: other visuals breathe with it
    S.on = !!C.on; if (!S.on) return;
    flowStep(C.flow || {}, F, dt);
    // --- sources (0..1) ---
    const e = F.e || [0, 0, 0, 0], lvl = F.level || 0, src = {};
    let sub = 0; if (F.spec) { for (let i = 0; i < 5; i++) sub += F.spec[i]; sub /= 5; }
    S.subPk = Math.max(sub, S.subPk - 0.12 * dt);
    src.sub = lvl > 0.02 ? clamp01((sub - (S.subPk - 0.4)) / 0.4) : 0;
    src.bass = e[0]; src.lowmid = e[1]; src.mid = e[2]; src.high = e[3]; src.level = lvl;
    src.beat = F.beat ? Math.min(1, 0.5 + (F.punch || 0) / 6) : 0;
    const f0 = A && A.voiced && A.f0 > 0 ? A.f0 : (A && A.dom) || 0;
    if (f0 > 30 && lvl > 0.05) S.pc = fract(Math.log2(f0 / 261.6256));
    src.pitch = S.pc || 0;
    src.bright = clamp01(((F.hue ?? 0.7) - 0.45) / 0.55);
    src.lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * (C.lfo || 0.1) * S.t);
    const R = S.rnd; if (!R.init) { R.init = 1; R.b = Math.random(); } R.t += dt * (C.rnd || 0.05); if (R.t >= 1) { R.t -= 1; R.a = R.b; R.b = Math.random(); }
    src.random = R.a + (R.b - R.a) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, R.t)));
    Object.assign(src, CymMind.sources(F.mind));   // the musical intelligence's sources (0 when it isn't listening)
    // --- matrix: each slot follows its source with its own attack, release and smoothing ---
    const acc = { shift: 0, pos: 0, hue: 0, sat: 0, iri: 0, accent: 0, morph: 0, spread: 0 };
    (C.modsOn === false ? [] : C.mods || []).forEach((m, k) => {
      const st = S.env[k] || (S.env[k] = { y: 0, z: 0, cx: 1, cy: 0 });
      if (!m.on) { S.vals[k] = 0; return; }
      const raw = src[m.src] ?? 0; let y;
      if (m.src === 'pitch') {   // a circle (B is next to C), so it glides the short way round
        const a = raw * 2 * Math.PI, k2 = 1 - Math.exp(-dt / Math.max(0.005, (m.rel || 5) / 1000));
        st.cx += (Math.cos(a) - st.cx) * k2; st.cy += (Math.sin(a) - st.cy) * k2; y = fract(Math.atan2(st.cy, st.cx) / (2 * Math.PI));
      } else {
        const tau = (raw > st.y ? m.att : m.rel) / 1000;
        st.y += (raw - st.y) * (tau > 0.004 ? 1 - Math.exp(-dt / tau) : 1);
        y = st.y;
        if (m.smooth > 0) { st.z += (y - st.z) * (1 - Math.exp(-dt / (m.smooth * 1.5))); y = st.z; } else st.z = y;
      }
      S.vals[k] = y; if (acc[m.dst] !== undefined) acc[m.dst] += y * m.depth;
    });
    if (C.modsOn === false) S.vals.fill(0);
    S.dst = acc;
    // --- palette blending ---
    let idA = C.pal, idB = C.palB, mb = C.blend || 0;
    const per = Math.max(10, (C.morphMins || 3) * 60);
    if (C.morph === 'drift') mb = 0.5 - 0.5 * Math.cos(2 * Math.PI * S.t / per);
    else if (C.morph === 'energy') { S.eL = (S.eL ?? 0) + (lvl - (S.eL ?? 0)) * (1 - Math.exp(-dt / 2)); mb = clamp01(S.eL * 1.3); }
    else if (C.morph === 'journey') {   // drift from palette to palette, resting on each one
      const ids = allIds(); S.jr.ph += dt / per;
      if (S.jr.ph >= 1) { S.jr.ph -= 1; S.jr.i = (S.jr.i + 1) % ids.length; }
      idA = ids[S.jr.i % ids.length]; idB = ids[(S.jr.i + 1) % ids.length];
      const x = clamp01((S.jr.ph - 0.25) / 0.5); mb = x * x * (3 - 2 * x);
    }
    mb = clamp01(mb + acc.morph);
    const pa = resolve(idA, C), pb = resolve(idB, C);
    S.palName = mb > 0.5 ? pb.name : pa.name; S.idA = idA; S.idB = idB; S.blend = mb;
    // --- evolution: one unlocked stop of your own palette slowly becomes a new color ---
    if (C.pal === 'custom' && C.custom && C.gen && C.gen.evolve > 0) evolveStep(C, dt);
    const ba = baseLut(pa, C.interp), bb = mb > 0.001 ? baseLut(pb, C.interp) : null;
    const accA = toLab(hexRgb(pa.accent || '#ffffff')), accB = toLab(hexRgb(pb.accent || '#ffffff')), ac = accA.map((v, i) => v + (accB[i] - v) * mb);
    // --- the color table: one loop of the gradient (forward, then back), shifted, rotated, saturated ---
    S.cyc += (C.cycle || 0) * dt / 60;
    const off = (C.shift || 0) * 0.5 + S.cyc + acc.shift * 0.5 + acc.pos;
    const hr = ((C.hue || 0) + acc.hue * 180) * Math.PI / 180, ch = Math.cos(hr), sh = Math.sin(hr), sk = Math.max(0, (C.sat ?? 1) * (1 + acc.sat));
    const am = clamp01(acc.accent), keepL = C.lumaLock !== false, T = S.tgt;
    for (let i = 0; i < 256; i++) {
      const u = 1 - Math.abs(1 - 2 * fract(i / 256 + off)), fu = u * 255, i0 = Math.min(254, Math.floor(fu)), f = fu - i0;
      let L = ba[i0 * 3] + (ba[i0 * 3 + 3] - ba[i0 * 3]) * f, a = ba[i0 * 3 + 1] + (ba[i0 * 3 + 4] - ba[i0 * 3 + 1]) * f, b = ba[i0 * 3 + 2] + (ba[i0 * 3 + 5] - ba[i0 * 3 + 2]) * f;
      if (bb) { L += (bb[i0 * 3] + (bb[i0 * 3 + 3] - bb[i0 * 3]) * f - L) * mb; a += (bb[i0 * 3 + 1] + (bb[i0 * 3 + 4] - bb[i0 * 3 + 1]) * f - a) * mb; b += (bb[i0 * 3 + 2] + (bb[i0 * 3 + 5] - bb[i0 * 3 + 2]) * f - b) * mb; }
      let a2 = (a * ch - b * sh) * sk, b2 = (a * sh + b * ch) * sk;
      if (am > 0) { a2 += (ac[1] - a2) * am; b2 += (ac[2] - b2) * am; if (!keepL) L += (ac[0] - L) * am; }
      if (C.evenL) L = C.level ?? 0.7;
      T[i * 3] = L; T[i * 3 + 1] = a2; T[i * 3 + 2] = b2;
    }
    // --- speed limit: no table entry may move faster than the rate allows (OKLab distance per second) ---
    if (!S.cur) S.cur = Float32Array.from(T);
    const mx = Math.min(2.4, Math.max(0.1, C.rate ?? 1.2)) * dt, cur = S.cur;
    for (let i = 0; i < 768; i += 3) {
      const dL = T[i] - cur[i], da = T[i + 1] - cur[i + 1], db = T[i + 2] - cur[i + 2], d = Math.hypot(dL, da, db);
      const k = d > mx ? mx / d : 1; cur[i] += dL * k; cur[i + 1] += da * k; cur[i + 2] += db * k;
    }
    for (let i = 0; i < 256; i++) { const c = fromLab(cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]); S.bytes[i * 4] = c[0] * 255; S.bytes[i * 4 + 1] = c[1] * 255; S.bytes[i * 4 + 2] = c[2] * 255; S.bytes[i * 4 + 3] = 255; }
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, S.bytes); gl.activeTexture(gl.TEXTURE0);
    // --- shader settings (smoothed so they glide too) ---
    const kk = 1 - Math.exp(-dt / 0.15);
    S.iri += (Math.max(0, (C.iri || 0) + acc.iri * 1.5) - S.iri) * kk;
    S.spread += ((C.spread || 1) * Math.pow(2, acc.spread * 1.5) - S.spread) * kk;
    S.mapI = MAP_I[C.map] ?? 0; S.bands = C.bands || 6;
    const az = (C.dir || 0) * Math.PI / 180; S.dir = [Math.sin(az), 0, Math.cos(az)];
  }
  // Tempo from the beats: the median gap between recent beats, folded into 70-180 BPM.
  function tempo(F, dt) {
    if (F.beat) {
      const now = S.t, B = S.beats; if (!B.length || now - B[B.length - 1] > 0.2) B.push(now); if (B.length > 17) B.shift();
      const gaps = []; for (let i = 1; i < B.length; i++) { const g = B[i] - B[i - 1]; if (g > 0.25 && g < 2) gaps.push(g); }
      if (gaps.length >= 4) { gaps.sort((a, b) => a - b); let bpm = 60 / gaps[gaps.length >> 1]; while (bpm < 70) bpm *= 2; while (bpm > 180) bpm /= 2; S.bpm = S.bpm ? S.bpm + (bpm - S.bpm) * 0.25 : bpm; }
      if (S.bpm) S.beatPh += (Math.round(S.beatPh) - S.beatPh) * 0.2;   // pull the beat clock onto the beat
    }
    if (S.t - (S.beats[S.beats.length - 1] ?? -99) > 8) S.bpm = 0;   // no beats for a while: tempo unknown
    S.beatPh += dt * (S.bpm || 0) / 60;
  }
  // Flow: the phase of the gradient travelling through the geometry. Capped at 1.2 cycles a second, so a color
  // passing any one point changes at most a couple of times a second, whatever the settings.
  function flowStep(f, F, dt) {
    S.flow = !!f.on; if (!f.on) return;
    const am = f.audio || 0, want = Math.max(0.1, Math.min(3, 1 + am * (2 * (F.level || 0) - 0.6)));
    S.fam += (want - S.fam) * (1 - Math.exp(-dt / 0.6));
    const synced = f.sync > 0 && S.bpm > 0;
    let rate = synced ? S.bpm / 60 / f.sync : (f.speed ?? 0.04);
    if (!synced || am > 0) rate *= synced ? 1 : S.fam;
    rate = Math.min(1.2, rate); S.fRate = rate; S.synced = synced;
    if (f.pause) return;
    const sign = f.dir === 'rev' ? -1 : 1;
    if (f.mode === 'osc') { S.fth += rate * dt * 0.5; S.fph = Math.sin(2 * Math.PI * S.fth) * 0.5; }
    else S.fph += sign * rate * dt;
    if (Math.abs(S.fph) > 1e4) S.fph = fract(S.fph);
  }
  // A color from the live table, at a position along the gradient (0 first stop, 1 last stop).
  function sample(u) { const i = Math.max(0, Math.min(255, Math.round(clamp01(u) * 128))); return [S.bytes[i * 4] / 255, S.bytes[i * 4 + 1] / 255, S.bytes[i * 4 + 2] / 255]; }
  const pal4 = () => [0.12, 0.38, 0.64, 0.9].map(sample);

  // Shader side: every visual calls chroma(q, e, p, n, v) with what it knows about the point being drawn:
  // q its own quantity (height, concentration, age) 0..1, e motion or energy 0..1, p object-space position,
  // n a normal or direction (zero if none), v the direction toward the eye.
  function glsl(frag) {
    return `
  uniform sampler2D uLut, uSpec; uniform int uSpark, uSparkOrd; uniform float uSparkGain;
  // frequency lights: f 0..1 picks a band from 30 Hz to 16 kHz; the result is how strongly that band sounds right now (0 = absent)
  float spark(float f) { return clamp(texture(uSpec, vec2(clamp(f, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)).r * uSparkGain, 0.0, 1.6); }
  float sparkF(float ordered, int id) { return uSparkOrd == 1 ? ordered : fract(sin(float(id) * 12.9898 + 78.233) * 43758.5453); }
  uniform int uChroma, uCMap, uCFlow, uCFRad, uCFBi; uniform float uCSpread, uCIri, uCBands, uCFPh, uCFReps, uCFShape; uniform vec3 uCDir;
  float cF = -1.0;   // a visual sets its natural flow coordinate here before calling chroma()
  vec3 cLut(float t) { return texture(uLut, vec2(t * 0.5 * uCSpread, 0.5)).rgb; }
  vec3 chroma(float q, float e, vec3 p, vec3 n, vec3 v) {
    float nv = dot(n, n) > 1e-5 && dot(v, v) > 1e-5 ? abs(dot(normalize(n), normalize(v))) : 0.6, rim = 1.0 - nv, t = q;
    if (uCMap == 1) t = p.y * 0.5 + 0.5;
    else if (uCMap == 2) t = e;
    else if (uCMap == 4) t = length(p.xz);
    else if (uCMap == 5) t = length(p);
    else if (uCMap == 6) t = dot(p, uCDir) * 0.5 + 0.5;
    else if (uCMap == 7) t = q * 0.35 + rim * 1.5;
    else if (uCMap == 8) t = q * 0.2 + rim * 3.0;
    if (uCFlow == 1) {   // flowing gradient: the palette loop slides along the flow coordinate
      float c = uCFRad == 1 ? length(p) : (cF > -0.5 ? cF : t);
      if (uCFBi == 1) c = abs(c - 0.5) * 2.0;
      float u = fract(c * uCFReps - uCFPh + uCIri * rim * 0.5);
      u = u < 0.5 ? 0.5 * pow(2.0 * u, uCFShape) : 1.0 - 0.5 * pow(2.0 - 2.0 * u, uCFShape);
      return texture(uLut, vec2(u, 0.5)).rgb;
    }
    t += uCIri * rim;
    if (uCMap == 3) {
      float b = t * uCBands, f = fract(b), d = min(f, 1.0 - f);
      float edge = ${frag ? '1.0 - smoothstep(0.0, max(fwidth(b) * 1.5, 0.02), d)' : '1.0 - smoothstep(0.0, 0.12, d)'};
      return cLut((floor(b) + 0.5) / uCBands) * 0.5 + cLut(t + 0.3) * edge * 1.1;
    }
    vec3 c = cLut(t);
    if (uCMap == 8) { float g = pow(abs(sin(t * 9.42478)), 6.0); vec3 rb = 0.5 + 0.5 * cos(6.2832 * (t * 1.7 + vec3(0.0, 0.33, 0.67))); c = mix(c, rb, 0.3) * (0.55 + 1.1 * g); }
    return c;
  }`;
  }
  function bind(gl, u) {
    if (!u || (u.uLut === undefined && u.uChroma === undefined)) return;
    ensureTex(gl);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.activeTexture(gl.TEXTURE0);
    const L = x => x ?? null;
    gl.uniform1i(L(u.uLut), 7); gl.uniform1i(L(u.uChroma), S.on ? 1 : 0); gl.uniform1i(L(u.uCMap), S.mapI);
    gl.uniform1f(L(u.uCSpread), S.spread); gl.uniform1f(L(u.uCIri), S.iri); gl.uniform1f(L(u.uCBands), S.bands); gl.uniform3fv(L(u.uCDir), S.dir);
    if (u.uEyeW) gl.uniform3fv(u.uEyeW, S.eye);
    if (u.uSpec !== undefined || u.uSpark !== undefined) { ensureSpec(gl); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, SP.tex); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(L(u.uSpec), 8); gl.uniform1i(L(u.uSpark), SP.on ? 1 : 0); gl.uniform1i(L(u.uSparkOrd), SP.ord ? 1 : 0); gl.uniform1f(L(u.uSparkGain), SP.gain); }
    if (u.uCFlow !== undefined) { const f = (S.C && S.C.flow) || {};
      gl.uniform1i(u.uCFlow, S.on && S.flow ? 1 : 0); gl.uniform1i(L(u.uCFRad), f.mode === 'radial' ? 1 : 0); gl.uniform1i(L(u.uCFBi), f.dir === 'bi' ? 1 : 0);
      gl.uniform1f(L(u.uCFPh), S.fph + (f.phase || 0)); gl.uniform1f(L(u.uCFReps), Math.max(1, Math.round(f.reps || 1))); gl.uniform1f(L(u.uCFShape), f.shape || 1); }
  }

  // ---------- frequency lights: the live spectrum as a 256-entry texture (unit 8) ----------
  // Each band is lit by how far it stands above the loudest band minus 'range' dB, so a frequency that isn't in the
  // music is black. Bands light instantly and fade over about a tenth of a second.
  const SP = { tex: null, gl: null, on: false, ord: false, gain: 1, v: new Float32Array(256), b: new Uint8Array(256), top: -60 };
  function ensureSpec(gl) {
    if (SP.tex && SP.gl === gl) return;
    SP.gl = gl; SP.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, SP.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 1, 0, gl.RED, gl.UNSIGNED_BYTE, SP.b);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
  }
  function spark(gl, dt, A, P) {
    ensureSpec(gl); SP.on = !!(P && P.on); if (!SP.on) return;
    SP.ord = P.assign === 'ordered'; SP.gain = P.gain ?? 1;
    const f = A && A.fine, range = Math.max(6, P.range ?? 30), rel = Math.exp(-dt / 0.11);
    let mx = -200; if (f) for (let i = 0; i < 256; i++) mx = Math.max(mx, f[i]);
    SP.top = Math.max(mx, SP.top - 8 * dt);   // the loudest band lately, falling 8 dB a second
    const silent = !f || !A.active;
    for (let i = 0; i < 256; i++) {
      const x = silent ? 0 : Math.pow(Math.max(0, Math.min(1, (f[i] - (SP.top - range)) / range)), 1.6);
      SP.v[i] = Math.max(x, SP.v[i] * rel); SP.b[i] = Math.min(255, SP.v[i] * 255);
    }
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, SP.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RED, gl.UNSIGNED_BYTE, SP.b); gl.activeTexture(gl.TEXTURE0);
  }

  // ---------- intelligent randomization ----------
  const HARM = { analogous: [0, 30, -30, 60, -60, 15], complementary: [0, 180, 20, 200, -20], triadic: [0, 120, 240], split: [0, 150, 210, 0], tetradic: [0, 90, 180, 270], mono: [0, 0, 8, -8] };
  const STYLE = { neon: [[0.62, 0.88], [0.17, 0.32]], pastel: [[0.8, 0.93], [0.04, 0.1]], earthy: [[0.3, 0.68], [0.03, 0.1]], jewel: [[0.35, 0.62], [0.12, 0.22]], deep: [[0.12, 0.9], [0.08, 0.24]] };
  const rr = (a, b) => a + Math.random() * (b - a);
  function baseHue(bias, style) {
    if (bias === 'warm') return rr(-30, 105);
    if (bias === 'cool') return rr(150, 300);
    if (style === 'earthy') return rr(30, 110);
    return rr(0, 360);
  }
  function genColor(g, h, i, n) {
    const style = g._style, [Lr, Cr] = STYLE[style];
    let L = style === 'deep' ? Lr[0] + (Lr[1] - Lr[0]) * (n > 1 ? i / (n - 1) : 0.5) : rr(Lr[0], Lr[1]);
    let C = rr(Cr[0], Cr[1]);
    let lab = lch(L, C, h); for (let k = 0; k < 8 && !inG(linOf(...lab)); k++) { C *= 0.82; lab = lch(L, C, h); }
    return { L, hex: rgbHex(fromLab(...lab)) };
  }
  function randomize(C) {
    const g = C.gen || (C.gen = DEF().gen), n = Math.max(2, Math.min(8, g.n | 0 || 5));
    g._style = g.style === 'any' ? Object.keys(STYLE)[Math.floor(Math.random() * 5)] : g.style;
    const old = C.pal === 'custom' && C.custom ? C.custom.stops.slice().sort((a, b) => a.p - b.p) : [];
    const lockedHue = old.find(s => s.lock);
    let h0 = lockedHue ? (() => { const l = toLab(hexRgb(lockedHue.c)); return Math.atan2(l[2], l[1]) * 180 / Math.PI; })() : baseHue(g.bias, g._style);
    const squeeze = g.bias === 'any' ? 1 : 0.45, offs = HARM[g.harmony] || HARM.analogous;
    g.base = h0;
    let cols = [];
    for (let i = 0; i < n; i++) { const h = h0 + offs[i % offs.length] * squeeze + rr(-8, 8); cols.push(genColor(g, h, i, n)); }
    if (g.order === 'ramp' && g._style !== 'deep') cols.sort((a, b) => a.L - b.L);
    const stops = cols.map((c, i) => ({ c: c.hex, p: n > 1 ? i / (n - 1) : 0 }));
    old.forEach((s, i) => { if (s.lock && i < stops.length) stops[i] = { c: s.c, p: s.p, lock: true }; });   // locked stops stay
    const acc = genColor({ _style: 'neon' }, h0 + 180, 0, 1).hex;
    C.custom = { name: 'Discovered', stops, accent: C.custom?.accentLock ? C.custom.accent : acc, accentLock: C.custom?.accentLock };
    C.pal = 'custom';
  }
  function evolveStep(C, dt) {
    const g = C.gen, st = C.custom.stops;
    if (!S.evo) {
      S.evoWait = (S.evoWait ?? 0) - dt; if (S.evoWait > 0) return;
      const free = st.map((s, i) => s.lock ? -1 : i).filter(i => i >= 0); if (!free.length) { S.evoWait = 5; return; }
      const i = free[Math.floor(Math.random() * free.length)];
      g._style = g.style === 'any' ? Object.keys(STYLE)[Math.floor(Math.random() * 5)] : g.style;
      const offs = HARM[g.harmony] || HARM.analogous, h = (g.base ?? baseHue(g.bias, g._style)) + offs[Math.floor(Math.random() * offs.length)] * (g.bias === 'any' ? 1 : 0.45) + rr(-12, 12);
      const to = genColor(g, h, i, st.length).hex, oldL = toLab(hexRgb(st[i].c)), tl = toLab(hexRgb(to));
      if (g.order === 'ramp') tl[0] = oldL[0];   // keep the gradient's light-to-dark order
      S.evo = { i, from: oldL, to: tl, t: 0, dur: Math.max(2, 36 / g.evolve) };
    }
    const E = S.evo; E.t += dt; const f = Math.min(1, E.t / E.dur), s = f * f * (3 - 2 * f);
    if (st[E.i]) st[E.i].c = rgbHex(fromLab(...E.from.map((v, k) => v + (E.to[k] - v) * s)));
    if (f >= 1) { S.evo = null; S.evoWait = Math.max(0.5, 60 / g.evolve - E.dur); }
  }
  // Pull color codes out of any text: #hex, a coolors.co link, a CSS gradient, a list.
  function parse(text) {
    const out = []; const re = /#([0-9a-f]{6}|[0-9a-f]{3})\b|\b([0-9a-f]{6})\b/gi; let m;
    while ((m = re.exec(text)) && out.length < 12) { let h = (m[1] || m[2]).toLowerCase(); if (h.length === 3) h = h.split('').map(c => c + c).join(''); out.push('#' + h); }
    return out;
  }

  // ---------- interface pieces (the lab places them in its Chromatic Engine section) ----------
  const UI = { sel: 0, drag: null, els: {} };
  function fork(C) {
    if (C.pal === 'custom' && C.custom) return C.custom;
    const b = resolve(C.pal, C); C.custom = { name: 'Custom (from ' + b.name + ')', stops: b.stops.map(s => ({ c: s.c, p: s.p })), accent: b.accent }; C.pal = 'custom'; return C.custom;
  }
  function chip(id, C, cur, onPick, onDel) {
    const pal = resolve(id, C), b = document.createElement('span'); b.className = 'cyc-chipw';
    b.innerHTML = `<button class="chip cyc-pal" type="button" aria-pressed="${id === cur}"><i style="background:${cssGrad(pal)}"></i>${(id === 'custom' ? nameOf(id, C) : pal.name).replace(/</g, '&lt;')}</button>${onDel ? '<button class="chip" type="button" aria-label="Delete">×</button>' : ''}`;
    b.children[0].addEventListener('click', () => onPick(id)); if (onDel) b.children[1].addEventListener('click', onDel);
    return b;
  }
  function mountLibrary(el, getC, changed) {
    UI.els.lib = el; UI.getC = getC; UI.changed = changed; renderLibrary();
  }
  function renderLibrary() {
    const el = UI.els.lib; if (!el) return; const C = UI.getC(); el.innerHTML = '';
    const pick = id => { C.pal = id; if (C.morph === 'journey') C.morph = 'off'; if (!C.on) { C.on = true; } UI.sel = 0; UI.changed('chroma.pal'); renderLibrary(); };
    const grp = (title, ids, del) => { if (!ids.length) return; const h = document.createElement('p'); h.className = 'lbl cygroup'; h.textContent = title; el.append(h);
      const box = document.createElement('div'); box.className = 'presets'; ids.forEach(id => box.append(chip(id, C, C.pal, pick, del ? () => { saveLib(lib().filter(m => 'u:' + m.name !== id)); if (C.pal === id) C.pal = 'alien'; UI.changed('chroma.pal'); renderLibrary(); } : null))); el.append(box); };
    grp('Curated', CURATED); grp('Optical art', OPTICAL); grp('Classic', CLASSIC);
    grp('Yours', lib().map(m => 'u:' + m.name), true);
    if (C.custom) grp('Working palette', ['custom']);
    const sb = UI.els.palB; if (sb) { const ids = [...allIds(), ...(C.custom ? ['custom'] : [])]; sb.innerHTML = ids.map(id => `<option value="${id}">${nameOf(id, C).replace(/</g, '&lt;')}</option>`).join(''); sb.value = C.palB; }
  }
  function mountEditor(el, getC, changed) {
    el.innerHTML = `<div class="cyc-ed"><div class="cyc-bar" id="cycBar"></div><div class="cyc-stops" id="cycStops"></div>
      <p class="note cyc-livel">Live colors (after modulation)</p><canvas class="cyc-live" id="cycLive" width="128" height="1"></canvas>
      <div class="cyc-stopctl"><label>Stop <input type="color" id="cycCol"></label><label class="toggle"><input type="checkbox" id="cycLock"> Lock</label>
      <button class="chip" type="button" id="cycAdd">Add stop</button><button class="chip" type="button" id="cycDel">Remove stop</button><label>Accent <input type="color" id="cycAcc"></label></div>
      <label class="lbl">Blend toward <select id="cycB"></select></label></div>`;
    const q = s => el.querySelector(s); UI.els.ed = el; UI.els.palB = q('#cycB');
    const bar = q('#cycBar'), stopsEl = q('#cycStops');
    const posOf = ev => { const r = bar.getBoundingClientRect(); return clamp01((ev.clientX - r.left) / r.width); };
    stopsEl.addEventListener('pointerdown', ev => {
      const h = ev.target.closest('.cyc-h'); if (!h) return; ev.preventDefault();
      UI.sel = +h.dataset.i; UI.drag = { id: ev.pointerId, i: UI.sel, moved: false }; h.setPointerCapture(ev.pointerId); refreshEditor();
    });
    stopsEl.addEventListener('pointermove', ev => {
      const d = UI.drag; if (!d || d.id !== ev.pointerId) return;
      const C = getC(), cu = fork(C); d.moved = true; cu.stops[d.i].p = posOf(ev); changed('chroma.custom'); refreshEditor();
    });
    const end = ev => { if (UI.drag && UI.drag.id === ev.pointerId) UI.drag = null; };
    stopsEl.addEventListener('pointerup', end); stopsEl.addEventListener('pointercancel', end);
    bar.addEventListener('click', ev => {   // tap the bar to add a stop there
      const C = getC(), p = posOf(ev), col = sampleBase(resolve(C.pal, C), C.interp, p), cu = fork(C);
      cu.stops.push({ c: col, p }); UI.sel = cu.stops.length - 1; changed('chroma.custom'); renderLibrary(); refreshEditor(true);
    });
    q('#cycCol').addEventListener('input', ev => { const cu = fork(getC()); if (cu.stops[UI.sel]) cu.stops[UI.sel].c = ev.target.value; changed('chroma.custom'); renderLibrary(); refreshEditor(); });
    q('#cycLock').addEventListener('change', ev => { const cu = fork(getC()); if (cu.stops[UI.sel]) cu.stops[UI.sel].lock = ev.target.checked; changed('chroma.custom'); refreshEditor(); });
    q('#cycAcc').addEventListener('input', ev => { const cu = fork(getC()); cu.accent = ev.target.value; cu.accentLock = true; changed('chroma.custom'); });
    q('#cycAdd').addEventListener('click', () => {
      const C = getC(), cu = fork(C), ps = cu.stops.map(s => s.p).sort((a, b) => a - b); let best = 0, at = 0.5;
      for (let i = 0; i < ps.length - 1; i++) if (ps[i + 1] - ps[i] > best) { best = ps[i + 1] - ps[i]; at = (ps[i] + ps[i + 1]) / 2; }
      cu.stops.push({ c: sampleBase(cu, C.interp, at), p: at }); UI.sel = cu.stops.length - 1; changed('chroma.custom'); renderLibrary(); refreshEditor(true);
    });
    q('#cycDel').addEventListener('click', () => { const cu = fork(getC()); if (cu.stops.length > 2) { cu.stops.splice(UI.sel, 1); UI.sel = 0; changed('chroma.custom'); renderLibrary(); refreshEditor(true); } });
    UI.els.palB.addEventListener('change', ev => { const C = getC(); C.palB = ev.target.value; changed('chroma.palB'); });
    refreshEditor(true);
    setInterval(() => {   // the live strip and the matrix meters
      if (!el.offsetParent) return;
      const cv = q('#cycLive'), c2 = cv.getContext('2d'), img = c2.createImageData(128, 1); img.data.set(S.bytes.subarray(0, 512)); c2.putImageData(img, 0, 0);
      UI.els.mods && UI.els.mods.querySelectorAll('.cyc-meter b').forEach((b, k) => b.style.width = Math.round((S.vals[k] || 0) * 100) + '%');
      const C = getC(); if (C.gen && C.gen.evolve > 0 && C.pal === 'custom' && !UI.drag) refreshEditor();
    }, 120);
  }
  function refreshEditor(rebuild) {
    const el = UI.els.ed; if (!el || !UI.getC) return; const C = UI.getC(), pal = resolve(C.pal, C);
    const q = s => el.querySelector(s), stopsEl = q('#cycStops');
    q('#cycBar').style.background = cssGrad(pal);
    if (rebuild || stopsEl.children.length !== pal.stops.length) stopsEl.innerHTML = pal.stops.map((s, i) => `<button class="cyc-h" type="button" data-i="${i}" aria-label="Color stop ${i + 1}"></button>`).join('');
    [...stopsEl.children].forEach((h, i) => { const s = pal.stops[i]; if (!s) return; h.style.left = (s.p * 100) + '%'; h.style.background = s.c; h.classList.toggle('sel', i === UI.sel); h.classList.toggle('lock', !!s.lock); });
    const s = pal.stops[UI.sel] || pal.stops[0];
    if (document.activeElement !== q('#cycCol')) q('#cycCol').value = s.c;
    q('#cycLock').checked = !!s.lock; q('#cycAcc').value = pal.accent || '#ffffff';
    if (UI.els.palB && document.activeElement !== UI.els.palB) UI.els.palB.value = C.palB;
  }
  function mountMods(el, getC, changed) {
    UI.els.mods = el;
    const C0 = getC(); if (!C0.mods) C0.mods = DEFAULT_MODS();
    const opts = (list, v) => list.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('');
    const msOf = x => x <= 0 ? 0 : Math.round(5 * Math.pow(1000, x / 1000)), xOf = ms => ms <= 5 ? 0 : Math.round(Math.log(ms / 5) / Math.log(1000) * 1000);
    const fmtMs = ms => ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s';
    const build = () => {
      const C = getC();
      el.innerHTML = C.mods.map((m, k) => `<div class="cyc-mod" data-k="${k}">
        <div class="cyc-mh"><input type="checkbox" class="on" aria-label="Slot ${k + 1} on"${m.on ? ' checked' : ''}><select class="src" aria-label="Source">${opts(SOURCES, m.src)}</select><span>→</span><select class="dst" aria-label="Destination">${opts(DESTS, m.dst)}</select><i class="cyc-meter"><b></b></i></div>
        <div class="cyc-m3"><label>Depth <output>${Math.round(m.depth * 100)}%</output><input type="range" class="depth" min="-100" max="100" value="${Math.round(m.depth * 100)}"></label>
        <label>Attack <output>${fmtMs(m.att)}</output><input type="range" class="att" min="0" max="1000" value="${xOf(m.att)}"></label>
        <label>Release <output>${fmtMs(m.rel)}</output><input type="range" class="rel" min="0" max="1000" value="${xOf(m.rel)}"></label>
        <label>Smoothing <output>${Math.round(m.smooth * 100)}%</output><input type="range" class="sm" min="0" max="100" value="${Math.round(m.smooth * 100)}"></label></div></div>`).join('')
        + '<button class="chip" type="button" id="cycModReset">Default modulation</button>';
      el.querySelectorAll('.cyc-mod').forEach(card => {
        const k = +card.dataset.k, m = () => getC().mods[k], out = c => card.querySelector('.' + c).previousElementSibling;
        card.querySelector('.on').addEventListener('change', e => { m().on = e.target.checked; changed('chroma.mods'); });
        card.querySelector('.src').addEventListener('change', e => { m().src = e.target.value; changed('chroma.mods'); });
        card.querySelector('.dst').addEventListener('change', e => { m().dst = e.target.value; changed('chroma.mods'); });
        card.querySelector('.depth').addEventListener('input', e => { m().depth = e.target.value / 100; out('depth').textContent = e.target.value + '%'; changed('chroma.mods'); });
        card.querySelector('.att').addEventListener('input', e => { m().att = msOf(+e.target.value); out('att').textContent = fmtMs(m().att); changed('chroma.mods'); });
        card.querySelector('.rel').addEventListener('input', e => { m().rel = msOf(+e.target.value); out('rel').textContent = fmtMs(m().rel); changed('chroma.mods'); });
        card.querySelector('.sm').addEventListener('input', e => { m().smooth = e.target.value / 100; out('sm').textContent = e.target.value + '%'; changed('chroma.mods'); });
      });
      el.querySelector('#cycModReset').addEventListener('click', () => { getC().mods = DEFAULT_MODS(); changed('chroma.mods'); build(); });
    };
    build(); UI.rebuildMods = build;
  }
  function mountLibTools(el, getC, changed) {
    el.innerHTML = `<div class="cysave"><input type="text" id="cycName" placeholder="Name this palette" maxlength="40"><button class="chip" type="button" id="cycSave">Save palette</button></div>
      <div class="cysave"><input type="text" id="cycImp" placeholder="Paste colors: #hex codes, a coolors.co link…"><button class="chip" type="button" id="cycImport">Import</button></div>
      <button class="chip" type="button" id="cycExport">Copy this palette's colors</button> <span class="note" id="cycMsg"></span>`;
    const q = s => el.querySelector(s), msg = t => { q('#cycMsg').textContent = t; };
    q('#cycSave').addEventListener('click', () => {
      const C = getC(), pal = resolve(C.pal, C), name = (q('#cycName').value.trim() || 'Palette ' + (lib().length + 1)).slice(0, 40);
      const l = lib().filter(m => m.name !== name); l.push({ name, stops: pal.stops.map(s => ({ c: s.c, p: s.p })), accent: pal.accent }); saveLib(l);
      C.pal = 'u:' + name; q('#cycName').value = ''; changed('chroma.pal'); renderLibrary(); msg('Saved: ' + name);
    });
    q('#cycImport').addEventListener('click', () => {
      const cols = parse(q('#cycImp').value); if (cols.length < 2) { msg('Found ' + cols.length + ' color code' + (cols.length === 1 ? '' : 's') + '; need at least 2.'); return; }
      const C = getC(); C.custom = { name: 'Imported', stops: cols.map((c, i) => ({ c, p: i / (cols.length - 1) })), accent: cols[cols.length - 1] }; C.pal = 'custom'; C.on = true;
      q('#cycImp').value = ''; changed('chroma.custom'); renderLibrary(); refreshEditor(true); msg('Imported ' + cols.length + ' colors.');
    });
    q('#cycExport').addEventListener('click', async () => {
      const C = getC(), txt = resolve(C.pal, C).stops.slice().sort((a, b) => a.p - b.p).map(s => s.c).join(', ');
      try { await navigator.clipboard.writeText(txt); msg('Copied: ' + txt); } catch { msg(txt); }
    });
  }
  function refresh() { if (UI.els.lib) { const C = UI.getC(); const key = C.pal + '|' + lib().length + '|' + !!C.custom + '|' + C.palB; if (key !== UI.libKey) { UI.libKey = key; renderLibrary(); } } if (!UI.drag) refreshEditor(); }

  return { spark, SP, PALS, CURATED, CLASSIC, OPTICAL, baseLut, MAPS, SOURCES, DESTS, DEF, DEFAULT_MODS, S, update, bind, glsl, sample, pal4, resolve, nameOf, allIds, randomize, parse, toLab, fromLab, hexRgb, rgbHex, fork,
    ui: { mountLibrary, mountEditor, mountMods, mountLibTools, refresh, renderLibrary, refreshEditor }, set eye(v) { S.eye = v; } };
})();
