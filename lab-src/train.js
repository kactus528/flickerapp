// ================= Cymatic Laboratory: training the musical intelligence (CymTrain) =================
// Your thumbs up and down tune the Musical Intelligence Engine toward your taste. Nothing here is a neural network:
// every lesson is a small, explainable nudge to one of the engine's own settings (how strong a reaction is, or how
// readily something is detected), and each lesson remembers what kind of music it was given in (how spacious, how
// echoey, how long the sounds ring, how tense, how fast, plucked or swelling). A setting's learned value is a weighted
// average of the lessons given in music like the music playing now, pulled toward your own slider setting until enough
// lessons agree, so a single stray rating can't wreck anything and different kinds of music can end up different.
const CymTrain = (() => {
  // ---- what can be learned ----
  // style: how strongly the visuals express something; detect: how readily the engine hears it (higher = stricter)
  const PARAMS = {
    'maps.envelopes': { l: 'Sound shapes (hits fade as the sound does)', kind: 'style', min: 0, max: 1 },
    'maps.echo': { l: 'Echo copies', kind: 'style', min: 0, max: 1 },
    'maps.tension': { l: 'Tension distortion', kind: 'style', min: 0, max: 1 },
    'maps.contour': { l: 'Melody expansion', kind: 'style', min: 0, max: 1 },
    'maps.pads': { l: 'Pad color fields', kind: 'style', min: 0, max: 1 },
    'maps.still': { l: 'Stillness in silence', kind: 'style', min: 0, max: 1 },
    'maps.call': { l: 'Call and response', kind: 'style', min: 0, max: 1 },
    'maps.scene': { l: 'Scene changes', kind: 'style', min: 0.25, max: 2 },
    'maps.motif': { l: 'Motifs bringing back their colors and structures', kind: 'style', min: 0, max: 1 },
    'expr': { l: 'Expressiveness (how many sounds get a reaction)', kind: 'style', min: 0.05, max: 1 },
    'restraint': { l: 'Restraint during build-ups', kind: 'style', min: 0, max: 1 },
    'ahead': { l: 'Anticipation', kind: 'style', min: 0, max: 250 },
    'det.echoSim': { l: 'How alike an echo must sound', kind: 'detect', min: 0.75, max: 0.99 },
    'det.echoDb': { l: 'How much quieter an echo must be', kind: 'detect', min: 0.5, max: 6 },
    'det.dropDb': { l: 'How big a drop must be', kind: 'detect', min: 4, max: 16 },
    'det.build': { l: 'How long a build-up must last', kind: 'detect', min: 1.5, max: 6 },
    'det.motifSim': { l: 'How alike a returning motif must be', kind: 'detect', min: 0.85, max: 0.985 },
    'det.note': { l: 'How clear a note must be', kind: 'detect', min: 1.4, max: 3.6 },
    'det.kick': { l: 'How sharp a kick must be', kind: 'detect', min: 0.6, max: 1.7 },
    'det.snare': { l: 'How sharp a snare must be', kind: 'detect', min: 0.6, max: 1.7 },
    'det.hat': { l: 'How sharp a hi-hat must be', kind: 'detect', min: 0.6, max: 1.7 },
  };
  const DET_DEF = { echoSim: 0.9, echoDb: 1.5, dropDb: 9, build: 3, motifSim: 0.93, note: 2.2, kick: 1, snare: 1, hat: 1 };
  // ---- the moments you can rate: what happened, which style it used, which detection decided it ----
  const KINDS = {
    echo: { l: 'Echo → a fainter copy', style: 'maps.echo', det: ['det.echoSim', 'det.echoDb'], miss: 'an echo' },
    drop: { l: 'Drop!', style: 'restraint', det: ['det.dropDb'], miss: 'a drop' },
    build: { l: 'Holding back during a build-up', style: 'restraint', det: ['det.build'] },
    resolve: { l: 'Resolution → back to symmetry', style: 'maps.tension' },
    tension: { l: 'Tension → distortion', style: 'maps.tension' },
    motif: { l: 'A motif came back (and its colors / structure)', style: 'maps.motif', det: ['det.motifSim'] },
    turn: { l: 'The two voices took turns', style: 'maps.call' },
    still: { l: 'Silence → stillness', style: 'maps.still' },
    contour: { l: 'Melody → opening / closing', style: 'maps.contour' },
    pad: { l: 'Pads → slow color field', style: 'maps.pads' },
    note: { l: 'A note\'s shape (pluck or swell)', style: 'maps.envelopes', det: ['det.note'], miss: 'a note' },
    structure: { l: 'Scene change', style: 'maps.scene' },
    kick: { l: 'Kick', style: 'expr', det: ['det.kick'], hit: true, miss: 'a kick' },
    snare: { l: 'Snare', style: 'expr', det: ['det.snare'], hit: true, miss: 'a snare' },
    hat: { l: 'Hi-hat', style: 'expr', det: ['det.hat'], hit: true },
  };
  const S = { on: false, moments: [], last: null, ratings: [], undo: [], cmp: null, nextCmp: 0, eff: null, effAt: 0, base: null, ctx: null };
  // ---- storage ----
  try { const d = JSON.parse(localStorage.getItem('gf-train') || 'null'); if (d && Array.isArray(d.ratings)) S.ratings = d.ratings; } catch (e) {}
  const save = () => { try { localStorage.setItem('gf-train', JSON.stringify({ v: 1, ratings: S.ratings.slice(-3000) })); } catch (e) {} S.effAt = 0; };

  // ---- the music right now, as six numbers (0..1) ----
  function context() {
    const M = CymMind.S, bpm = typeof CymClock !== 'undefined' && CymClock.C.conf > 0.4 ? CymClock.C.bpm : 120;
    return [M.space, M.delayVotes > 4 ? Math.min(1, M.echoes / 40) : 0, Math.min(1, (M.decay.kick || 0.15) / 0.45), Math.min(1, M.tensionAvg / 0.4), (M.plucks + 1) / (M.plucks + M.swells + 2), Math.min(1, bpm / 180)];
  }
  const CTX_NAMES = ['spacious', 'echoey', 'long-ringing', 'tense', 'plucky', 'fast'], CTX_LOW = ['dry', 'without echoes', 'tight', 'relaxed', 'swelling', 'slow'];
  const kern = (a, b) => { if (!a || !b) return 1; let d = 0; for (let i = 0; i < 6; i++) d += (a[i] - b[i]) ** 2; return Math.exp(-d / (2 * 0.35 * 0.35)); };
  // a setting's value for this music: your slider, pulled toward what lessons in similar music asked for
  function learned(p, base, ctx) {
    let sw = 0, st = 0;
    for (const r of S.ratings) if (r.p === p) { const w = kern(ctx, r.c) * (r.w || 1); sw += w; st += w * r.t; }
    const k = 2, v = (k * base + st) / (k + sw), q = PARAMS[p];
    return Math.max(q.min, Math.min(q.max, v));
  }
  const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
  function baseOf(L, p) { if (p.startsWith('det.')) return DET_DEF[p.slice(4)]; if (p === 'maps.scene') return L.mind.maps.scene ?? 1; return get(L.mind, p); }
  // ---- the settings the engine and visuals use this moment ----
  function effective(L) {
    const now = performance.now();
    if (S.eff && now - S.effAt < 1000 && !S.cmp) return S.eff;
    S.effAt = now; const ctx = S.ctx = context(), maps = { ...L.mind.maps, scene: L.mind.maps.scene ?? 1 }, det = { ...DET_DEF };
    const val = p => { let v = learned(p, baseOf(L, p), ctx); if (S.cmp && S.cmp.p === p && (S.cmp.phase === 'A' || S.cmp.phase === 'B')) v = S.cmp.phase === 'A' ? S.cmp.a : S.cmp.b; return v; };
    for (const p in PARAMS) { const v = val(p); if (p.startsWith('maps.')) maps[p.slice(5)] = v; else if (p.startsWith('det.')) det[p.slice(4)] = v; }
    return S.eff = { maps, det, expr: val('expr'), restraint: val('restraint'), ahead: val('ahead') };
  }

  // ---- moments ----
  function record(kind, note) {
    const K = KINDS[kind]; if (!K) return;
    const now = performance.now(), last = S.moments[S.moments.length - 1];
    if (last && last.kind === kind && now - last.at < 1200) return;   // one moment per burst
    const m = { kind, at: now, note: note || '', vals: {} };
    const ps = [K.style, ...(K.det || [])]; for (const p of ps) m.vals[p] = S.eff ? (p.startsWith('det.') ? S.eff.det[p.slice(4)] : p.startsWith('maps.') ? S.eff.maps[p.slice(5)] : S.eff[p]) : undefined;
    S.moments.push(m); if (S.moments.length > 40) S.moments.shift();
  }
  // the moment a rating is about: the latest notable one in the last 4 s, else the latest hit in the last 2 s
  function current() {
    const now = performance.now();
    for (let i = S.moments.length - 1; i >= 0; i--) { const m = S.moments[i]; if (now - m.at > 4000) break; if (!KINDS[m.kind].hit) return m; }
    const m = S.moments[S.moments.length - 1]; return m && now - m.at < 2000 ? m : null;
  }
  // ---- lessons ----
  const step = p => (PARAMS[p].max - PARAMS[p].min) * 0.2;
  function lesson(p, t, w, why) { const q = PARAMS[p]; return { p, t: Math.max(q.min, Math.min(q.max, t)), c: S.ctx || context(), w: w || 1, at: Date.now(), why }; }
  // how: 'up' | 'strong' (too much) | 'weak' (too little) | 'wrong' (shouldn't have happened)
  function rate(how, m) {
    m = m || current(); if (!m) return null;
    const K = KINDS[m.kind], out = [], v = p => m.vals[p] ?? (PARAMS[p].min + PARAMS[p].max) / 2;
    if (how === 'up') { out.push(lesson(K.style, v(K.style), 1, 'liked ' + m.kind)); for (const p of K.det || []) out.push(lesson(p, v(p), 0.5, 'liked ' + m.kind)); }
    else if (how === 'strong') out.push(lesson(K.style, v(K.style) - step(K.style), 1, m.kind + ' too strong'));
    else if (how === 'weak') out.push(lesson(K.style, v(K.style) + step(K.style), 1, m.kind + ' too weak'));
    else if (how === 'wrong') { if (K.det) for (const p of K.det) out.push(lesson(p, v(p) + step(p) * 0.6, 1, m.kind + ' heard wrongly')); else out.push(lesson(K.style, v(K.style) - step(K.style), 1, m.kind + ' unwanted')); }
    S.ratings.push(...out); S.undo.push(out.length); save(); m.rated = how;
    return { kind: m.kind, how, n: out.length };
  }
  // it missed something you heard: make that easier to hear (in music like this)
  function missed(kind) {
    const K = KINDS[kind]; if (!K || !K.det) return null; const det = S.eff ? S.eff.det : DET_DEF;
    const out = K.det.map(p => lesson(p, det[p.slice(4)] - step(p) * 0.6, 1, 'missed ' + kind));
    S.ratings.push(...out); S.undo.push(out.length); save(); return kind;
  }
  function undo() { const n = S.undo.pop(); if (!n) return false; S.ratings.splice(-n, n); save(); return true; }
  function reset() { S.ratings = []; S.undo = []; save(); }

  // ---- better 1 or 2? Two versions of one style setting, a short stretch each, then you choose ----
  const CMP_SECS = 12;
  function compareTick(L) {
    const now = performance.now(), c = S.cmp;
    if (!S.on) { S.cmp = null; return null; }
    if (!c) {
      if (now < S.nextCmp || !L.mind.on) return null;
      // pick a style setting, favoring the ones with the fewest lessons for music like this
      const ctx = S.ctx || context(), keys = Object.keys(PARAMS).filter(p => PARAMS[p].kind === 'style' && !(p === 'maps.motif'));
      const n = p => S.ratings.reduce((a, r) => a + (r.p === p ? kern(ctx, r.c) : 0), 0);
      keys.sort((a, b) => n(a) - n(b) + (Math.random() - 0.5) * 2); const p = keys[0], q = PARAMS[p];
      const v = learned(p, baseOf(L, p), ctx), d = (q.max - q.min) * 0.3, lo = Math.max(q.min, v - d), hi = Math.min(q.max, v + d), flip = Math.random() < 0.5;
      S.cmp = { p, a: flip ? hi : lo, b: flip ? lo : hi, phase: 'A', t: now }; S.effAt = 0;
      return { say: `Version 1: ${q.l}` };
    }
    if (c.phase === 'A' && now - c.t > CMP_SECS * 1000) { c.phase = 'B'; c.t = now; S.effAt = 0; return { say: `Version 2: ${PARAMS[c.p].l}` }; }
    if (c.phase === 'B' && now - c.t > CMP_SECS * 1000) { c.phase = 'ask'; c.t = now; S.effAt = 0; return { say: 'Which was better: 1 or 2?' }; }
    if (c.phase === 'ask' && now - c.t > 30000) { S.cmp = null; S.nextCmp = now + 30000; }   // no answer: drop it
    return null;
  }
  function answer(which) {   // 1, 2, or 0 (same)
    const c = S.cmp; if (!c) return; S.cmp = null; S.nextCmp = performance.now() + 40000; S.effAt = 0;
    if (which === 1 || which === 2) { const win = which === 1 ? c.a : c.b; S.ratings.push(lesson(c.p, win, 1.5, 'chose version ' + which)); S.undo.push(1); save(); }
  }

  // ---- what it learned, in plain words ----
  function summary(L) {
    const out = [];
    for (const p in PARAMS) {
      const rs = S.ratings.filter(r => r.p === p); if (rs.length < 2) continue;
      const q = PARAMS[p], base = baseOf(L, p), v = learned(p, base, null), rng = q.max - q.min, diff = (v - base) / rng;
      const words = q.kind === 'detect' ? (diff > 0.03 ? 'stricter' : diff < -0.03 ? 'more readily' : 'about as before') : (diff > 0.03 ? 'stronger' : diff < -0.03 ? 'gentler' : 'about as set');
      // the kind of music where it differs most
      let note = '';
      if (rs.length >= 6) { let best = 0, bi = -1;
        for (let i = 0; i < 6; i++) { const hiC = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]; hiC[i] = 0.9; const loC = hiC.slice(); loC[i] = 0.1; const dv = (learned(p, base, hiC) - learned(p, base, loC)) / rng; if (Math.abs(dv) > Math.abs(best)) { best = dv; bi = i; } }
        if (Math.abs(best) > 0.06) note = ` · ${q.kind === 'detect' ? (best > 0 ? 'stricter' : 'more readily') : (best > 0 ? 'stronger' : 'gentler')} in ${CTX_NAMES[bi]} music than in ${CTX_LOW[bi]} music`; }
      out.push(`${q.l}: ${words}${Math.abs(diff) > 0.03 ? ` (${diff > 0 ? '+' : ''}${Math.round(diff * 100)}%)` : ''}${note} — ${rs.length} lesson${rs.length > 1 ? 's' : ''}`);
    }
    return out;
  }
  function exportJSON() { return JSON.stringify({ app: 'flicker-training', v: 1, ratings: S.ratings }); }
  function importJSON(txt) { const d = JSON.parse(txt); if (!d || !Array.isArray(d.ratings)) throw new Error('not a training file'); S.ratings = d.ratings.filter(r => PARAMS[r.p] && isFinite(r.t)); save(); return S.ratings.length; }
  return { S, PARAMS, KINDS, DET_DEF, effective, record, current, rate, missed, undo, reset, compareTick, answer, summary, exportJSON, importJSON, context };
})();
