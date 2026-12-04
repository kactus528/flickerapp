// ================= Cymatic Laboratory: Optical Laboratory =================
// A museum of living optical art: eight procedural engines (Liquid Interference, Dimensional Inflation, Moire Resonance,
// Infinite Vortex, Impossible Space, Chromatic Interference, Parallax Forest, Recursive Geometry) built from shared
// pattern generators and coordinate warps, colored by the Chromatic Engine (so flowing color, palettes and its
// modulation all apply), and driven by shared music signals through a generic modulation matrix.
// Shared pieces live here too: CymSig (music signals at several timescales), CymClock (the musical clock) and CymMod
// (the modulation matrix). Nothing moves the viewer; geometric rotation is off unless a setting asks for it.

// ---------- shared music signals ----------
// Seven bands from the fine spectrum, each normalized against its own recent peak (with a floor, so silence never
// gets amplified into noise), plus loudness, peaks, brightness, flux, onsets, stereo and energy at two timescales.
const CymSig = (() => {
  const BANDS = [['sub', 'Sub-bass', 20, 60], ['bass', 'Bass', 60, 250], ['lowmid', 'Low mids', 250, 500], ['mid', 'Mids', 500, 2000],
    ['upmid', 'Upper mids', 2000, 4000], ['treble', 'Treble', 4000, 10000], ['air', 'Air', 10000, 20000]];
  const bin = f => Math.max(0, Math.min(255, Math.round(256 * Math.log(Math.max(30, f) / 30) / Math.log(16000 / 30))));
  const st = { pk: {}, v: {}, hist: [], prevFine: null, fluxPk: 0.01, rmsPk: -60, eS: 0, eL: 0, bassT: 0, domS: 0 };
  const S = {};
  function update(A, F, dt, P) {
    P = P || {};
    const gain = P.gain ?? 0, floor = P.floor ?? -200, range = P.range ?? 40, curve = P.curve ?? 1, att = (P.att ?? 15) / 1000, rel = (P.rel ?? 220) / 1000;
    const lo = P.min ?? 0, hi = P.max ?? 1, sens = P.sens ?? 1, live = A && (A.active || F.genOn);
    const f = A && A.fine, shape = x => lo + (hi - lo) * Math.pow(Math.max(0, Math.min(1, x * sens)), curve);
    const follow = (k, x) => { const y = st.v[k] ?? 0, tau = x > y ? att : rel; st.v[k] = y + (x - y) * (tau > 0.002 ? 1 - Math.exp(-dt / tau) : 1); return st.v[k]; };
    // the loudest band lately: each band is measured against its own peak, but that peak never sinks more than 80 dB
    // below the loudest, so a nearly empty band is never amplified into noise (and silence stays silent)
    let top = -300; if (f) for (let b = 0; b < 256; b++) top = Math.max(top, f[b]); st.top = Math.max(top + gain, (st.top ?? -300) - 6 * dt);
    for (const [k, , f1, f2] of BANDS) {
      let db = -300; if (f) for (let b = bin(f1); b <= bin(f2); b++) db = Math.max(db, f[b]);
      db += gain;
      const pk = st.pk[k] = Math.max(db, (st.pk[k] ?? -300) - 6 * dt, st.top - 80, floor + range);
      const x = !live || db < floor ? 0 : P.norm === false ? (db - (st.top - range * 2)) / (range * 2) : (db - (pk - range)) / range;
      S[k] = follow(k, shape(x));
    }
    // loudness and peak
    const rdb = (A?.db ?? -120) + gain; st.rmsPk = Math.max(rdb, st.rmsPk - 6 * dt, -70);
    S.rms = follow('rms', shape(!live || rdb < floor ? 0 : (rdb - (st.rmsPk - range)) / range));
    let pkv = 0; if (A?.tdL) for (let i = 0; i < A.tdL.length; i += 4) pkv = Math.max(pkv, Math.abs(A.tdL[i]), Math.abs(A.tdR[i]));
    S.peak = follow('peak', live ? Math.min(1, pkv * 1.4) : 0);
    // spectral centroid (log scale) and flux
    let wsum = 1e-9, csum = 0, flux = 0;
    if (f) { const pf = st.prevFine || (st.prevFine = new Float32Array(256)); for (let b = 0; b < 256; b++) { const w = Math.pow(10, Math.max(-12, f[b]) / 20); wsum += w; csum += w * b; flux += Math.max(0, f[b] - pf[b]); pf[b] = f[b]; } }
    S.centroid = follow('centroid', live ? csum / wsum / 255 : 0);
    st.fluxPk = Math.max(flux, st.fluxPk * Math.exp(-dt / 4), 30); S.flux = follow('flux', live ? Math.min(1, flux / st.fluxPk) : 0);
    // dominant frequency, as a position on a log scale 20 Hz - 16 kHz
    const dom = A?.voiced && A.f0 > 0 ? A.f0 : A?.dom || 0;
    if (dom > 20 && S.rms > 0.05) st.domS += (Math.log(dom / 20) / Math.log(800) - st.domS) * (1 - Math.exp(-dt / 0.15));
    S.dominant = Math.max(0, Math.min(1, st.domS));
    // onsets: any, and in the bass (approximate: a bass rise over the last ~0.1 s)
    st.hist.push(S.bass); if (st.hist.length > 7) st.hist.shift();
    st.bassT -= dt; S.onset = F.beat ? 1 : 0; S.bassOnset = 0;
    if (F.kick !== undefined) S.bassOnset = F.kick > 0 ? 1 : 0;   // exact kicks from the lookahead timing
    else if (st.bassT <= 0 && S.bass - Math.min(...st.hist) > 0.18 && S.bass > 0.35) { S.bassOnset = 1; st.bassT = 0.18; }
    // stereo: balance (0 left, 0.5 center, 1 right) and width (how much differs between the channels)
    let l2 = 0, r2 = 0, s2 = 0, m2 = 0;
    if (A?.tdL) for (let i = 0; i < A.tdL.length; i += 2) { const l = A.tdL[i], r = A.tdR[i]; l2 += l * l; r2 += r * r; s2 += (l - r) * (l - r); m2 += (l + r) * (l + r); }
    const mono = Math.min(l2, r2) < Math.max(l2, r2) * 1e-4;   // a mono source arrives on one channel only: treat it as centered
    S.balance = follow('balance', live && !mono && l2 + r2 > 1e-7 ? 0.5 + 0.5 * (Math.sqrt(r2) - Math.sqrt(l2)) / (Math.sqrt(r2) + Math.sqrt(l2)) : 0.5);
    S.width = follow('width', live && !mono && m2 + s2 > 1e-7 ? Math.min(1, Math.sqrt(s2 / (m2 + s2)) * 1.6) : 0);
    // energy at two timescales: the last second or so, and the last ten
    st.eS += (S.rms - st.eS) * (1 - Math.exp(-dt / 1)); st.eL += (S.rms - st.eL) * (1 - Math.exp(-dt / 10));
    S.eShort = st.eS; S.eLong = st.eL;
    return S;
  }
  return { update, S, BANDS };
})();

// ---------- the musical clock ----------
// One beat phase shared by everything that keeps time. Automatic (from the detected beats, when the estimate is
// confident), manual, tapped, or free-running. Tempo changes glide and the phase never restarts.
const CymClock = (() => {
  const C = { bpm: 120, ph: 0, conf: 0, reliable: 0, taps: [], src: 'free' };
  function confidence() {
    const B = CymChroma.S.beats || []; if (B.length < 5) return 0;
    const g = []; for (let i = 1; i < B.length; i++) { const d = B[i] - B[i - 1]; if (d > 0.25 && d < 2) g.push(d); }
    if (g.length < 4) return 0;
    // off-beats and skipped beats are normal: a gap counts as steady if it is half, one or two beats of the estimate
    const beat = 60 / (CymChroma.S.bpm || 120); let ok = 0;
    for (const d of g) if ([0.5, 1, 2].some(k => Math.abs(d / (beat * k) - 1) < 0.12)) ok++;
    const recent = CymChroma.S.t - B[B.length - 1] < 4;
    return recent ? Math.max(0, Math.min(1, (ok / g.length - 0.4) / 0.5)) : 0;
  }
  function update(dt, F, P) {
    P = P || {}; const mult = P.mult ?? 1, mode = P.mode || 'auto', det = CymChroma.S.bpm || 0;
    C.conf += (confidence() - C.conf) * (1 - Math.exp(-dt / 1.5));
    let target;
    if (mode === 'auto' && det > 0 && C.conf > 0.35) { target = det * mult; C.reliable = target; C.src = 'detected'; }
    else if (mode === 'auto' && C.reliable) { target = C.reliable; C.src = 'last reliable'; }
    else { target = (P.bpm || 120) * mult; C.src = mode === 'auto' ? 'free-running' : mode; }
    C.bpm += (target - C.bpm) * (1 - Math.exp(-dt / 2));   // tempo corrections glide
    C.ph += dt * C.bpm / 60;
    if (mode === 'auto' && F.beat && C.conf > 0.35) { const x = C.ph + (P.nudge || 0), err = Math.round(x) - x; C.ph += err * 0.12 * C.conf; }   // ease onto the beat
    if (C.ph > 1e6) C.ph -= 1e6;
    return C;
  }
  function tap(P) {
    const now = performance.now() / 1000; C.taps = C.taps.filter(t => now - t < 3).concat(now);
    if (C.taps.length >= 3) { const g = []; for (let i = 1; i < C.taps.length; i++) g.push(C.taps[i] - C.taps[i - 1]); g.sort((a, b) => a - b);
      P.bpm = Math.round(60 / g[g.length >> 1] * 10) / 10; P.mode = 'manual'; C.ph = Math.round(C.ph); }
    return P.bpm;
  }
  // a beat-locked oscillator: one cycle every 'beats' beats, 0..1
  const lfo = (beats, phase) => 0.5 + 0.5 * Math.sin(2 * Math.PI * (C.ph / Math.max(0.25, beats) + (phase || 0)));
  return { C, update, tap, lfo };
})();

const MX_res = F => !!(F.mind && F.mind.ev.resolve && ((F.mindMaps || {}).tension ?? 1) > 0);   // a resolution
// ---------- the modulation matrix ----------
// Any source can move any numeric setting of the current artwork. Each slot shapes its source (curve, range), follows
// it (attack, release, smoothing) and adds depth x the setting's range to the setting's own value; several slots can
// share a destination, and the result is kept inside the setting's limits.
const CymMod = (() => {
  const SOURCES = [['sub', 'Sub-bass'], ['bass', 'Bass'], ['lowmid', 'Low mids'], ['mid', 'Mids'], ['upmid', 'Upper mids'], ['treble', 'Treble'], ['air', 'Air'],
    ['rms', 'Loudness'], ['peak', 'Peak'], ['centroid', 'Brightness of the sound'], ['flux', 'Spectral change'], ['dominant', 'Dominant pitch'], ['onset', 'Onsets'], ['bassOnset', 'Bass onsets (kicks, roughly)'],
    ['eShort', 'Energy, last second'], ['eLong', 'Energy, last ten seconds'], ['balance', 'Stereo balance'], ['width', 'Stereo width'],
    ...CymMind.SOURCES,
    ['beat', 'Beat-synced LFO'], ['lfo', 'Free LFO'], ['random', 'Smooth random'], ['headYaw', 'Head turn'], ['headPitch', 'Head tilt'], ['headX', 'Head side to side'], ['headY', 'Head up and down'], ['stickX', 'Controller stick sideways'], ['stickY', 'Controller stick forward']];
  const AUDIO = new Set(['sub', 'bass', 'lowmid', 'mid', 'upmid', 'treble', 'air', 'rms', 'peak', 'centroid', 'flux', 'dominant', 'onset', 'bassOnset', 'eShort', 'eLong', 'balance', 'width', ...CymMind.SOURCES.map(s => s[0])]);
  const CURVES = [['lin', 'Linear'], ['exp', 'Slow then fast'], ['log', 'Fast then slow'], ['s', 'S-curve']];
  const DIVS = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, 128];
  const st = [];
  const rnd = { a: Math.random(), b: Math.random(), t: 0 };
  const shapeC = (c, x) => c === 'exp' ? x * x : c === 'log' ? Math.sqrt(x) : c === 's' ? x * x * (3 - 2 * x) : x;
  const mk = (src, dst, depth, o) => Object.assign({ on: true, src, dst, depth, min: 0, max: 1, att: 20, rel: 300, curve: 'lin', smooth: 0, phase: 0, div: 16, hz: 0.1 }, o || {});
  // ctx: { sig, head: {yaw,pitch,x,y}, stick: [x,y], dt, noAudio, t }
  function sources(ctx) {
    const s = Object.assign({}, ctx.sig);
    rnd.t += ctx.dt * 0.05; if (rnd.t >= 1) { rnd.t -= 1; rnd.a = rnd.b; rnd.b = Math.random(); }
    s.random = rnd.a + (rnd.b - rnd.a) * (0.5 - 0.5 * Math.cos(Math.PI * rnd.t));
    const h = ctx.head || {}; s.headYaw = 0.5 + Math.max(-0.5, Math.min(0.5, (h.yaw || 0) / 1.6)); s.headPitch = 0.5 + Math.max(-0.5, Math.min(0.5, (h.pitch || 0) / 1.2));
    s.headX = 0.5 + Math.max(-0.5, Math.min(0.5, (h.x || 0))); s.headY = 0.5 + Math.max(-0.5, Math.min(0.5, (h.y || 0)));
    const sk = ctx.stick || [0, 0]; s.stickX = 0.5 + sk[0] * 0.5; s.stickY = 0.5 + sk[1] * 0.5;
    return s;
  }
  // defs: the artwork's settings [{k, min, max, int}] ; base: their values ; returns the modulated values
  function apply(slots, defs, base, ctx) {
    const src = sources(ctx), out = Object.assign({}, base), byK = {};
    for (const d of defs) byK[d.k] = d;
    (slots || []).forEach((m, i) => {
      const s = st[i] || (st[i] = { y: 0, z: 0 }), d = byK[m.dst];
      if (!m.on || !d || d.c) { st[i].v = 0; return; }
      let x;
      if (m.src === 'beat') x = CymClock.lfo(m.div, m.phase);
      else if (m.src === 'lfo') x = 0.5 + 0.5 * Math.sin(2 * Math.PI * (ctx.t * (m.hz || 0.1) + (m.phase || 0)));
      else x = ctx.noAudio && AUDIO.has(m.src) ? 0 : (src[m.src] ?? 0);
      x = (m.min ?? 0) + ((m.max ?? 1) - (m.min ?? 0)) * shapeC(m.curve, Math.max(0, Math.min(1, x)));
      const tau = (x > s.y ? m.att : m.rel) / 1000; s.y += (x - s.y) * (tau > 0.002 ? 1 - Math.exp(-ctx.dt / tau) : 1);
      let y = s.y; if (m.smooth > 0) { s.z += (y - s.z) * (1 - Math.exp(-ctx.dt / (m.smooth * 1.5))); y = s.z; } else s.z = y;
      s.v = y; out[m.dst] = (out[m.dst] ?? 0) + y * m.depth * (d.max - d.min);
    });
    for (const d of defs) if (!d.c && out[d.k] !== undefined) { let v = Math.max(d.min, Math.min(d.max, out[d.k])); out[d.k] = v; }
    return out;
  }
  const value = i => st[i]?.v || 0;
  return { SOURCES, CURVES, DIVS, AUDIO, mk, apply, value };
})();

// ---------- the engines ----------
const CymOptDefs = (() => {
  const { program, bindTex } = CymGL;
  // A setting: k key, l label, range, default, section, and flags: b basic, i whole numbers, g log slider, n nice range for Discover, o options (a choice)
  const p = (k, l, min, max, d, sec, f) => Object.assign({ k, l, min, max, d, sec }, f || {});
  const c = (k, l, o, d, sec, f) => Object.assign({ k, l, o, d, sec, c: true, min: 0, max: o.length - 1 }, f || {});
  const ENGINES = {
    liquid: { name: 'Liquid Interference', disp: true,
      variants: ['Vertical waves', 'Horizontal waves', 'Diagonal flow', 'Concentric ripples', 'Interlocking fields', 'Convex and concave', 'Travelling compression', 'Intersecting directions', 'Organic liquid'],
      params: [p('lines', 'Line count', 8, 160, 48, 'Pattern', { b: 1, i: 1, n: [20, 90] }), p('thick', 'Line thickness', 0.05, 0.9, 0.42, 'Pattern', { b: 1, n: [0.25, 0.6] }),
        p('amp', 'Wave amplitude', 0, 1.5, 0.35, 'Distortion', { b: 1, n: [0.1, 0.7] }), p('freq', 'Wave frequency', 0.3, 10, 2.2, 'Distortion', { b: 1, g: 1, n: [1, 5], h: 1 }),
        p('dir', 'Wave direction', 0, 180, 0, 'Geometry', { n: [0, 180] }), p('waves', 'Interacting waves', 1, 4, 2, 'Distortion', { i: 1, n: [1, 4] }), p('phase', 'Phase offset', 0, 1, 0, 'Motion'),
        p('distort', 'Distortion strength', 0, 2, 1, 'Distortion', { b: 1, n: [0.6, 1.4] }), p('sym', 'Symmetry (mirror folds, 0 off)', 0, 8, 0, 'Geometry', { i: 1, n: [0, 4] }),
        p('curve', 'Curvature', -1, 1, 0, 'Geometry', { n: [-0.4, 0.4] }), p('speed', 'Animation speed', 0, 1.5, 0.25, 'Motion', { b: 1, n: [0.05, 0.4] }), p('organic', 'Organic variation', 0, 1, 0.2, 'Distortion', { b: 1, n: [0, 0.6] }),
        p('fine', 'Fine distortion', 0, 1, 0.1, 'Distortion', { n: [0, 0.3] }), p('ripple', 'Travelling deformation waves', 0, 1.5, 0.6, 'Music', { n: [0.2, 1] }), p('complex', 'Complexity', 0, 1, 0.4, 'Music', { n: [0.1, 0.7] }),
        p('displace', 'Actual displacement', 0, 0.5, 0, 'Geometry'), p('circles', 'New circles on pulses', 0, 1, 0.7, 'Music', { b: 1, n: [0.4, 1] }), p('maxCircles', 'Most circles at once', 1, 8, 6, 'Music', { i: 1, n: [3, 8] }),
        p('grow', 'Ring growth (new rings per beat, concentric style)', 0, 2, 0.5, 'Music', { b: 1, n: [0.25, 1] })],
      mods: () => [CymMod.mk('sub', 'curve', 0.12, { att: 120, rel: 900, smooth: 0.4 }), CymMod.mk('mid', 'amp', 0.12, { att: 80, rel: 600 }), CymMod.mk('treble', 'fine', 0.25, { att: 10, rel: 150 }),
        CymMod.mk('eShort', 'complex', 0.35, { att: 400, rel: 2000 }), CymMod.mk('beat', 'phase', 0.25, { div: 16 })] },
    inflate: { name: 'Dimensional Inflation', disp: true,
      variants: ['Checkerboard', 'Dot grid', 'Hexagons', 'Diamonds', 'Triangles', 'Rounded squares', 'Nested cells', 'Colored tiles'],
      params: [p('density', 'Grid density', 4, 48, 16, 'Pattern', { b: 1, i: 1, n: [10, 28] }), p('gap', 'Cell spacing', 0, 0.6, 0.12, 'Pattern', { b: 1, n: [0, 0.3] }),
        p('strength', 'Inflation strength', -1, 1.5, 0.8, 'Distortion', { b: 1, n: [0.4, 1.2] }), p('radius', 'Inflation radius', 0.15, 1.4, 0.6, 'Distortion', { b: 1, n: [0.35, 0.9] }),
        p('centers', 'Distortion centers', 1, 5, 2, 'Distortion', { b: 1, i: 1, n: [1, 4] }), p('move', 'Center movement', 0, 1, 0.25, 'Motion', { b: 1, n: [0.1, 0.5] }),
        p('falloff', 'Falloff curve', 0.5, 4, 1.6, 'Distortion', { n: [1, 2.5] }), p('depth', 'Depth illusion', 0, 1.5, 0.7, 'Geometry', { b: 1, n: [0.4, 1] }),
        p('displace', 'Actual displacement', 0, 0.5, 0, 'Geometry'), p('persp', 'Perspective', 0, 1, 0, 'Geometry', { n: [0, 0.4] }), p('colorDist', 'Color distribution', 0, 1, 0.5, 'Pattern'),
        p('kick', 'Kick bulges', 0, 1.5, 0.7, 'Music', { n: [0.3, 1] }), p('small', 'Small bulges (treble)', 0, 1, 0.3, 'Music', { n: [0, 0.5] }), p('interact', 'Fields merge', 0, 1, 0.5, 'Distortion', { n: [0.2, 0.9] })],
      mods: () => [CymMod.mk('bass', 'radius', 0.18, { att: 60, rel: 700 }), CymMod.mk('mid', 'move', 0.3, { att: 300, rel: 1500 }), CymMod.mk('eLong', 'centers', 0.5, { att: 2000, rel: 6000 })] },
    moire: { name: 'Moiré Resonance', layers: true,
      variants: ['Two line fields', 'Ghost circles', 'Spokes over circles', 'Grids', 'Hexagonal', 'Dot matrices', 'Spirals', 'Polygon rings', 'Mixed layers'],
      params: [p('layers', 'Layers', 1, 6, 2, 'Layers', { b: 1, i: 1, n: [2, 3] }), c('blend', 'Blend', [['mul', 'Multiply'], ['add', 'Add'], ['diff', 'Difference'], ['min', 'Minimum'], ['max', 'Maximum'], ['alpha', 'Alpha'], ['thresh', 'Threshold'], ['xor', 'XOR']], 0, 'Layers', { b: 1 }),
        p('relRot', 'Relative rotation', 0, 20, 3, 'Layers', { b: 1, n: [0.5, 8] }), p('relFreq', 'Relative frequency', 0.8, 1.25, 1.03, 'Layers', { b: 1, n: [0.96, 1.08] }), p('sep', 'Layer separation', 0, 0.5, 0, 'Layers', { n: [0, 0.15] }),
        p('strength', 'Interference strength', 0, 1, 0.9, 'Layers', { n: [0.7, 1] }), p('density', 'Pattern density', 5, 120, 40, 'Pattern', { b: 1, g: 1, n: [20, 70] }), p('phaseDiff', 'Phase difference', 0, 1, 0, 'Layers'),
        p('rotSpeed', 'Rotation speed', 0, 1, 0.3, 'Motion', { b: 1, n: [0.1, 0.6] }), c('rotBeats', 'One relative turn per', [['4', '4 beats'], ['8', '8'], ['16', '16'], ['32', '32'], ['64', '64'], ['128', '128 beats']], 4, 'Motion'),
        p('scaleDiff', 'Scale difference', 0, 0.3, 0.02, 'Layers', { n: [0, 0.06] }), p('thick', 'Line thickness', 0.1, 0.8, 0.45, 'Pattern', { n: [0.3, 0.55] }), p('colorSep', 'Color separation', 0, 1, 0.3, 'Pattern', { n: [0, 0.5] }),
        c('t0', 'Layer A pattern', [], 0, 'Layers'), c('t1', 'Layer B pattern', [], 0, 'Layers'), c('t2', 'Layer C pattern', [], 1, 'Layers'), c('t3', 'Layer D pattern', [], 2, 'Layers'),
        p('rot0', 'Layer A rotation', -30, 30, 0, 'Music'), p('phase1', 'Layer B phase', 0, 1, 0, 'Music'), p('scale2', 'Layer C scale', -0.2, 0.2, 0, 'Music'), p('move3', 'Layer D shift', -0.5, 0.5, 0, 'Music')],
      mods: () => [CymMod.mk('bass', 'rot0', 0.03, { att: 150, rel: 1200, smooth: 0.5 }), CymMod.mk('mid', 'phase1', 0.25, { att: 100, rel: 800 }), CymMod.mk('treble', 'scale2', 0.05, { att: 30, rel: 400 }), CymMod.mk('beat', 'move3', 0.15, { div: 32 })] },
    vortex: { name: 'Infinite Vortex',
      variants: ['Logarithmic spiral', 'Archimedean spiral', 'Counter-spirals', 'Concentric rings', 'Nested polygons', 'Pinwheel', 'Radial tunnel', 'Interlocking arms', 'Several centers'],
      params: [p('arms', 'Spiral arms', 1, 16, 5, 'Pattern', { b: 1, i: 1, n: [2, 9] }), p('tight', 'Spiral tightness', -12, 12, 4, 'Geometry', { b: 1, n: [-6, 6] }),
        p('rot', 'Rotation speed', -0.5, 0.5, 0, 'Motion', { b: 1, n: [0, 0] }), p('radial', 'Radial flow speed', -1, 1, 0, 'Motion', { b: 1, n: [0, 0] }), p('density', 'Pattern density', 2, 40, 10, 'Pattern', { b: 1, n: [6, 18] }),
        p('depth', 'Tunnel depth', 0, 1, 0.5, 'Geometry', { b: 1, n: [0.2, 0.8] }), p('diam', 'Tunnel diameter', 0.3, 2, 1, 'Geometry'), p('opening', 'Central opening', 0, 0.5, 0.06, 'Geometry', { n: [0, 0.15] }),
        p('centers', 'Vortex centers', 1, 3, 1, 'Geometry', { i: 1 }), p('sym', 'Symmetry', 1, 6, 1, 'Geometry', { i: 1 }), p('twist', 'Twist', -2, 2, 0, 'Distortion', { n: [-0.8, 0.8] }), p('persp', 'Perspective', 0, 1, 0, 'Geometry'),
        p('thick', 'Line thickness', 0.1, 0.8, 0.45, 'Pattern', { n: [0.3, 0.6] }), p('expand', 'Expansion', -0.5, 0.5, 0, 'Music'), p('ripple', 'Radial waves', 0, 1.5, 0.5, 'Music', { n: [0.2, 1] }),
        c('flowMode', 'Colors travel', [['arm', 'Along the arms'], ['in', 'Toward the center'], ['out', 'Away from the center'], ['around', 'Around the circle'], ['alt', 'Opposite on alternate arms']], 0, 'Motion', { b: 1 })],
      mods: () => [CymMod.mk('bass', 'expand', 0.12, { att: 60, rel: 600 }), CymMod.mk('mid', 'tight', 0.06, { att: 200, rel: 1500, smooth: 0.4 }), CymMod.mk('treble', 'twist', 0.05, { att: 30, rel: 300 })] },
    impossible: { name: 'Impossible Space',
      variants: ['Endless corridor', 'Folding room', 'Inverted pyramid', 'Recursive doorways', 'Inside outside', 'Twisted hallway', 'Impossible stairs', 'Elastic room'],
      params: [p('tiles', 'Tile density', 2, 24, 8, 'Pattern', { b: 1, i: 1, n: [4, 14] }), p('persp', 'Perspective strength', 0.2, 1.5, 1, 'Geometry', { b: 1, n: [0.6, 1.2] }),
        p('fold', 'Folding strength', 0, 1, 0.4, 'Distortion', { b: 1, n: [0.2, 0.7] }), p('twist', 'Twist', -2, 2, 0, 'Distortion', { n: [-1, 1] }), p('depth', 'Apparent depth', 0.2, 3, 1, 'Geometry', { b: 1, n: [0.6, 1.6] }),
        p('recursion', 'Recursion depth', 1, 8, 4, 'Geometry', { i: 1, n: [3, 6] }), p('curve', 'Curvature', -1, 1, 0, 'Geometry', { n: [-0.3, 0.3] }), p('sym', 'Symmetry', 1, 8, 4, 'Geometry', { i: 1 }),
        p('repeat', 'Geometric repetition', 1, 6, 2, 'Pattern', { n: [1, 3] }), p('trans', 'Transition speed', 0, 1, 0.2, 'Motion', { b: 1, n: [0.05, 0.4] }), p('shade', 'Shading', 0, 1, 0.7, 'Geometry', { b: 1 }),
        p('detail', 'Surface detail', 0, 1, 0.2, 'Music'), p('ripple', 'Travelling distortions', 0, 1.5, 0.4, 'Music', { n: [0.1, 0.8] })],
      mods: () => [CymMod.mk('bass', 'fold', 0.15, { att: 100, rel: 1200, smooth: 0.4 }), CymMod.mk('mid', 'curve', 0.08, { att: 300, rel: 1500 }), CymMod.mk('treble', 'detail', 0.35, { att: 20, rel: 200 })] },
    chromatic: { name: 'Chromatic Interference', direct: true,
      variants: ['Interleaved stripes', 'Alternating grid', 'Nested rectangles', 'Concentric fields', 'Separated layers', 'Chromatic fringes', 'Shifting boundaries', 'Transparent overlaps'],
      params: [p('colors', 'Number of colors', 2, 8, 4, 'Pattern', { b: 1, i: 1, n: [3, 6] }), p('spacing', 'Color spacing', 2, 60, 14, 'Pattern', { b: 1, g: 1, n: [6, 30] }),
        p('sharp', 'Boundary sharpness', 0, 1, 0.85, 'Pattern', { b: 1, n: [0.4, 0.95] }), p('gradW', 'Gradient width', 0, 1, 0.2, 'Pattern', { n: [0, 0.5] }), p('disp', 'Chromatic displacement', 0, 0.5, 0.05, 'Distortion', { b: 1, n: [0, 0.15] }),
        p('hueSep', 'Hue separation', 0.05, 1, 0.5, 'Pattern', { b: 1, n: [0.25, 0.8] }), p('shift', 'Boundary drift', 0, 1, 0.15, 'Motion', { b: 1, n: [0.05, 0.3] }), p('nest', 'Nesting', 2, 12, 6, 'Geometry', { i: 1, n: [3, 9] }),
        p('angle', 'Angle', 0, 180, 0, 'Geometry'), p('overlap', 'Overlap transparency', 0, 1, 0.5, 'Pattern'), p('move', 'Colors move along the pattern', -1, 1, 0, 'Music'),
        p('rel', 'Hue relationships', -0.5, 0.5, 0, 'Music'), p('fringe', 'Chromatic separation', 0, 1, 0.2, 'Music')],
      mods: () => [CymMod.mk('bass', 'move', 0.2, { att: 80, rel: 900, smooth: 0.3 }), CymMod.mk('mid', 'rel', 0.08, { att: 300, rel: 1500, smooth: 0.5 }), CymMod.mk('treble', 'fringe', 0.3, { att: 30, rel: 300 })] },
    forest: { name: 'Parallax Forest', spatial: true,
      variants: ['Vertical rods', 'Horizontal rods', 'Diagonal rods', 'Ribbons', 'Suspended dots', 'Curved filaments', 'Hoops', 'Wireframe polygons', 'Transparent planes'],
      params: [p('count', 'Elements', 100, 5000, 1200, 'Geometry', { b: 1, i: 1, n: [600, 2000] }), p('layers', 'Layers', 1, 12, 5, 'Geometry', { b: 1, i: 1, n: [3, 8] }), p('spacing', 'Layer spacing', 0.2, 2, 0.7, 'Geometry', { n: [0.4, 1.1] }),
        p('thick', 'Element thickness', 0.003, 0.05, 0.012, 'Pattern', { b: 1, n: [0.006, 0.02] }), p('length', 'Element length', 0.2, 4, 1.6, 'Pattern', { b: 1, n: [0.6, 2.5] }),
        c('arrange', 'Arrangement', [['planes', 'Parallel planes'], ['cyl', 'Cylindrical forest'], ['sphere', 'Spherical shells'], ['radial', 'Radial array'], ['spiral', 'Spiral'], ['lattice', 'Lattice'], ['corridor', 'Corridor'], ['sculpt', 'Suspended sculpture']], 0, 'Geometry', { b: 1 }),
        p('alpha', 'Transparency', 0.1, 1, 0.7, 'Pattern'), p('spread', 'Spatial density', 0.5, 3, 1.4, 'Geometry', { n: [1, 2] }), p('depth', 'Depth', 1, 12, 6, 'Geometry', { n: [4, 9] }), p('sym', 'Symmetry', 0, 1, 0, 'Geometry'),
        p('amp', 'Movement amplitude', 0, 1, 0.4, 'Motion', { b: 1, n: [0.2, 0.6] }), p('interf', 'Interference strength', 0, 1, 0.5, 'Pattern'), p('bend', 'Bass bending', 0, 1, 0.6, 'Music'), p('wave', 'Travelling waves', 0, 1, 0.6, 'Music'),
        p('jitter', 'Fine movement', 0, 1, 0.2, 'Music'), p('stereo', 'Stereo sides', 0, 1, 0.5, 'Music'), c('waveBeats', 'A wave passes every', [['1', '1 beat'], ['2', '2 beats'], ['4', '4 beats'], ['8', '8 beats']], 2, 'Motion'),
        c('flowAlong', 'Colors travel', [['len', 'Along each element'], ['layer', 'Across the layers'], ['radial', 'Outward through the sculpture']], 0, 'Motion', { b: 1 })],
      mods: () => [] },   // bass, mids, treble and stereo drive the forest directly; these settings are how strongly
    recursive: { name: 'Recursive Geometry',
      variants: ['Nested squares', 'Nested triangles', 'Recursive hexagons', 'Sierpinski', 'Recursive circles', 'Polygonal mandala', 'Geometric fractal', 'Recursive tunnel'],
      params: [p('depth', 'Recursion depth', 2, 10, 6, 'Geometry', { b: 1, i: 1, n: [4, 8] }), p('ratio', 'Scale ratio', 0.35, 0.92, 0.7, 'Geometry', { b: 1, n: [0.55, 0.85] }),
        p('rotPer', 'Rotation per level', -45, 45, 12, 'Geometry', { b: 1, n: [-20, 20] }), p('trans', 'Translation per level', -0.5, 0.5, 0, 'Geometry', { n: [-0.15, 0.15] }), p('sym', 'Symmetry', 3, 12, 6, 'Geometry', { b: 1, i: 1, n: [4, 9] }),
        p('thick', 'Line thickness', 0.005, 0.06, 0.018, 'Pattern', { b: 1, n: [0.01, 0.03] }), p('persp', 'Perspective', 0, 1, 0, 'Geometry'), p('levelColor', 'Color per level', 0, 1, 0.6, 'Pattern', { n: [0.3, 0.9] }),
        p('react', 'Each scale answers its band', 0, 1.5, 0.8, 'Music'), p('reveal', 'Intensity reveals depth', 0, 1, 0.5, 'Music'), p('spin', 'Rotation', -0.3, 0.3, 0, 'Motion', { n: [0, 0] }),
        p('breathe', 'Breathing (beat-synced)', 0, 1, 0.3, 'Motion', { b: 1, n: [0.1, 0.5] }), c('flowDir', 'Colors travel', [['out', 'Largest to smallest'], ['in', 'Smallest to largest']], 0, 'Motion', { b: 1 })],
      mods: () => [] }
  };
  const MOIRE_TYPES = [['lines', 'Parallel lines'], ['circles', 'Concentric circles'], ['spokes', 'Radial spokes'], ['grid', 'Square grid'], ['hex', 'Hexagonal grid'], ['dots', 'Dot matrix'], ['spiral', 'Spiral'], ['poly', 'Polygon rings'], ['sine', 'Sinusoidal stripes']];
  for (const k of ['t0', 't1', 't2', 't3']) { const d = ENGINES.moire.params.find(x => x.k === k); d.o = MOIRE_TYPES; d.max = MOIRE_TYPES.length - 1; }
  const ORDER = ['liquid', 'inflate', 'moire', 'vortex', 'impossible', 'chromatic', 'forest', 'recursive'];
  const defaults = e => Object.fromEntries(ENGINES[e].params.map(d => [d.k, d.d]));
  const DEF = () => ({ engine: 'liquid', adv: false, p: Object.fromEntries(ORDER.map(e => [e, defaults(e)])), v: Object.fromEntries(ORDER.map(e => [e, 0])),
    mods: Object.fromEntries(ORDER.map(e => [e, ENGINES[e].mods()])), locks: {}, present: 'flat', spatialLayers: false, quality: 'auto',
    bright: 1, contrast: 0.9, densMax: 200, speedMax: 1, reduced: false, lowContrast: false, still: false, freeze: false, noAudio: false, solo: -1, ground: 1, spread: 0.25, seed: 0, mutation: 0.3 });
  return { ENGINES, ORDER, MOIRE_TYPES, DEF, defaults };
})();

// ---------- rendering: one procedural shader for the flat and wrap-around engines ----------
const CymOptic = (() => {
  const { program, bindTex, M } = CymGL;
  const { ENGINES, ORDER } = CymOptDefs;
  // shared by the vertex shader (for real displacement) and the fragment shader
  const COMMON = `
  const float PI = 3.14159265, TAU = 6.2831853;
  uniform int uE, uV, uPres; uniform float uP[24]; uniform float uT, uAsp, uRepX, uDisp; uniform vec4 uCen[8], uRip[4], uAcc;
  mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y); }
  vec2 curl(vec2 p) { const float e = 0.15; return vec2(vnoise(p + vec2(0.0, e)) - vnoise(p - vec2(0.0, e)), vnoise(p - vec2(e, 0.0)) - vnoise(p + vec2(e, 0.0))) / (2.0 * e); }
  vec2 foldSym(vec2 p, float n) { if (n < 0.5) return p; float a = atan(p.y, p.x), seg = PI / n; a = mod(a, 2.0 * seg); a = abs(a - seg); return vec2(cos(a), sin(a)) * length(p); }
  float ripples(vec2 p) { float d = 0.0; for (int k = 0; k < 4; k++) d += uRip[k].w * exp(-pow((length(p - uRip[k].xy) - uRip[k].z) / 0.1, 2.0)); return d; }
  // pattern coordinates from the surface coordinates: flat art keeps its aspect; wrap-around surfaces mirror at the
  // seams so the pattern stays continuous all the way round
  vec2 patCoord(vec2 uv) {
    if (uPres <= 1) return (uv * 2.0 - 1.0) * vec2(uAsp, 1.0);
    float x = 1.0 - abs(fract(uv.x * uRepX + 0.25) * 2.0 - 1.0);   // joins at your left and right; the pattern's center is in front
    return vec2((x * 2.0 - 1.0) * uAsp, uv.y * 2.0 - 1.0);
  }
  // Liquid Interference: the displacement field
  float liquidD(vec2 q) {
    float amp = uP[2], fr = uP[3], t = uT * uP[10], d = 0.0; int waves = int(uP[5]);
    for (int k = 0; k < 4; k++) {
      if (k >= waves) break;
      float fk = fr * pow(1.5, float(k)), a = amp / (1.0 + float(k) * 0.7);
      vec2 dk = (uV == 7 || uV == 4) ? vec2(cos(float(k) * 2.094 + 0.3), sin(float(k) * 2.094 + 0.3)) : vec2(sin(float(k) * 0.6), cos(float(k) * 0.6));
      d += sin(dot(q, dk) * fk + uP[6] * TAU + t * (1.0 + float(k) * 0.37) * (k == 1 || k == 3 ? -1.0 : 1.0)) * a;
    }
    d += uP[14] * sin(q.y * fr * 3.1 + q.x * 1.3 + t * 1.7) * amp * 0.35;
    d += (uP[11] + (uV == 8 ? 0.8 : 0.0)) * curl(q * 1.3 + vec2(t * 0.15, 0.0)).x * 0.25;
    d += uP[12] * 0.03 * sin(q.y * 47.0 + t * 5.0) * sin(q.x * 31.0 - t * 3.0);
    d += uP[9] * dot(q, q) * 0.5 + uP[13] * ripples(q) * 0.35;
    return d * uP[7];
  }
  vec2 liquidQ(vec2 p) { vec2 q = foldSym(rot2(-radians(uP[4])) * p, floor(uP[8])); if (uV == 2) q = rot2(-0.785398) * q; return q; }
  // Dimensional Inflation: height of the membrane and the warped grid coordinates
  float inflH(vec2 p, out vec2 q) {
    q = p; float h = 0.0, hm = 0.0;
    for (int i = 0; i < 8; i++) { vec4 c = uCen[i]; if (c.z <= 0.0) continue; vec2 d = p - c.xy; float f = c.w * pow(max(0.0, 1.0 - length(d) / c.z), uP[6]); h += f; hm = max(hm, abs(f) * sign(f)); q -= d * f * 0.55; }
    return mix(hm, h, uP[13]);
  }`;
  const VS = `#version 300 es
  layout(location = 0) in vec2 aUV; uniform mat4 uVP, uM; out vec2 vUV; out vec3 vW;
  ${COMMON}
  void main() {
    vec2 uv = aUV; vec3 pos, n;
    if (uPres == 0) { pos = vec3((uv.x * 2.0 - 1.0) * uAsp, uv.y * 2.0 - 1.0, 0.0); n = vec3(0.0, 0.0, 1.0); }
    else if (uPres == 1) { float a = (uv.x - 0.5) * 2.6; pos = vec3(sin(a) * 2.6, (uv.y * 2.0 - 1.0) * 1.3, -cos(a) * 2.6); n = -vec3(sin(a), 0.0, -cos(a)); }
    else if (uPres == 2) { float a = uv.x * TAU; pos = vec3(sin(a) * 3.0, (uv.y * 2.0 - 1.0) * 2.4, -cos(a) * 3.0); n = -vec3(sin(a), 0.0, -cos(a)); }
    else if (uPres == 3 || uPres == 4) { float lo = uv.x * TAU, la = uPres == 3 ? (uv.y - 0.5) * PI : mix(-0.2, 1.5707, uv.y); n = vec3(sin(lo) * cos(la), sin(la), -cos(lo) * cos(la)); pos = n * 3.2; n = -n; }
    else { float a = uv.x * TAU, z = mix(-1.0, -14.0, uv.y), r = mix(2.4, 0.35, uv.y); pos = vec3(sin(a) * r, cos(a) * r, z); n = -vec3(sin(a), cos(a), 0.0); }
    if (uDisp > 0.0) {   // real displacement: the membrane bulges toward you
      vec2 p = patCoord(uv), q; float h = uE == 1 ? inflH(p, q) : uE == 0 ? liquidD(liquidQ(p)) * 0.5 : 0.0;
      pos += n * h * uDisp * (uPres == 0 ? 1.0 : 3.0);
    }
    vUV = uv; vec4 w = uM * vec4(pos, 1.0); vW = w.xyz; gl_Position = uVP * w;
  }`;
  const FS = `#version 300 es
  precision highp float; precision highp int; in vec2 vUV; in vec3 vW; out vec4 o;
  ${COMMON}
  ${CymChroma.glsl(true)}
  uniform vec4 uLy[18]; uniform int uLyN, uBlend, uSolo, uOnly; uniform float uLev[10];
  uniform float uContrast, uBright, uGOff, uSpread, uDensMax, uLightMul, uEn, uFrame; uniform sampler2D uOwn; uniform int uUseOwn;
  uniform vec4 uSrc[8];   // circles planted by pulses: center, how far it has grown in (0 = fully), strength
  float gShade = 1.0, gT1 = 0.0, gT2 = 0.0, gT3 = 0.0, gM = 0.0; int gMode = 0;
  // a line of relative width 'duty' around every whole number of x; finer than a pixel, it fades to its average
  float stripeW(float x, float duty, float w) { w += 1e-5; float f = abs(fract(x + 0.5) - 0.5), c = 1.0 - smoothstep(duty * 0.5 - w, duty * 0.5 + w, f); return mix(duty, c, clamp(1.6 - w * 2.2, 0.0, 1.0)); }
  float stripe(float x, float duty) { return stripeW(x, duty, fwidth(x)); }
  float checker(vec2 g) { vec2 w = fwidth(g) + 1e-5; vec2 s = clamp(sin(PI * g) / (PI * w), -1.0, 1.0); return mix(0.5, 0.5 - 0.5 * s.x * s.y, clamp(1.6 - max(w.x, w.y) * 2.2, 0.0, 1.0)); }
  float cover(float d, float r) { float w = fwidth(d) + 1e-5; return 1.0 - smoothstep(r - w, r + w, d); }
  float polyD(vec2 p, float n) { float a = atan(p.y, p.x), seg = TAU / n; return length(p) * cos(mod(a, seg) - seg * 0.5) / cos(seg * 0.5); }

  vec4 eLiquid(vec2 p) {
    vec2 q = liquidQ(p); float d = liquidD(q), n = min(uP[0], uDensMax) * 0.5, duty = uP[1], amp = uP[2], fr = uP[3], t = uT * uP[10], x, fc;
    if (uV == 1) { x = q.y + d; fc = q.x; }
    else if (uV == 3) { x = length(q) + d * 0.5; fc = atan(q.y, q.x) / TAU; }
    else if (uV == 5) { x = q.x + d + amp * sin(q.y * fr) * cos(q.x * fr * 0.5); fc = q.y; }
    else if (uV == 6) { x = q.x + amp * 0.3 * sin(q.x * fr * 2.0 - t * 2.0) + d * 0.5; fc = q.y; }
    else { x = q.x + d; fc = q.y; }
    // pulses plant new circles: concentric rings grow around each and meet the others along a smooth seam; lines bend around them
    for (int k = 0; k < 8; k++) {
      vec4 S = uSrc[k]; if (S.w <= 0.0) continue;
      float dc = length(q - S.xy);
      if (uV == 3) { float xc = dc + S.z + d * 0.5, kk = 9.0; x = -log(exp(-kk * x) + exp(-kk * xc)) / kk; }
      else { float g = (1.0 - S.z / 1.2) * S.w; x += (q.x - S.x) / max(dc, 1e-3) * exp(-pow(dc / 0.35, 2.0)) * 0.35 * g; }
    }
    // ring growth: in the concentric style new rings keep appearing at every center and push the rest outward
    float v = stripe(x * n - (uV == 3 ? uAcc.x : 0.0), duty);
    if (uV == 4) { float v2 = stripe((q.y + d * 0.7) * n, duty); v = v + v2 - 2.0 * v * v2; }
    if (uV == 7) { float v2 = stripe(dot(q, vec2(0.5, 0.866)) * n + d * n * 0.5, duty), v3 = stripe(dot(q, vec2(-0.5, 0.866)) * n - d * n * 0.5, duty); v = max(v, max(v2, v3)); }
    return vec4(v, fc * 0.5 + 0.5, 0.0, 0.0);
  }
  vec4 eInflate(vec2 p) {
    vec2 q; float h = inflH(p, q), pr = uP[9];
    q.y = q.y / (1.0 + pr * 0.45 * (q.y + 1.0)); q.x /= 1.0 + pr * 0.25 * (p.y + 1.0);
    float den = min(uP[0], uDensMax), gap = uP[1];
    vec2 g = q * den * 0.5, cell = floor(g), f = fract(g) - 0.5; float v;
    if (uV == 0) v = checker(g) * cover(max(abs(f.x), abs(f.y)), 0.5 - gap * 0.5 + 1e-3) + checker(g) * step(gap, 1e-3) * 0.0;
    else if (uV == 1) v = cover(length(f), (0.5 - gap * 0.5) * 0.9);
    else if (uV == 2) { vec2 r = vec2(1.0, 1.732), h1 = mod(g, r) - r * 0.5, h2 = mod(g - r * 0.5, r) - r * 0.5, hh = dot(h1, h1) < dot(h2, h2) ? h1 : h2; v = cover(max(abs(hh.x), dot(abs(hh), vec2(0.5, 0.866))), 0.5 * (1.0 - gap)); }
    else if (uV == 3) v = checker(rot2(0.785398) * g * 1.414);
    else if (uV == 4) { vec2 s = vec2(g.x + g.y * 0.57735, g.y * 1.1547); v = checker(floor(s) + vec2(step(1.0, fract(s.x) + fract(s.y)) * 0.5, 0.0) * 2.0 + 0.5); }
    else if (uV == 5) { vec2 b = abs(f) - (0.5 - gap * 0.5 - 0.14); v = cover(length(max(b, 0.0)) + min(max(b.x, b.y), 0.0), 0.14); }
    else if (uV == 6) v = stripe(max(abs(f.x), abs(f.y)) * 4.0 + 0.5, 0.45);
    else { v = cover(max(abs(f.x), abs(f.y)), 0.5 - gap * 0.5 + 0.01); gMode = 1; gT1 = hash21(cell) * uP[10] + mod(cell.x + cell.y, 2.0) * (1.0 - uP[10]) * 0.5; gM = 0.0; }
    // the illusion of volume: light falls across the inflated membrane
    vec2 dh = vec2(dFdx(h), dFdy(h)) / (length(fwidth(p)) + 1e-5);
    gShade = clamp(1.0 + uP[7] * 0.12 * dot(dh, vec2(-0.6, 0.8)), 0.35, 1.6);
    return vec4(v, h * 0.6 + length(p) * 0.25, 0.0, 0.0);
  }
  float layerPat(int ty, vec2 p, float fr, float th, float ph) {
    if (ty == 0) return stripe(p.x * fr + ph, th);
    if (ty == 1) return stripe(length(p) * fr + ph, th);
    if (ty == 2) { float k = floor(fr * 2.0), a = atan(p.y, p.x), a2 = atan(-p.y, -p.x) + PI, x = a / TAU * k + ph; return stripeW(x, th, min(fwidth(x), fwidth(a2 / TAU * k))); }
    if (ty == 3) return max(stripe(p.x * fr + ph, th * 0.5), stripe(p.y * fr + ph, th * 0.5));
    if (ty == 4) return max(stripe(p.y * fr + ph, th * 0.45), max(stripe(dot(p, vec2(0.866, 0.5)) * fr + ph, th * 0.45), stripe(dot(p, vec2(-0.866, 0.5)) * fr + ph, th * 0.45)));
    if (ty == 5) { vec2 g = p * fr + ph, f = fract(g) - 0.5; float w = fwidth(g.x) + 1e-5, dd = 1.0 - smoothstep(th * 0.5 - w, th * 0.5 + w, length(f)); return mix(th * th * 0.785, dd, clamp(1.6 - w * 2.2, 0.0, 1.0)); }
    if (ty == 6) { float a = atan(p.y, p.x), a2 = atan(-p.y, -p.x) + PI, x = length(p) * fr + a / TAU + ph; return stripeW(x, th, min(fwidth(x), fwidth(length(p) * fr + a2 / TAU))); }
    if (ty == 7) { float a = atan(p.y, p.x), seg = TAU / 6.0, d = length(p) * cos(mod(a, seg) - seg * 0.5) / cos(seg * 0.5); return stripe(d * fr + ph, th); }
    float x = p.x * fr + ph, w = fwidth(x); return mix(0.5, 0.5 + 0.5 * cos(TAU * x), clamp(1.6 - w * 2.2, 0.0, 1.0));
  }
  vec4 eMoire(vec2 p) {
    float v = 0.0, fcw = 0.0, ws = 1e-4; bool first = true;
    for (int i = 0; i < 6; i++) {
      if (i >= uLyN) break;
      if ((uSolo >= 0 && i != uSolo) || (uOnly >= 0 && i != uOnly)) continue;
      vec4 A = uLy[i * 3], B = uLy[i * 3 + 1], C = uLy[i * 3 + 2];
      vec2 q = rot2(-A.z) * (p - B.xy) / A.w;
      float s = layerPat(int(A.x), q, min(A.y, uDensMax), C.x, B.z) * B.w;
      if (first) { v = s; first = false; }
      else if (uBlend == 0) v = 1.0 - (1.0 - v) * (1.0 - s);
      else if (uBlend == 1) v = min(1.0, v + s) * 0.5 + (v + s) * 0.25;
      else if (uBlend == 2) v = abs(v - s);
      else if (uBlend == 3) v = min(v, s);
      else if (uBlend == 4) v = max(v, s);
      else if (uBlend == 5) v = mix(v, s, 0.5);
      else if (uBlend == 6) v = smoothstep(0.85, 1.15, v + s);
      else v = v + s - 2.0 * v * s;
      fcw += s * C.y; ws += s;
    }
    return vec4(v, fcw / ws + length(p) * 0.15, 0.0, 0.0);
  }
  vec4 eVortex(vec2 p) {
    p.y *= 1.0 + uP[11] * 0.5 * p.y;
    float arms = max(1.0, floor(uP[0])), tight = uP[1], dens = min(uP[4], uDensMax), th = uP[12], dia = uP[6] * (1.0 + uP[13]);
    int nc = int(uP[8]); float A = 0.0, A2 = 0.0, LR = 0.0;
    for (int i = 0; i < 3; i++) {
      if (i >= nc) break;
      vec2 cc = nc == 1 ? vec2(0.0) : (i == 0 ? vec2(-0.5, 0.15) : i == 1 ? vec2(0.5, -0.15) : vec2(0.0, 0.55)) * uP[6];
      vec2 d = p - cc; float sg = i == 1 ? -1.0 : 1.0;
      A += atan(d.y, d.x) * sg; A2 += (atan(-d.y, -d.x) + PI) * sg; LR += log(max(length(d), 1e-3));
    }
    float sym = max(1.0, floor(uP[9]));
    float r = length(p) / dia, lr = LR / float(nc) - log(dia), z = mix(lr, -0.35 / max(r, 1e-3), uP[5]), tw = uP[10] * lr, ph = uAcc.y, rip = uP[14] * ripples(p) * 0.6;
    float k = arms * sym / TAU, a = A + uAcc.x, a2 = A2 + uAcc.x, x, x2, s;
    if (uV == 3) { x = z * dens * 0.5 + ph + rip; s = stripe(x, th); }
    else if (uV == 4) { float n = max(3.0, arms); x = log(max(polyD(rot2(uAcc.x) * p, n) / dia, 1e-3)) * dens * 0.5 + ph + rip; s = stripe(x, th); }
    else if (uV == 6) { float zz = 1.0 / max(r, 0.02); float sa = stripeW((a + tw) * k, th * 0.5, min(fwidth((a + tw) * k), fwidth((a2 + tw) * k))); s = max(stripe(zz * dens * 0.08 + ph + rip, th), sa); }
    else {
      float tz = uV == 1 ? r * dens : z * tight;
      x = (a + tw) * k + tz + ph + rip; x2 = (a2 + tw) * k + tz + ph + rip;
      float w = min(fwidth(x), fwidth(x2));
      if (uV == 2) { float y = -(a + tw) * k + tz + ph, y2 = -(a2 + tw) * k + tz + ph, s2 = stripeW(y, th, min(fwidth(y), fwidth(y2))); s = stripeW(x, th, w); s = s + s2 - 2.0 * s * s2; }
      else if (uV == 5) { s = stripeW((a + tw) * k, 0.5, min(fwidth((a + tw) * k), fwidth((a2 + tw) * k))); float rg = stripe(z * dens * 0.25, 0.5); s = s + rg - 2.0 * s * rg; }
      else if (uV == 7) { float arm = floor((a + tw) * k / 2.0 + 0.5), alt = mod(arm, 2.0) * 2.0 - 1.0; x = (a + tw) * k + tz * alt + ph + rip; x2 = (a2 + tw) * k + tz * alt + ph + rip; s = stripeW(x, th, min(fwidth(x), fwidth(x2))); }
      else s = stripeW(x, th, w);
    }
    s *= smoothstep(uP[7], uP[7] * 1.25 + 0.01, r);
    int fm = int(uP[15]); float fc = fm == 0 ? z * 0.15 : fm == 1 ? -r : fm == 2 ? r : fm == 3 ? a / TAU : z * 0.15 * (mod(floor((a + tw) * k), 2.0) * 2.0 - 1.0);
    return vec4(s, fc, 0.0, 0.0);
  }
  vec4 eImpossible(vec2 p) {
    p += normalize(p + 1e-4) * ripples(p) * uP[12] * 0.05;
    p *= 1.0 + uP[6] * 0.3 * dot(p, p);
    float tiles = min(uP[0], uDensMax), dep = uP[4], v, fc, sh = 1.0;
    if (uV == 3) {   // recursive doorways: frames within frames, each a door into the next
      float m = max(abs(p.x) * 0.75, abs(p.y)), lz = -log2(max(m, 1e-3)) * uP[5] * 0.5 + uAcc.z * 0.15;
      v = stripe(lz * 2.0, 0.3); float door = cover(abs(p.x) / max(m, 1e-3), 0.18) * step(p.y, 0.0); v = max(v, door * 0.8); sh = 0.55 + 0.45 * fract(lz); fc = lz * 0.1;
    } else if (uV == 4) {   // inside outside: reversible cubes; each one keeps flipping between protruding and receding
      vec2 g = p * tiles * 0.5, r = vec2(1.0, 1.732), h1 = mod(g, r) - r * 0.5, h2 = mod(g - r * 0.5, r) - r * 0.5, hh = dot(h1, h1) < dot(h2, h2) ? h1 : h2, id = g - hh;
      float a = atan(hh.y, hh.x), face = floor(mod((a + PI * 0.5) / (TAU / 3.0), 3.0));
      float flip = step(0.5, fract(uAcc.z * 0.05 + hash21(floor(id * vec2(2.0, 1.1547) + 0.5)) * uP[2]));
      float tone = face == 0.0 ? 1.0 : face == 1.0 ? 0.62 : 0.32; if (flip > 0.5) tone = face == 0.0 ? 0.32 : face == 1.0 ? 0.62 : 1.0;
      float edge = max(abs(hh.x), dot(abs(hh), vec2(0.5, 0.866))), spoke = min(abs(hh.x) + step(0.0, hh.y) * 9.0, min(abs(dot(hh, vec2(-0.5, 0.866))) + step(dot(hh, vec2(0.866, 0.5)), 0.0) * 9.0, abs(dot(hh, vec2(0.5, 0.866))) + step(dot(hh, vec2(-0.866, 0.5)), 0.0) * 9.0));   // the three inner edges of each cube
      v = max(cover(abs(edge - 0.5), 0.02), cover(spoke, 0.02)); sh = mix(1.0, tone, uP[10]); fc = face / 3.0 + length(p) * 0.1;
    } else if (uV == 6) {   // impossible stairs: isometric steps that climb forever
      vec2 g = p * tiles * 0.35; vec2 s = vec2(g.x * 0.866 - g.y * 0.5, g.y + g.x * 0.5);
      float st = floor(s.x + s.y), f = fract(s.x + s.y); float face = step(0.5, fract(s.x - s.y * 0.5));
      v = cover(abs(f - 0.5) , 0.04) + cover(abs(fract(s.x - s.y * 0.5) - 0.5), 0.03) * 0.6; sh = mix(1.0, face > 0.5 ? 0.55 : 0.9 - 0.25 * f, uP[10]); fc = st * 0.05;
    } else {   // corridors and rooms: a square tunnel whose walls carry the checkerboard
      vec2 q = p; if (uV == 5) q = rot2(uP[3] * 0.6 * log(max(max(abs(p.x), abs(p.y)), 1e-3))) * p;
      float m = max(abs(q.x), abs(q.y)), z = dep / max(m, 1e-3);
      if (uV == 1) z += uP[2] * 1.5 * sin(z * 0.5 + uAcc.z);
      if (uV == 2) z = -z;
      if (uV == 7) z *= 1.0 + 0.4 * sin(uAcc.z + m * 3.0) * uP[2];
      bool side = abs(q.x) > abs(q.y); float across = side ? q.y / m : q.x / m;
      v = checker(vec2(across * tiles * 0.5 * uP[8] * 0.5, z * tiles * 0.25 / max(uP[1], 0.05)));
      float tone = side ? (q.x > 0.0 ? 0.85 : 0.7) : (q.y > 0.0 ? 1.0 : 0.5);
      sh = mix(1.0, tone * (0.35 + 0.65 * smoothstep(0.0, 1.0, m)), uP[10]); fc = z * 0.03 + across * 0.1;
    }
    v = mix(v, v * (0.8 + 0.2 * sin(p.x * 90.0 + uT * 3.0) * sin(p.y * 70.0 - uT * 2.0)), uP[11]);
    gShade = sh; return vec4(v, fc, 0.0, 0.0);
  }
  // palette position of a band coordinate: one color per band, softened at the boundaries
  float bands(float x, float n, float sharp, float gw) {
    float k = floor(x), f = fract(x), w = fwidth(x) + 1e-4, soft = mix(0.5, 0.01, sharp) + w;
    float s = smoothstep(1.0 - soft, 1.0, f) + f * gw * 0.5; return mod(k + s, n) / n;
  }
  vec4 eChromatic(vec2 p) {
    float n = floor(uP[0]), sp = min(uP[1], uDensMax), sharp = uP[2], gw = uP[3], sep = clamp(uP[5] + uP[11], 0.02, 1.2), d = uP[4] + uP[12] * 0.08, sh = uAcc.w + uP[10];
    vec2 q = rot2(-radians(uP[8])) * p; float x;
    if (uV == 2) x = max(abs(q.x), abs(q.y) * 1.3) * uP[7] + sh;
    else if (uV == 3) x = length(q) * uP[7] + sh;
    else if (uV == 6) x = q.x * sp * 0.5 + 0.35 * sin(q.y * 2.0 + uT * 0.2) + sh;
    else x = q.x * sp * 0.5 + sh;
    gMode = 1; gT1 = bands(x, n, sharp, gw) * sep; gM = 0.0;
    if (uV == 1) { float row = floor(q.y * sp * 0.25); gT1 = bands(x + row * 1.5, n, sharp, gw) * sep; }
    if (uV == 4 || uV == 7) { float y = (uV == 4 ? q.y : dot(q, vec2(0.6, 0.8))) * sp * 0.5 - sh; gT2 = bands(y, n, sharp, gw) * sep + 0.13; gM = uP[9] * 0.6; }
    if (uV == 5 || d > 0.001) { gMode = uV == 5 || d > 0.02 ? 3 : 1; gT2 = bands(x + d * sp, n, sharp, gw) * sep; gT3 = bands(x - d * sp, n, sharp, gw) * sep; }
    return vec4(1.0, x / max(sp, 1.0), gT1, 1.0);
  }
  vec4 eRecursive(vec2 p) {
    p = rot2(uAcc.x) * p; p.y /= max(0.2, 1.0 - uP[6] * 0.4 * p.y);
    float D = uAcc.y, ratio = uP[1], rp = radians(uP[2]), th = uP[5], n = floor(uP[4]), cov = 0.0, lev = 0.0, s = 1.0 + uAcc.z;
    vec2 q = p;
    if (uV == 3 || uV == 6) {   // folding iterations: Sierpinski or a kaleidoscopic fractal
      vec2 z = p * 1.1; float scl = 1.0;
      for (int i = 0; i < 10; i++) {
        if (float(i) >= ceil(D)) break;
        float fade = clamp(D - float(i), 0.0, 1.0), dd;
        if (uV == 3) { dd = abs(max(dot(vec2(abs(z.x), z.y), vec2(0.866, 0.5)), -z.y) - 0.5) / scl;
          vec2 a = vec2(0.0, 1.0), b = vec2(-0.866, -0.5), c = vec2(0.866, -0.5), vtx = distance(z, a) < distance(z, b) ? (distance(z, a) < distance(z, c) ? a : c) : (distance(z, b) < distance(z, c) ? b : c);
          z = z * 2.0 - vtx; scl *= 2.0; }
        else { dd = abs(length(z) - 0.5) / scl; z = foldSym(z, n * 0.5); z = rot2(rp) * z; z = z / ratio - vec2(0.5 + uP[3], 0.0); scl /= ratio; }
        float c = cover(dd, th * (1.0 + uLev[i] * uP[8]) * 0.5) * fade;
        if (c > cov) { cov = c; lev = float(i); }
      }
    } else {
      for (int i = 0; i < 10; i++) {
        if (float(i) >= ceil(D)) break;
        float fade = clamp(D - float(i), 0.0, 1.0), dd;
        vec2 qq = q;
        if (uV == 0 || uV == 7) dd = abs(max(abs(qq.x), abs(qq.y)) - s);
        else if (uV == 1) dd = abs(polyD(rot2(PI * 0.5) * qq, 3.0) - s);
        else if (uV == 2) dd = abs(polyD(qq, 6.0) - s);
        else if (uV == 4) dd = abs(length(qq) - s);
        else dd = abs(polyD(foldSym(qq, n), n) - s);
        float c = cover(dd, th * (1.0 + uLev[i] * uP[8]) * (uV == 7 ? s : 1.0)) * fade;
        if (uV == 4) c = max(c, cover(abs(length(qq - vec2(s * 0.5, 0.0)) - s * 0.5), th) * fade * 0.6);
        if (c > cov) { cov = c; lev = float(i); }
        q = rot2(rp) * q; s *= ratio; q -= vec2(uP[3] * s, 0.0);
      }
    }
    float fc = lev / max(D, 1.0) * uP[7]; if (uP[12] > 0.5) fc = -fc;
    return vec4(cov, fc, 0.0, 0.0);
  }
  vec3 palAt(float t, vec2 p, float ground) {
    if (uUseOwn == 1) return texture(uOwn, vec2(t * 0.5 + ground * 0.5, 0.5)).rgb;
    cF = t * 0.5 + ground * 0.5 / max(uCFReps, 1.0);
    return chroma(t + ground, uEn, vec3(p.x, 0.0, p.y) * 0.5, vec3(0.0), vec3(0.0));
  }
  void main() {
    vec2 p = patCoord(vUV); vec4 R;
    if (uE == 0) R = eLiquid(p); else if (uE == 1) R = eInflate(p); else if (uE == 2) R = eMoire(p); else if (uE == 3) R = eVortex(p);
    else if (uE == 4) R = eImpossible(p); else if (uE == 5) R = eChromatic(p); else R = eRecursive(p);
    vec3 col, avg;
    if (gMode == 3) { col = vec3(palAt(gT2, p, 0.0).r, palAt(gT1, p, 0.0).g, palAt(gT3, p, 0.0).b); avg = palAt(gT1, p, 0.0); }
    else if (gMode == 1) { vec3 c1 = palAt(gT1, p, 0.0); col = mix(c1, palAt(gT2, p, 0.0), gM); vec3 gr = palAt(R.y * uSpread, p, uGOff); col = mix(gr, col, R.x); avg = mix(gr, c1, 0.5); }
    else { vec3 ink = palAt(R.y * uSpread, p, 0.0), gr = palAt(R.y * uSpread, p, uGOff); col = mix(gr, ink, R.x); avg = (ink + gr) * 0.5; }
    col = mix(avg, col, uContrast) * gShade * uBright;
    if (uOnly >= 0) { o = vec4(palAt(R.y * uSpread, p, 0.0) * uBright * uLightMul, R.x * uContrast); return; }   // one layer of a spatial moire
    if (uPres == 0) { vec2 e = abs(vUV * 2.0 - 1.0); float fr = max(e.x, e.y); col *= smoothstep(1.0, 0.985, fr); if (fr > 0.985) col += vec3(0.08) * uFrame; }
    o = vec4(col * uLightMul, 1.0);
  }`;
  let prog = null;
  const meshes = {};
  function mesh(gl, n) {
    if (meshes[n]) return meshes[n];
    const v = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n * 2; i++) v.push(i / (n * 2), j / n);
    const W = n * 2 + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n * 2; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return meshes[n] = { vao, count: idx.length, type: idx.length > 65535 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
  }
  const PRES = { flat: 0, curved: 1, cylinder: 2, sphere: 3, dome: 4, cone: 5 };
  return { VS, FS, COMMON, PRES, mesh, get prog() { return prog; }, set prog(v) { prog = v; } };
})();

// ---------- running the engines: settings + music + clock -> uniforms; Parallax Forest; Discover and Mutate ----------
const CymOptLab = (() => {
  const { program, bindTex, M } = CymGL;
  const { ENGINES, ORDER, MOIRE_TYPES } = CymOptDefs;
  const TAU = Math.PI * 2;
  // quality: [best .. lowest] caps on layers, recursion, mesh detail and forest elements
  const QCAP = { layers: [6, 4, 3, 2, 2], depth: [10, 8, 6, 5, 4], mesh: [64, 48, 32, 24, 16], inst: [5000, 3000, 1800, 1000, 600] };
  const QNAMES = { ultra: 0, high: 1, medium: 2, low: 3 };
  const MOIRE_VARIANT_TYPES = [[0, 0, 0, 0], [1, 1, 1, 1], [2, 1, 2, 1], [3, 3, 3, 3], [4, 4, 4, 4], [5, 5, 5, 5], [6, 6, 6, 6], [7, 7, 7, 7], [0, 1, 2, 5]];

  // ---- Parallax Forest: instanced rods, ribbons, dots, filaments, hoops, polygons and planes ----
  const SEG = 16;
  const FOREST_VS = `#version 300 es
  layout(location = 0) in vec4 iP; layout(location = 1) in vec4 iA; layout(location = 2) in vec4 iX;
  uniform mat4 uVP, uM; uniform vec3 uEyeW; uniform int uType, uFlowAlong, uUseOwn; uniform float uT, uThick, uBend, uWave, uWavePh, uJit, uStereo, uBal, uAmp, uInterf, uAlpha, uEn;
  uniform sampler2D uOwn;
  out vec4 vC; out vec2 vQ;
  ${CymChroma.glsl(false)}
  const float PI = 3.14159265, TAU = 6.2831853;
  void main() {
    int seg = gl_VertexID / 2; float t = float(seg) / ${SEG}.0, sd = float(gl_VertexID % 2) * 2.0 - 1.0;
    vec3 base = iP.xyz, ax = normalize(iA.xyz); float len = iA.w, layer = iP.w, ph = iX.x;
    vec3 up = abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), b1 = normalize(cross(ax, up)), b2 = cross(ax, b1), pt, tg = ax;
    if (uType == 6 || uType == 7) {   // hoops and polygons: rings around the axis
      float a = t * TAU; vec2 c = vec2(cos(a), sin(a));
      if (uType == 7) { float n = 3.0 + floor(iX.w * 4.0), k = t * n, i0 = floor(k), f = fract(k); vec2 v0 = vec2(cos(i0 / n * TAU), sin(i0 / n * TAU)), v1 = vec2(cos((i0 + 1.0) / n * TAU), sin((i0 + 1.0) / n * TAU)); c = mix(v0, v1, f); }
      pt = base + (b1 * c.x + b2 * c.y) * len * 0.5; tg = normalize(b1 * -c.y + b2 * c.x);
    } else if (uType == 8) { pt = base + ax * len * (t - 0.5); }
    else { pt = base + ax * len * (t - 0.5); if (uType == 5) pt += b1 * sin(t * PI * 1.5 + ph) * len * 0.18 + b2 * cos(t * TAU + ph) * len * 0.08; }
    // motion: a broad bend with the bass, waves passing from layer to layer, a fine tremor with the treble; each side follows its channel
    float side = 1.0 + uStereo * iX.y * (uBal * 2.0 - 1.0) * 1.5, env = sin(PI * t);
    vec3 off = b1 * (uBend * env * 0.25 + uWave * sin(TAU * (layer * 1.5 - uWavePh) + ph * 0.3) * env * 0.12) * len + (b2 * sin(uT * 13.0 + ph * 20.0 + t * 9.0)) * uJit * 0.02;
    pt += off * uAmp * side;
    vec4 w = uM * vec4(pt, 1.0); vec3 v = normalize(uEyeW - w.xyz), wd;
    if (uType == 3) wd = mat3(uM) * normalize(b1 * cos(ph + t * 2.0) + b2 * sin(ph + t * 2.0)) * 4.0;   // ribbons twist slowly along their length
    else if (uType == 8) wd = mat3(uM) * b1 * (len / max(uThick, 1e-4)) * 0.5;
    else wd = normalize(cross(mat3(uM) * tg, v));
    float thick = uType == 4 ? uThick * 2.2 : uThick;
    w.xyz += wd * thick * sd;
    float q = uFlowAlong == 0 ? t : uFlowAlong == 1 ? layer : iX.z;
    cF = q;
    vec3 col = uUseOwn == 1 ? texture(uOwn, vec2(q * 0.5, 0.5)).rgb : chroma(q, uEn, base * 0.3, mat3(uM) * ax, v);
    float band = mix(1.0, 0.25 + 0.75 * step(0.0, sin(w.y * 55.0)), uInterf);   // fixed bands in space: move your head and they interfere
    vC = vec4(col, uAlpha * band * (uType == 8 ? 0.25 : 1.0));
    vQ = vec2(sd, uType == 4 ? t * 2.0 - 1.0 : 0.0);
    gl_Position = uVP * w;
  }`;
  const FOREST_FS = `#version 300 es
  precision highp float; in vec4 vC; in vec2 vQ; out vec4 o; uniform float uLightMul;
  void main() { float r = length(vQ); if (r > 1.0) discard; float a = 1.0 - smoothstep(0.55, 1.0, r); o = vec4(vC.rgb * vC.a * a * uLightMul, 1.0); }`;
  let fprog = null;
  class Forest {
    constructor(gl) { this.gl = gl; this.key = ''; this.n = 0; this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); this.bend = 0; this.bv = 0; this.wph = 0; this.lastPh = null; }
    build(P, cap) {
      const n = Math.min(Math.round(P.count), cap), Lc = Math.max(1, Math.round(P.layers)), arr = ['planes', 'cyl', 'sphere', 'radial', 'spiral', 'lattice', 'corridor', 'sculpt'][P.arrange | 0] || 'planes';
      const ty = P.type | 0, key = [n, Lc, arr, ty, P.spacing, P.length, P.depth, P.spread, P.sym > 0.5, P.thick].map(x => typeof x === 'number' ? x.toFixed(3) : x).join('|');
      if (key === this.key) return; this.key = key;
      let seed = 1; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const d = new Float32Array(n * 12), sp = P.spread, L = P.length, dep = P.depth;
      const axisFor = i => ty === 1 ? [1, 0, 0] : ty === 2 ? [0.7071, 0.7071, 0] : ty === 0 ? [0, 1, 0] : [r() - 0.5, r() - 0.5, r() - 0.5];
      for (let i = 0; i < n; i++) {
        const layer = i % Lc, lf = Lc > 1 ? layer / (Lc - 1) : 0.5; let pos, ax = axisFor(i);
        if (arr === 'planes') pos = [(r() - 0.5) * 4 * sp, (r() - 0.5) * 2.6 * sp, -1.4 - layer * P.spacing];
        else if (arr === 'cyl') { const a = r() * TAU, rad = 1.3 + layer * P.spacing; pos = [Math.sin(a) * rad, (r() - 0.5) * 2.6 * sp, -Math.cos(a) * rad]; if (ty === 1) ax = [Math.cos(a), 0, Math.sin(a)]; }
        else if (arr === 'sphere') { const u = r() * 2 - 1, a = r() * TAU, rad = 1.6 + layer * P.spacing, s2 = Math.sqrt(1 - u * u); pos = [s2 * Math.cos(a) * rad, u * rad, s2 * Math.sin(a) * rad]; if (ty !== 0 && ty !== 1 && ty !== 2) ax = [s2 * Math.cos(a), u, s2 * Math.sin(a)]; }
        else if (arr === 'radial') { const u = r() * 2 - 1, a = r() * TAU, s2 = Math.sqrt(1 - u * u), dir = [s2 * Math.cos(a), u, s2 * Math.sin(a)], rad = 0.35 + lf * dep * 0.25; pos = [dir[0] * rad, dir[1] * rad, -3 + dir[2] * rad]; ax = dir; }
        else if (arr === 'spiral') { const k = i / n, a = k * TAU * 6 * sp, rad = 0.7 + lf * 0.8; pos = [Math.cos(a) * rad, Math.sin(a) * rad, -1.2 - k * dep]; if (ty === 0) ax = [-Math.sin(a), Math.cos(a), 0]; }
        else if (arr === 'lattice') { const g = Math.max(2, Math.round(Math.cbrt(n))), ix = i % g, iy = Math.floor(i / g) % g, iz = Math.floor(i / g / g); pos = [(ix / (g - 1) - 0.5) * 3.2 * sp, (iy / (g - 1) - 0.5) * 2.4 * sp, -1.3 - iz / Math.max(1, g - 1) * dep * 0.6]; ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][i % 3]; }
        else if (arr === 'corridor') { const sgn = i % 2 ? 1 : -1; pos = [sgn * (0.9 + layer * P.spacing * 0.4), (r() - 0.5) * 2.4 * sp, -0.6 - r() * dep]; }
        else { const u = r() * 2 - 1, a = r() * TAU, rad = Math.cbrt(r()) * 1.6 * sp, s2 = Math.sqrt(1 - u * u); pos = [s2 * Math.cos(a) * rad, u * rad, -3 + s2 * Math.sin(a) * rad];
          ax = [Math.sin(pos[1] * 1.7 + pos[2]), Math.cos(pos[0] * 1.3 - pos[2] * 0.7), Math.sin(pos[0] + pos[1] * 0.9)]; }
        if (P.sym > 0.5 && i % 2) { const j = (i - 1) * 12; pos = [-d[j], d[j + 1], d[j + 2]]; ax = [-d[j + 4], d[j + 5], d[j + 6]]; }
        const len = ty === 4 ? P.thick * 2.5 : ty === 6 || ty === 7 ? L * 0.35 : ty === 8 ? L * 0.5 : L * (0.6 + r() * 0.6);
        const rad = Math.hypot(pos[0], pos[1], pos[2] + 2) / (2 + dep * 0.5);
        d.set([pos[0], pos[1], pos[2], lf, ax[0], ax[1], ax[2], len, r() * TAU, Math.max(-1, Math.min(1, pos[0] / 1.5)), Math.min(1, rad), r()], i * 12);
      }
      const gl = this.gl; gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(k, 1); }
      gl.bindVertexArray(null); this.n = n;
    }
    update(dt, vals, sig, clk, tdt) {
      // a spring that the bass pushes, so bends swing back
      const k = 40, force = (sig.bass || 0) * vals.bend * k * 0.6; this.bv += (force - k * this.bend - 2 * 0.4 * Math.sqrt(k) * this.bv) * dt; this.bend += this.bv * dt;
      const ph = clk.ph; if (this.lastPh === null) this.lastPh = ph; const db = tdt > 0 ? Math.max(0, ph - this.lastPh) : 0; this.lastPh = ph;
      this.wph += db / Math.max(1, [1, 2, 4, 8][vals.waveBeats | 0] || 4);
    }
    draw(view, VP, V, vals, sig, t, own) {
      const gl = this.gl; if (!this.n) return;
      if (!fprog) fprog = program(gl, FOREST_VS, FOREST_FS);
      const u = fprog.u; gl.useProgram(fprog.p); CymChroma.bind(gl, u);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, V.model); gl.uniform3fv(u.uEyeW, view.eye);
      gl.uniform1i(u.uType, vals.type | 0); gl.uniform1i(u.uFlowAlong, vals.flowAlong | 0); gl.uniform1f(u.uT, t); gl.uniform1f(u.uThick, vals.thick);
      gl.uniform1f(u.uBend, this.bend); gl.uniform1f(u.uWave, vals.wave * (0.3 + (sig.mid || 0))); gl.uniform1f(u.uWavePh, this.wph); gl.uniform1f(u.uJit, vals.jitter * (sig.treble || 0) * 3);
      gl.uniform1f(u.uStereo, vals.stereo); gl.uniform1f(u.uBal, sig.balance ?? 0.5); gl.uniform1f(u.uAmp, vals.amp); gl.uniform1f(u.uInterf, vals.interf); gl.uniform1f(u.uAlpha, vals.alpha * 0.7);
      gl.uniform1f(u.uEn, sig.rms || 0); gl.uniform1f(u.uLightMul, V.lightMul * (vals.bright ?? 1));
      gl.uniform1i(u.uUseOwn, own ? 1 : 0); if (own) { bindTex(gl, 10, own); gl.uniform1i(u.uOwn, 10); }
      gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, this.n); gl.bindVertexArray(null);
      gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  // ---- the flat and wrap-around engines ----
  class Optic {
    constructor(gl) { this.gl = gl; this.t = 0; this.acc = [0, 0, 0, 0]; this.rip = []; this.bul = []; this.mv = 0; this.lastPh = null; this.forest = null; this.ownKey = ''; this.own = null; this.vals = {}; }
    qcap(P, F) { const q = P.quality && P.quality !== 'auto' ? QNAMES[P.quality] : Math.max(0, Math.min(4, (F.qi ?? 1))); return q; }
    ownLut(gl, C) {   // the palette as a plain texture, for when the Chromatic Engine is off
      const key = C.pal + JSON.stringify(C.custom?.stops || ''); if (key === this.ownKey && this.own) return this.own;
      const pal = CymChroma.resolve(C.pal, C), b = CymChroma.baseLut(pal, C.interp || 'oklab'), px = new Uint8Array(1024);
      for (let i = 0; i < 256; i++) { const u = 1 - Math.abs(1 - 2 * (i / 256)), j = Math.min(255, Math.round(u * 255)), c = CymChroma.fromLab(b[j * 3], b[j * 3 + 1], b[j * 3 + 2]); px.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], i * 4); }
      if (!this.own) this.own = gl.createTexture(); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.own);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.activeTexture(gl.TEXTURE0); this.ownKey = key; return this.own;
    }
    update(dt, F, P, pal, hands) {
      dt = Math.min(0.05, dt);
      const e = P.engine, def = ENGINES[e], sig = F.sig || {}, clk = CymClock.C, red = P.reduced ? 0.25 : 1, still = P.still || P.freeze;
      const tdt = still ? 0 : dt * Math.max(0.05, Math.min(1, P.speedMax ?? 1)) * red;
      this.t += tdt; this.P = P; this.F = F; this.qi = this.qcap(P, F);
      const base = Object.assign({}, P.p[e]);
      const vals = this.vals = CymMod.apply(P.mods?.[e], def.params, base, { sig, head: F.head, stick: F.stick, dt, noAudio: P.noAudio || still, t: this.t });
      const evAmp = (P.noAudio || still ? 0 : 1) * (P.reduced ? 0.3 : 1);
      // musical intelligence: each engine has a setting that tension pulls out of true and one that a melody opens or closes
      if (F.mind && !(P.noAudio || still)) {
        const X = { liquid: ['distort', 'freq', -1], inflate: ['displace', 'radius', 1], moire: ['scaleDiff', 'density', -1], vortex: ['twist', 'expand', 1], impossible: ['fold', 'depth', 1], chromatic: ['disp', 'spacing', 1], forest: ['jitter', 'spread', 1], recursive: ['rotPer', 'ratio', 1] }[e];
        const mm = F.mindMaps || {}, byK = Object.fromEntries(def.params.map(q => [q.k, q]));
        if (MX_res(F)) this.calm = 1; this.calm = Math.max(0, (this.calm || 0) - dt / 1.5);
        this.tens = (this.tens ?? 0) + (F.mind.tension * (mm.tension ?? 1) * (1 - this.calm) - (this.tens ?? 0)) * (1 - Math.exp(-dt / 0.6));
        this.cont = (this.cont ?? 0) + (F.mind.contour * (mm.contour ?? 1) - (this.cont ?? 0)) * (1 - Math.exp(-dt / 0.6));
        const bump = (k, x) => { const q = byK[k]; if (!q || q.c || vals[k] === undefined) return; vals[k] = Math.max(q.min, Math.min(q.max, vals[k] + x * (q.max - q.min))); };
        if (X) { bump(X[0], this.tens * 0.22); bump(X[1], this.cont * 0.12 * X[2]); }
      }
      // travelling ripples from bass onsets (liquid, vortex, impossible)
      if (sig.bassOnset && evAmp > 0 && (e === 'liquid' || e === 'vortex' || e === 'impossible')) {
        this.rip.push({ x: e === 'liquid' ? (Math.random() - 0.5) * 1.2 : 0, y: e === 'liquid' ? (Math.random() - 0.5) * 1.2 : 0, r: 0, a: evAmp }); if (this.rip.length > 4) this.rip.shift(); }
      // echoes: a weaker copy of the last ripple sets out again, from the same place (musical intelligence)
      const Mi = F.mind, mm = F.mindMaps || {};
      if (Mi && Mi.ev.echo && (mm.echo ?? 1) > 0 && evAmp > 0 && this.rip.length && (e === 'liquid' || e === 'vortex' || e === 'impossible')) { const last = this.rip[this.rip.length - 1]; this.rip.push({ x: last.x, y: last.y, r: 0, a: evAmp * (mm.echo ?? 1) * 0.75 * Math.pow(0.65, Mi.ev.echo.gen - 1) }); if (this.rip.length > 4) this.rip.shift(); }
      // each ripple lives as long as this track's bass rings (long 808s, long ripples; tight kicks, short ones)
      const rTau = Mi && CymMind.S.decay.kick && (mm.envelopes ?? 1) > 0 ? Math.max(0.45, Math.min(2.4, CymMind.S.decay.kick * 5)) : 1.1;
      for (const q of this.rip) { q.r += dt * 0.9; q.a *= Math.exp(-dt / rTau); } this.rip = this.rip.filter(q => q.a > 0.02 && q.r < 3);
      if (e === 'liquid') {   // rings grow out of every center at the music's pace: so many per beat, quicker when it's loud
        const ph = clk.ph; if (this.lastPh === null) this.lastPh = ph; const db = tdt > 0 ? Math.max(0, Math.min(1, ph - this.lastPh)) : 0; this.lastPh = ph;
        this.acc[0] += db * vals.grow * (0.5 + 0.8 * Math.min(1, sig.eShort || 0)) * (P.reduced ? 0.4 : 1);
      }
      if (e === 'liquid') {   // a strong bass pulse (at most one every couple of seconds) plants a new circle
        this.src = this.src || []; this.srcT = (this.srcT || 0) - dt;
        if ((sig.bassOnset || sig.onset) && evAmp > 0 && vals.circles > 0 && this.srcT <= 0 && Math.random() < vals.circles) {
          this.srcT = 2.6 - vals.circles * 1.6; this.src.push({ x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.4, z: 1.2, age: 0, s: evAmp, out: false });
          // over the limit: the oldest melts back into its neighbors while the new one grows in
          const live = this.src.filter(c => !c.out); if (live.length > Math.round(vals.maxCircles)) live[0].out = true; }
        for (const c of this.src) { c.age += dt;   // swell in, then stay part of the pattern
          if (c.out) c.z = Math.min(1.2, c.z + dt / 4 * 1.2); else c.z = c.age < 0.9 ? 1.2 * (1 - Math.sin(c.age / 0.9 * Math.PI / 2)) : 0; }
        this.src = this.src.filter(c => !(c.out && c.z >= 1.2)).slice(-8);
      }
      if (e === 'inflate') {
        this.mv += tdt * vals.move;
        if (sig.onset && evAmp > 0 && vals.kick > 0) { this.bul.push({ x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.6, r: 0.25, s: vals.kick * 0.8 * evAmp, big: 1 }); }
        if ((sig.treble || 0) > 0.75 && Math.random() < dt * 4 * vals.small && evAmp > 0) this.bul.push({ x: (Math.random() - 0.5) * 1.8, y: (Math.random() - 0.5) * 1.8, r: 0.12, s: 0.5 * evAmp, big: 0 });
        for (const b of this.bul) b.s *= Math.exp(-dt / (b.big ? 0.55 : 0.3)); this.bul = this.bul.filter(b => b.s > 0.02).slice(-3);
      }
      if (e === 'vortex') { this.acc[0] += tdt * vals.rot * TAU * 0.1; this.acc[1] += tdt * vals.radial * 0.5; }
      if (e === 'impossible') this.acc[2] += tdt * vals.trans * 0.6;
      if (e === 'chromatic') this.acc[3] += tdt * vals.shift * 0.3;
      if (e === 'recursive') {
        this.acc[0] += tdt * vals.spin;
        const D = Math.min(vals.depth, QCAP.depth[this.qi]); this.recD = Math.max(1.5, D * (1 - vals.reveal * (1 - Math.min(1, (sig.eShort || 0) * 1.6))));
        this.breath = still ? 0 : vals.breathe * 0.08 * Math.sin(TAU * clk.ph / 8) * red;
      }
      if (e === 'moire') { if (this.lastPh === null) this.lastPh = clk.ph; this.lastPh = clk.ph; }
      if (e === 'forest') { if (!this.forest) this.forest = new Forest(this.gl); this.forest.build(Object.assign({}, vals, { type: P.v.forest }), QCAP.inst[this.qi]); this.forest.update(dt, Object.assign({}, vals, { bend: vals.bend * evAmp }), sig, clk, tdt); }
    }
    uniforms(gl, u, V) {
      const P = this.P, e = P.engine, def = ENGINES[e], vals = this.vals, sig = this.F.sig || {}, clk = CymClock.C;
      gl.uniform1i(u.uE, ['liquid', 'inflate', 'moire', 'vortex', 'impossible', 'chromatic', 'recursive'].indexOf(e)); gl.uniform1i(u.uV, P.v[e] | 0);
      const arr = new Float32Array(24); def.params.forEach((d, i) => { if (i < 24) arr[i] = +vals[d.k] || 0; }); gl.uniform1fv(u.uP, arr);
      gl.uniform1f(u.uT, this.t);
      const rip = new Float32Array(16); this.rip.forEach((q, i) => rip.set([q.x, q.y, q.r, q.a], i * 4)); gl.uniform4fv(u.uRip, rip);
      const cen = new Float32Array(32);
      if (e === 'inflate') {
        const nc = Math.max(1, Math.min(5, vals.centers)), full = Math.floor(nc);
        for (let i = 0; i < 5; i++) {
          const w = i < full ? 1 : i === full ? nc - full : 0; if (w <= 0) continue;
          const m = this.mv;
          cen.set([0.6 * Math.sin(m * 0.31 * (1 + i * 0.37) + i * 2.1) * (i ? 1 : 0.5), 0.55 * Math.sin(m * 0.23 * (1 + i * 0.29) + i * 1.3) * (i ? 1 : 0.5), vals.radius * (1 - i * 0.12), vals.strength * w], i * 4);
        }
        this.bul.forEach((b, i) => cen.set([b.x, b.y, b.r, b.s], (5 + i) * 4));
      }
      gl.uniform4fv(u.uCen, cen);
      const src = new Float32Array(32); if (e === 'liquid') (this.src || []).forEach((c, i) => src.set([c.x, c.y, c.z, c.s], i * 4)); gl.uniform4fv(u.uSrc, src);
      gl.uniform4fv(u.uAcc, e === 'recursive' ? [this.acc[0], this.recD || 4, this.breath || 0, 0] : this.acc);
      // moire layers
      if (e === 'moire') {
        const n = Math.min(Math.round(vals.layers), QCAP.layers[this.qi]), ly = new Float32Array(72), osc = Math.sin(TAU * clk.ph / (+(['4', '8', '16', '32', '64', '128'][vals.rotBeats | 0]) || 64));
        for (let i = 0; i < n; i++) {
          const ty = vals['t' + Math.min(i, 3)] | 0, fr = vals.density * Math.pow(vals.relFreq, i) * (1 + i * vals.scaleDiff) * (i === 2 ? 1 + vals.scale2 : 1);
          const rot = (i * vals.relRot + osc * vals.rotSpeed * 6 * (i % 2 ? -1 : 1) * (i ? 1 : 0) + (i === 0 ? vals.rot0 : 0)) * Math.PI / 180;
          const ang = i * 2.4, px = vals.sep * i * Math.cos(ang) + (i === 3 ? vals.move3 : 0), py = vals.sep * i * Math.sin(ang);
          ly.set([ty, fr, rot, 1, px, py, i * vals.phaseDiff + (i === 1 ? vals.phase1 : 0), i ? vals.strength : 1, vals.thick, i * vals.colorSep, 0, 0], i * 12);
        }
        gl.uniform4fv(u.uLy, ly); gl.uniform1i(u.uLyN, n); gl.uniform1i(u.uBlend, vals.blend | 0); gl.uniform1i(u.uSolo, P.solo ?? -1);
      } else { gl.uniform1i(u.uLyN, 0); gl.uniform1i(u.uSolo, -1); }
      const lev = new Float32Array(10), B = ['sub', 'bass', 'lowmid', 'mid', 'upmid', 'treble', 'air'], D = Math.max(1, Math.round(this.recD || 6));
      for (let i = 0; i < 10; i++) lev[i] = P.noAudio ? 0 : sig[B[Math.min(6, Math.round(i / Math.max(1, D - 1) * 6))]] || 0;
      gl.uniform1fv(u.uLev, lev);
      const lowC = P.lowContrast ? 0.55 : 1;
      gl.uniform1f(u.uContrast, Math.min(P.contrast ?? 0.9, 1) * lowC); gl.uniform1f(u.uBright, P.bright ?? 1); gl.uniform1f(u.uGOff, P.ground ?? 1); gl.uniform1f(u.uSpread, P.spread ?? 0.25);
      gl.uniform1f(u.uDensMax, P.densMax ?? 200); gl.uniform1f(u.uLightMul, V.lightMul); gl.uniform1f(u.uEn, sig.rms || 0); gl.uniform1f(u.uFrame, 1);
    }
    draw(R, view, VP, V) {
      const gl = this.gl, P = this.P; if (!P) return;
      const useOwn = !CymChroma.S.on, own = useOwn ? this.ownLut(gl, this.F.chroma || { pal: 'bw' }) : null;
      if (P.engine === 'forest') { this.forest?.draw(view, VP, V, Object.assign({}, this.vals, { type: P.v.forest, bright: P.bright }), this.F.sig || {}, this.t, own); return; }
      if (!CymOptic.prog) CymOptic.prog = program(gl, CymOptic.VS, CymOptic.FS);
      const pr = CymOptic.prog, u = pr.u; gl.useProgram(pr.p); CymChroma.bind(gl, u);
      gl.uniform1i(u.uUseOwn, useOwn ? 1 : 0); if (own) { bindTex(gl, 10, own); gl.uniform1i(u.uOwn, 10); }
      this.uniforms(gl, u, V);
      const pres = CymOptic.PRES[P.present] ?? 0, m = CymOptic.mesh(gl, QCAP.mesh[this.qi]);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1i(u.uPres, pres);
      gl.uniform1f(u.uAsp, pres === 0 ? 1.25 : pres === 2 || pres === 5 ? 2.4 : pres === 1 ? 2.2 : 2.0); gl.uniform1f(u.uRepX, pres === 2 || pres >= 3 ? 2 : 1);
      const dsp = ENGINES[P.engine].disp ? (this.vals.displace || 0) : 0; gl.uniform1f(u.uDisp, P.reduced ? dsp * 0.3 : dsp);
      gl.disable(gl.CULL_FACE); gl.bindVertexArray(m.vao);
      if (P.engine === 'moire' && P.spatialLayers && pres === 0) {   // the layers hang one behind another: move your head and the interference changes
        gl.uniform1i(u.uOnly, -1); gl.uniform1i(u.uLyN, 0); gl.uniformMatrix4fv(u.uM, false, M.mul(V.model, M.trs([0, 0, -0.5], [0, 0, 0, 1], 1))); gl.disable(gl.BLEND);
        gl.drawElements(gl.TRIANGLES, m.count, m.type, 0);
        const n = Math.min(Math.round(this.vals.layers), QCAP.layers[this.qi]); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        this.uniforms(gl, u, V);
        for (let i = 0; i < n; i++) { gl.uniform1i(u.uOnly, i); gl.uniformMatrix4fv(u.uM, false, M.mul(V.model, M.trs([0, 0, -0.5 + (i + 1) * 0.12], [0, 0, 0, 1], 1))); gl.drawElements(gl.TRIANGLES, m.count, m.type, 0); }
        gl.depthMask(true); gl.uniform1i(u.uOnly, -1);
      } else { gl.uniform1i(u.uOnly, -1); gl.uniformMatrix4fv(u.uM, false, V.model); gl.disable(gl.BLEND); gl.drawElements(gl.TRIANGLES, m.count, m.type, 0); }
      gl.bindVertexArray(null);
    }
  }

  // ---- Discover and Mutate: coherent randomness, reproducible from a seed ----
  const rng = seed => { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const HARM = [1, 1.25, 4 / 3, 1.5, 2, 2.5, 3];
  const PALS_FOR_ART = ['bw', 'graphite', 'silver', 'sepia', 'tangerine', 'violet', 'cymag', 'solar', 'infrared', 'jewel', 'petrol', 'pastel', 'bauhaus', 'aurora', 'opal', 'alien', 'sunset2', 'psydub', 'llama', 'gold', 'ember'];
  const locked = (O, e, k) => !!(O.locks && O.locks[e] && O.locks[e][k]);
  function discover(O, C, seed) {
    const e = O.engine, def = ENGINES[e], R = rng(seed);
    if (!locked(O, e, '_variant')) O.v[e] = Math.floor(R() * def.variants.length);
    for (const d of def.params) {
      if (locked(O, e, d.k)) continue;
      let v;
      if (d.c) v = d.k.startsWith('t') && e === 'moire' ? MOIRE_VARIANT_TYPES[O.v.moire][+d.k[1]] : Math.floor(R() * d.o.length);
      else { const [a, b] = d.n || [d.min, d.max]; v = d.g ? a * Math.pow(b / a, R()) : a + (b - a) * R();
        if (d.h) v = Math.max(d.min, Math.min(d.max, (d.n ? d.n[0] : d.min) * HARM[Math.floor(R() * HARM.length)])); if (d.i) v = Math.round(v); }
      O.p[e][d.k] = v;
    }
    if (!locked(O, e, '_palette')) { C.pal = PALS_FOR_ART[Math.floor(R() * PALS_FOR_ART.length)]; C.on = true;
      const mono = ['bw', 'graphite', 'silver', 'sepia'].includes(C.pal); C.flow = Object.assign({}, C.flow, { on: !mono && R() < 0.75, speed: 0.015 + R() * 0.08, reps: 1 + Math.floor(R() * 3), dir: R() < 0.2 ? 'bi' : R() < 0.5 ? 'rev' : 'fwd', sync: 0 }); C.modsOn = !mono; }
    O.seed = seed;
  }
  function mutate(O, C, strength, seed) {
    const e = O.engine, def = ENGINES[e], R = rng(seed);
    for (const d of def.params) {
      if (locked(O, e, d.k)) continue;
      if (d.c) { if (R() < strength * 0.15) O.p[e][d.k] = Math.floor(R() * d.o.length); continue; }
      let v = O.p[e][d.k] + (R() - 0.5) * 2 * strength * 0.3 * (d.max - d.min); v = Math.max(d.min, Math.min(d.max, v)); if (d.i) v = Math.round(v); O.p[e][d.k] = v;
    }
    if (!locked(O, e, '_variant') && R() < strength * 0.1) O.v[e] = Math.floor(R() * def.variants.length);
    if (!locked(O, e, '_palette')) C.hue = Math.max(-180, Math.min(180, (C.hue || 0) + (R() - 0.5) * 40 * strength));
  }

  // ---- factory presets: three per engine ----
  const pp = (name, note, e, v, p, chroma, extra) => ({ name, note, cfg: Object.assign({ env: 'optic', optic: Object.assign({ engine: e, v: { [e]: v }, p: { [e]: p } }, extra || {}), chroma: Object.assign({ on: true, map: 'natural', modsOn: true }, chroma) }) });
  const fl = (speed, reps, dir, o) => ({ flow: Object.assign({ on: true, speed, reps: reps || 1, dir: dir || 'fwd', mode: 'cont', sync: 0, shape: 1, audio: 0, phase: 0, pause: false }, o || {}) });
  const PRESETS = [
    pp('Oceanic Riley', 'Slow monochrome waves rolling through dense parallel lines.', 'liquid', 0, { lines: 72, thick: 0.5, amp: 0.25, freq: 1.6, waves: 2, speed: 0.12, organic: 0.1 }, { pal: 'bw', modsOn: false, flow: { on: false } }, { spread: 0 }),
    pp('Acid Silk', 'Two wave fields interlocking in acid colors, the colors drifting along the lines.', 'liquid', 4, { lines: 30, amp: 0.5, freq: 2.5, waves: 3, organic: 0.4, speed: 0.25, thick: 0.5 }, Object.assign({ pal: 'violet' }, fl(0.04, 1)), { spread: 0.5 }),
    pp('Liquid Cathedral', 'Concentric ripples folded into sixfold symmetry, layered and slow.', 'liquid', 3, { lines: 60, amp: 0.4, sym: 6, curve: 0.2, speed: 0.15 }, Object.assign({ pal: 'gold' }, fl(0.03, 1))),
    pp('Breathing Geometry', 'A checkerboard membrane that swells and settles with the music.', 'inflate', 0, { density: 18, centers: 1, strength: 0.7, radius: 0.8, move: 0.05, depth: 0.8 }, { pal: 'bw', modsOn: false, flow: { on: false } }, { spread: 0, mods: { inflate: [CymMod.mk('bass', 'radius', 0.18, { att: 60, rel: 700 }), CymMod.mk('beat', 'strength', 0.12, { div: 8 })] } }),
    pp('Cellular Universe', 'Several fields of inflation drifting under a dot grid, merging and parting like cells.', 'inflate', 1, { density: 24, centers: 4, strength: 1, radius: 0.5, move: 0.4, interact: 0.9 }, Object.assign({ pal: 'aurora' }, fl(0.04, 2))),
    pp('Vega Dream', 'One great sphere pushing up through colored tiles.', 'inflate', 7, { density: 14, centers: 1, strength: 1.3, radius: 1, depth: 1.2, colorDist: 0.6 }, Object.assign({ pal: 'jewel' }, fl(0.02, 1))),
    pp('Harmonic Interference', 'Two line fields a few degrees apart, swaying slowly over 32 beats.', 'moire', 0, { layers: 2, relRot: 2, rotSpeed: 0.3, rotBeats: 3, density: 50, t0: 0, t1: 0 }, { pal: 'bw', modsOn: false, flow: { on: false } }, { spread: 0 }),
    pp('Ghost Geometry', 'Concentric circles laid over each other slightly off center: ghostly shapes appear between them.', 'moire', 1, { layers: 2, sep: 0.12, relFreq: 1.02, density: 40, t0: 1, t1: 1 }, { pal: 'silver', modsOn: false, flow: { on: false } }, { spread: 0 }),
    pp('Three Body Problem', 'Lines, circles and spokes, each moved by a different part of the music.', 'moire', 8, { layers: 3, blend: 7, density: 36, colorSep: 0.4, t0: 0, t1: 1, t2: 2 }, Object.assign({ pal: 'cymag' }, fl(0.03, 1))),
    pp('Event Horizon', 'A logarithmic spiral with its colors falling slowly inward.', 'vortex', 0, { arms: 6, tight: 3, depth: 0.7, flowMode: 1 }, Object.assign({ pal: 'ember' }, fl(0.05, 2))),
    pp('Lotus Spiral', 'Interlocking arms in perfect symmetry, colors running along them.', 'vortex', 7, { arms: 8, tight: 5 }, Object.assign({ pal: 'petrol' }, fl(0.04, 1))),
    pp('Psychedelic Drain', 'Counter-spiralling arms in full saturation, turning very slowly.', 'vortex', 2, { arms: 7, tight: 6, rot: 0.06 }, Object.assign({ pal: 'llama' }, fl(0.06, 2))),
    pp('Folding Cathedral', 'A checkered chamber whose depth folds back on itself.', 'impossible', 1, { tiles: 10, fold: 0.6, trans: 0.15 }, { pal: 'sepia', modsOn: false, flow: { on: false } }, { spread: 0 }),
    pp('Inside Outside', 'Cubes that keep flipping between protruding and receding.', 'impossible', 4, { tiles: 10, fold: 0.8, trans: 0.25, shade: 0.9 }, { pal: 'graphite', modsOn: false, flow: { on: false } }, { spread: 0 }),
    pp('Endless Corridor', 'Doorways within doorways, forever.', 'impossible', 3, { recursion: 5, trans: 0.2 }, { pal: 'silver', modsOn: false, flow: { on: false } }, { spread: 0.1 }),
    pp('Chromatic Mirage', 'Stripes of near-equal brightness: the colors seem to shimmer and move on their own.', 'chromatic', 0, { colors: 4, spacing: 18, sharp: 0.6, hueSep: 0.6 }, Object.assign({ pal: 'aurora', evenL: true, level: 0.65 }, fl(0.02, 1))),
    pp('Electric Bauhaus', 'Nested rectangles in primary colors.', 'chromatic', 2, { colors: 5, nest: 8, sharp: 0.95 }, { pal: 'bauhaus', flow: { on: false } }),
    pp('Opaline Dream', 'Soft concentric fields of pastel color, slowly drifting.', 'chromatic', 3, { colors: 6, sharp: 0.55, gradW: 0.4, nest: 7, hueSep: 0.9 }, Object.assign({ pal: 'opal', sat: 1.4 }, fl(0.02, 1))),
    pp('Crystal Rain', 'Planes of suspended luminous rods. Move your head: the layers slide across each other.', 'forest', 0, { arrange: 0, count: 1500, layers: 6, thick: 0.006, length: 2 }, Object.assign({ pal: 'aurora' }, fl(0.05, 2))),
    pp('Interference Temple', 'A corridor of rods with fixed bands of light: walk your gaze through it and patterns bloom.', 'forest', 0, { arrange: 6, layers: 8, interf: 0.9, thick: 0.01 }, { pal: 'gold', flow: { on: false } }),
    pp('Neural Canopy', 'A suspended sculpture of curved filaments with color currents flowing outward through it.', 'forest', 5, { arrange: 7, count: 1800, flowAlong: 2, length: 1.2 }, Object.assign({ pal: 'alien' }, fl(0.06, 2))),
    pp('Infinite Lotus', 'An eightfold mandala nested within itself.', 'recursive', 5, { sym: 8, depth: 9, ratio: 0.8, rotPer: 22, thick: 0.022, reveal: 0.15 }, { pal: 'sunset2', flow: { on: false } }, { spread: 0.7 }),
    pp('Fractal Machinery', 'Nested squares turning against each other like gears, breathing with the beat.', 'recursive', 0, { depth: 10, ratio: 0.84, rotPer: 9, breathe: 0.5, thick: 0.02, reveal: 0.15 }, { pal: 'tangerine', flow: { on: false } }, { spread: 0.6 }),
    pp('Cathedral of Echoes', 'A folding fractal whose every scale answers its own part of the spectrum.', 'recursive', 6, { depth: 8, react: 1.2, sym: 6, reveal: 0.2, thick: 0.02 }, { pal: 'jewel', flow: { on: false } }, { spread: 0.7 })
  ];
  return { Optic, Forest, discover, mutate, PRESETS, QCAP, MOIRE_VARIANT_TYPES, rng };
})();

// ---------- interface pieces for the Optical Laboratory sections ----------
const CymOptUI = (() => {
  const { ENGINES } = CymOptDefs;
  const SECS = ['Pattern', 'Geometry', 'Distortion', 'Layers', 'Motion', 'Music'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const toS = (d, v) => d.g ? Math.round(Math.log(v / d.min) / Math.log(d.max / d.min) * 1000) : Math.round((v - d.min) / (d.max - d.min) * 1000);
  const fromS = (d, x) => { let v = d.g ? d.min * Math.pow(d.max / d.min, x / 1000) : d.min + (d.max - d.min) * x / 1000; return d.i ? Math.round(v) : +v.toFixed(4); };
  const fmt = (d, v) => d.i ? String(Math.round(v)) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
  // the settings of the current artwork, grouped by section; Basic shows the essentials, Advanced everything
  function mountParams(el, api) {
    let key = '';
    const build = () => {
      const O = api.O(), e = O.engine, def = ENGINES[e]; key = e + '|' + O.adv + '|' + (O.v[e] | 0);
      const locks = (O.locks[e] = O.locks[e] || {});
      let h = '';
      for (const sec of SECS) {
        const ps = def.params.filter(d => d.sec === sec && (O.adv || d.b)); if (!ps.length) continue;
        h += `<div class="opsec"><div class="ophead"><span>${sec === 'Music' ? 'Music reactivity' : sec}</span><button class="chip opreset" type="button" data-sec="${sec}">Reset section</button></div>`;
        for (const d of ps) {
          const lk = `<label class="oplock" title="Keep this when randomizing"><input type="checkbox" data-lock="${d.k}"${locks[d.k] ? ' checked' : ''}>lock</label><button class="chip oprst" type="button" data-rst="${d.k}" aria-label="Reset ${esc(d.l)}">↺</button>`;
          if (d.c) h += `<div class="oprow"><div class="opl"><span>${esc(d.l)}</span>${lk}</div><div class="presets">${d.o.map(([v, n], i) => `<button class="chip" type="button" data-ch="${d.k}" data-i="${i}">${esc(n)}</button>`).join('')}</div></div>`;
          else h += `<div class="oprow"><div class="opl"><label for="op_${d.k}">${esc(d.l)} <output data-o="${d.k}"></output></label>${lk}</div><input type="range" id="op_${d.k}" data-k="${d.k}" min="0" max="1000"></div>`;
        }
        h += '</div>';
      }
      el.innerHTML = h;
      el.querySelectorAll('input[type=range]').forEach(inp => inp.addEventListener('input', () => { const O = api.O(), d = def.params.find(x => x.k === inp.dataset.k); O.p[O.engine][d.k] = fromS(d, +inp.value); api.changed('optic.p'); refresh(); }));
      el.querySelectorAll('[data-ch]').forEach(b => b.addEventListener('click', () => { const O = api.O(); O.p[O.engine][b.dataset.ch] = +b.dataset.i; api.changed('optic.p'); refresh(); }));
      el.querySelectorAll('[data-lock]').forEach(cb => cb.addEventListener('change', () => { const O = api.O(); (O.locks[O.engine] = O.locks[O.engine] || {})[cb.dataset.lock] = cb.checked; api.changed('optic.locks'); }));
      el.querySelectorAll('[data-rst]').forEach(b => b.addEventListener('click', () => { const O = api.O(), d = def.params.find(x => x.k === b.dataset.rst); O.p[O.engine][d.k] = d.d; api.changed('optic.p'); refresh(); }));
      el.querySelectorAll('[data-sec]').forEach(b => b.addEventListener('click', () => { const O = api.O(); for (const d of def.params) if (d.sec === b.dataset.sec) O.p[O.engine][d.k] = d.d; api.changed('optic.p'); refresh(); }));
      refresh();
    };
    const refresh = () => {
      const O = api.O(), e = O.engine, def = ENGINES[e];
      if (key !== e + '|' + O.adv + '|' + (O.v[e] | 0)) return build();
      for (const d of def.params) {
        const v = O.p[e][d.k] ?? d.d;
        if (d.c) el.querySelectorAll(`[data-ch="${d.k}"]`).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === (v | 0))));
        else { const inp = el.querySelector(`[data-k="${d.k}"]`), o = el.querySelector(`[data-o="${d.k}"]`); if (inp && document.activeElement !== inp) inp.value = toS(d, v); if (o) o.textContent = fmt(d, v); }
      }
    };
    build(); return { refresh, build };
  }
  // the modulation matrix of the current artwork
  function mountMods(el, api) {
    let key = '';
    const opts = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('');
    const msOf = x => x <= 0 ? 0 : Math.round(5 * Math.pow(1000, x / 1000)), xOf = ms => ms <= 5 ? 0 : Math.round(Math.log(ms / 5) / Math.log(1000) * 1000), fms = ms => ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s';
    const build = () => {
      const O = api.O(), e = O.engine, def = ENGINES[e], slots = O.mods[e] = O.mods[e] || [];
      key = e + '|' + slots.length;
      const dsts = def.params.filter(d => !d.c).map(d => [d.k, d.l]);
      el.innerHTML = slots.map((m, k) => `<div class="cyc-mod" data-k="${k}">
        <div class="cyc-mh"><input type="checkbox" class="on" aria-label="On"${m.on ? ' checked' : ''}><select class="src" aria-label="Source">${opts(CymMod.SOURCES, m.src)}</select><span>→</span><select class="dst" aria-label="Setting">${opts(dsts, m.dst)}</select><i class="cyc-meter"><b></b></i><button class="chip del" type="button" aria-label="Remove">×</button></div>
        <div class="cyc-m3"><label>Depth <output>${Math.round(m.depth * 100)}%</output><input type="range" class="depth" min="-100" max="100" value="${Math.round(m.depth * 100)}"></label>
        <label>Curve <select class="curve">${opts(CymMod.CURVES, m.curve)}</select></label>
        <label>Minimum <output>${Math.round((m.min ?? 0) * 100)}%</output><input type="range" class="mn" min="0" max="100" value="${Math.round((m.min ?? 0) * 100)}"></label>
        <label>Maximum <output>${Math.round((m.max ?? 1) * 100)}%</output><input type="range" class="mx" min="0" max="100" value="${Math.round((m.max ?? 1) * 100)}"></label>
        <label>Attack <output>${fms(m.att)}</output><input type="range" class="att" min="0" max="1000" value="${xOf(m.att)}"></label>
        <label>Release <output>${fms(m.rel)}</output><input type="range" class="rel" min="0" max="1000" value="${xOf(m.rel)}"></label>
        <label>Smoothing <output>${Math.round(m.smooth * 100)}%</output><input type="range" class="sm" min="0" max="100" value="${Math.round(m.smooth * 100)}"></label>
        <label>Phase <output>${Math.round((m.phase || 0) * 100)}%</output><input type="range" class="ph" min="0" max="100" value="${Math.round((m.phase || 0) * 100)}"></label>
        <label class="divl"${m.src === 'beat' ? '' : ' hidden'}>Cycle <select class="div">${CymMod.DIVS.map(d => `<option value="${d}"${d === m.div ? ' selected' : ''}>${d < 1 ? (d === 0.25 ? '¼' : '½') : d} beat${d === 1 ? '' : 's'}</option>`).join('')}</select></label>
        <label class="hzl"${m.src === 'lfo' ? '' : ' hidden'}>Rate <output>${(m.hz || 0.1).toFixed(2)} Hz</output><input type="range" class="hz" min="0" max="1000" value="${Math.round(Math.log((m.hz || 0.1) / 0.01) / Math.log(200) * 1000)}"></label></div></div>`).join('')
        + '<button class="chip" type="button" id="opModAdd">Add a modulation</button> <button class="chip" type="button" id="opModReset">This artwork\'s default reactions</button>';
      el.querySelectorAll('.cyc-mod').forEach(card => {
        const k = +card.dataset.k, m = () => api.O().mods[api.O().engine][k], out = c => card.querySelector('.' + c).previousElementSibling, ch = () => api.changed('optic.mods');
        card.querySelector('.on').addEventListener('change', e => { m().on = e.target.checked; ch(); });
        card.querySelector('.src').addEventListener('change', e => { m().src = e.target.value; card.querySelector('.divl').hidden = m().src !== 'beat'; card.querySelector('.hzl').hidden = m().src !== 'lfo'; ch(); });
        card.querySelector('.dst').addEventListener('change', e => { m().dst = e.target.value; ch(); });
        card.querySelector('.curve').addEventListener('change', e => { m().curve = e.target.value; ch(); });
        card.querySelector('.div').addEventListener('change', e => { m().div = +e.target.value; ch(); });
        card.querySelector('.del').addEventListener('click', () => { api.O().mods[api.O().engine].splice(k, 1); ch(); build(); });
        const sl = (c, f, txt) => card.querySelector('.' + c).addEventListener('input', e => { f(+e.target.value); out(c).textContent = txt(); ch(); });
        sl('depth', v => m().depth = v / 100, () => Math.round(m().depth * 100) + '%'); sl('mn', v => m().min = v / 100, () => Math.round(m().min * 100) + '%'); sl('mx', v => m().max = v / 100, () => Math.round(m().max * 100) + '%');
        sl('att', v => m().att = msOf(v), () => fms(m().att)); sl('rel', v => m().rel = msOf(v), () => fms(m().rel)); sl('sm', v => m().smooth = v / 100, () => Math.round(m().smooth * 100) + '%');
        sl('ph', v => m().phase = v / 100, () => Math.round(m().phase * 100) + '%'); sl('hz', v => m().hz = +(0.01 * Math.pow(200, v / 1000)).toFixed(3), () => m().hz.toFixed(2) + ' Hz');
      });
      el.querySelector('#opModAdd').addEventListener('click', () => { const O = api.O(), d = ENGINES[O.engine].params.find(x => !x.c); O.mods[O.engine].push(CymMod.mk('bass', d.k, 0.2)); api.changed('optic.mods'); build(); });
      el.querySelector('#opModReset').addEventListener('click', () => { const O = api.O(); O.mods[O.engine] = ENGINES[O.engine].mods(); api.changed('optic.mods'); build(); });
    };
    const refresh = () => { const O = api.O(); if (key !== O.engine + '|' + (O.mods[O.engine] || []).length) build(); el.querySelectorAll('.cyc-meter b').forEach((b, k) => b.style.width = Math.round(Math.min(1, CymMod.value(k)) * 100) + '%'); };
    build(); setInterval(() => { if (el.offsetParent) refresh(); }, 150); return { refresh, build };
  }
  return { mountParams, mountMods, SECS };
})();
