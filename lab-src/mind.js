// ================= Cymatic Laboratory: Musical Intelligence Engine (CymMind) =================
// Sits between the audio analysis and every visual. It listens to the lookahead stream (CymSync), so it hears a
// little of what is coming, and turns the sound into musical facts instead of raw levels:
//   - harmonic / percussive separation (median filtering of the spectrogram): drums apart from chords and melody
//   - every sound as a voice with its own envelope: the visual of a hit rises and fades exactly as the sound does,
//     and a note's gesture (pluck, strike or swell) comes from how fast it actually rises
//   - echoes: weaker copies of a sound at a repeating delay (the delay time is learned), and the room's reverb tail
//   - melody pitch and contour (rising, falling), chord color, dissonance, build-ups, drops and resolutions
//   - stillness in silence, call and response between a low and a high voice, recurring motifs remembered
//   - an expressiveness gate: only the sounds that stand out from their surroundings get a reaction
// None of it is genre detection: the same visual behaves differently because the music behaves differently.
const CymMind = (() => {
  const N = 2048, HOP = 512, K = 400, RING = 48, SNAP = 512, MT = 9, MF = 9;   // 43 ms window, 10.7 ms hop, bins to ~12 kHz
  const BANDS = [[20, 60], [60, 150], [150, 500], [500, 2000], [2000, 6000], [6000, 9300]];   // sub, bass, low, mid, high, air
  const P = { on: true, expr: 0.7, restraint: 0.5, ahead: 140, maps: {}, det: { echoSim: 0.9, echoDb: 1.5, dropDb: 9, build: 3, motifSim: 0.93, note: 2.2, kick: 1, snare: 1, hat: 1 } };   // det: detection thresholds (training tunes them)
  const S = { rate: 48000, ready: false, delayMs: 0, delayVotes: 0, space: 0, decay: { kick: 0, snare: 0, hat: 0, note: 0 }, motifs: 0, motifId: -1, notes: 0, echoes: 0, drops: 0, tensionAvg: 0, density: 0, plucks: 0, swells: 0 };
  // ---------- FFT (radix 2) ----------
  const hann = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const rev = new Uint32Array(N); { const b = Math.log2(N); for (let i = 0; i < N; i++) { let r = 0; for (let k = 0; k < b; k++) r |= ((i >> k) & 1) << (b - 1 - k); rev[i] = r; } }
  const cosT = new Float32Array(N / 2).map((_, i) => Math.cos(2 * Math.PI * i / N)), sinT = new Float32Array(N / 2).map((_, i) => -Math.sin(2 * Math.PI * i / N));
  const re = new Float32Array(N), im = new Float32Array(N);
  function fft(sample, c) {
    const s0 = c - N / 2;
    for (let i = 0; i < N; i++) { const j = s0 + i; re[rev[i]] = (j >= 0 ? sample(j) : 0) * hann[i]; im[rev[i]] = 0; }
    for (let size = 2; size <= N; size <<= 1) { const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) for (let j = 0; j < half; j++) { const k = j * step, wr = cosT[k], wi = sinT[k], a = i + j, b = a + half, tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
  }
  // ---------- state ----------
  let mags = [], nextJ = 0, nextP = 0, snaps = [], prevH = new Float32Array(K), med = new Float32Array(Math.max(MT, MF)), bandIdx = [];
  let pending = [], events = [], voices = {}, hist = [], lag = new Float32Array(160), pk = new Float32Array(6).fill(-60), lvlRef = -30;
  let chroma = new Float32Array(12), chromaS = new Float32Array(12), mel = { midi: 0, conf: 0, slope: 0, prev: 0, act: 0 }, diss = { raw: 0, pk: 1e-6, v: 0, prev: 0 };
  let flux = { h: [], prev: 0 }, eHist = [], swell = { t: 0, e0: 0, on: false }, roles = { c: [55, 75], act: [0, 0], last: -1, lastT: -1e9, turn: 0 };
  let motif = { acc: new Float32Array(18), n: 0, t0: 0, list: [], recent: [] }, build = { v: 0, armed: 0 }, sal = {}, rt = { v: 0 }, frameT = 0;
  const live = { kickSpring: 0, kickV: 0, sub: 0, pad: 0, melPh: 0, hue: 0, hx: 1, hy: 0, echo: 0, still: 0, motion: 1, prevH: null };
  function reset(rate) {
    S.rate = rate || S.rate; mags = Array.from({ length: RING }, () => new Float32Array(K)); snaps = new Array(SNAP); nextJ = 0; nextP = 0; prevH.fill(0);
    pending = []; events = []; voices = {}; hist = []; lag.fill(0); pk.fill(-60); lvlRef = -30; chroma.fill(0); chromaS.fill(0); mel = { midi: 0, conf: 0, slope: 0, prev: 0, act: 0 };
    diss = { raw: 0, pk: 1e-6, v: 0, prev: 0 }; flux = { h: [], prev: 0 }; eHist = []; swell = { t: 0, e0: 0, on: false }; roles = { c: [55, 75], act: [0, 0], last: -1, lastT: -1e9, turn: 0 };
    motif = { acc: new Float32Array(18), n: 0, t0: 0, list: [], recent: [] }; build = { v: 0, armed: 0 }; sal = {}; rt = { v: 0 };
    Object.assign(S, { delayMs: 0, delayVotes: 0, space: 0, motifs: 0, motifId: -1, notes: 0, echoes: 0, drops: 0, tensionAvg: 0, density: 0, plucks: 0, swells: 0 }); S.decay = { kick: 0, snare: 0, hat: 0, note: 0 };
    const hz = S.rate / N; bandIdx = BANDS.map(([a, b]) => [Math.max(1, Math.round(a / hz)), Math.min(K - 1, Math.round(b / hz))]);
    S.ready = true;
  }
  const dB = e => 10 * Math.log10(e + 1e-14), amp = d => Math.pow(10, d / 20);
  function median(arr, n) { for (let i = 1; i < n; i++) { const v = arr[i]; let j = i - 1; while (j >= 0 && arr[j] > v) { arr[j + 1] = arr[j]; j--; } arr[j + 1] = v; } return arr[n >> 1]; }
  // a percussive hit found by the lookahead (exact sample): it becomes a voice when its frame is processed
  function hit(ev) { if (S.ready) pending.push(ev); }

  // ---------- one analysis frame (10.7 ms), processed a few frames behind the newest audio ----------
  function process(sample, avail) {
    if (!S.ready) return;
    while ((nextJ * HOP) + N / 2 <= avail) {   // spectra as soon as the samples are there
      fft(sample, nextJ * HOP); const m = mags[nextJ % RING];
      for (let k = 0; k < K; k++) m[k] = Math.hypot(re[k], im[k]) / N;
      nextJ++;
    }
    while (nextP + (MT >> 1) < nextJ) { frame(nextP); nextP++; }   // separation needs a few frames on either side
  }
  function frame(j) {
    const m = mags[j % RING], t = j * HOP, ts = t / S.rate, hz = S.rate / N; frameT = ts;
    // --- harmonic / percussive split: harmonic = steady in time, percussive = broad in frequency ---
    const H = new Float32Array(K), Pc = new Float32Array(K);
    for (let k = 0; k < K; k++) {
      for (let q = 0; q < MT; q++) { const jj = j - (MT >> 1) + q; med[q] = jj >= 0 ? mags[jj % RING][k] : 0; }
      const h = median(med, MT);
      const mf = k > 85 ? 5 : MF; for (let q = 0; q < mf; q++) { const kk = Math.min(K - 1, Math.max(0, k - (mf >> 1) + q)); med[q] = m[kk]; }
      const p = median(med, mf), w = h * h + p * p + 1e-20;
      H[k] = m[k] * h * h / w; Pc[k] = m[k] * p * p / w;
    }
    const band = (X, b) => { const [a, z] = bandIdx[b]; let e = 0; for (let k = a; k <= z; k++) e += X[k] * X[k]; return e; };
    const pE = BANDS.map((_, b) => band(Pc, b)), hE = BANDS.map((_, b) => band(H, b)), all = pE.map((v, b) => v + hE[b]);
    const level = dB(all.reduce((a, b) => a + b, 0));
    for (let b = 0; b < 6; b++) pk[b] = Math.max(dB(all[b]), pk[b] - 3 * HOP / S.rate);
    lvlRef = Math.max(level, lvlRef - 1.5 * HOP / S.rate);   // the music's loud reference falls slowly
    // --- voices: percussive hits, each following its own sound's envelope ---
    const kindE = { kick: pE[0] + pE[1], snare: pE[3] + pE[4], hat: pE[5] + pE[4] * 0.3, onset: pE.reduce((a, b) => a + b, 0) };
    while (pending.length && pending[0].idx <= t + HOP / 2) {
      const ev = pending.shift(); if (ev.k === 'onset') { onEvent({ idx: ev.idx, kind: 'onset', s: ev.s, sig: sigOf(pE, hE), lvl: lvlOf(pE, hE) }); continue; }
      const v = { kind: ev.k, idx: ev.idx, t0: ev.idx / S.rate, peak: kindE[ev.k] + 1e-14, peakT: ts, env: 1, done: false, s: ev.s };
      const old = voices[ev.k]; if (old && !old.done) endVoice(old, ts);
      voices[ev.k] = v; onEvent({ idx: ev.idx, kind: ev.k, s: ev.s, sig: sigOf(pE, hE), lvl: lvlOf(pE, hE) });
    }
    for (const k of ['kick', 'snare', 'hat']) { const v = voices[k]; if (!v || v.done) continue;
      const e = kindE[k]; if (e > v.peak && ts - v.t0 < 0.06) { v.peak = e; v.peakT = ts; }
      v.env = Math.min(1, Math.sqrt(e / v.peak)); if (v.env < 0.1 && !v.d20) v.d20 = ts - v.peakT;
      if (v.env < 0.03 || ts - v.t0 > 3) endVoice(v, ts); }
    // reverb: how long the whole sound keeps ringing after hits (beyond the hit's own band)
    // (only hits that are mostly drum and whose own band dies quickly: what rings on after them is the room)
    for (const k of ['snare', 'kick']) { const v = voices[k]; if (!v) continue; const e = all.reduce((a, b) => a + b, 0);
      if (v.allPk === undefined) { v.allPk = e; v.dry = pE.reduce((a, b) => a + b, 0) > hE.reduce((a, b) => a + b, 0); }
      else if (e > v.allPk && ts - v.t0 < 0.05) v.allPk = e;
      else if (v.dry && !v.rt && v.d20 !== undefined && v.d20 < 0.12 && e < v.allPk * 0.01) { v.rt = ts - v.t0; rt.v += (Math.min(2, v.rt) - rt.v) * 0.15; S.space = Math.max(0, Math.min(1, (rt.v - 0.1) / 0.8)); } }
    // --- harmonic notes: onsets in the harmonic part, with their gesture from how fast they rise ---
    let fl = 0; const lo = Math.round(100 / hz), hi = Math.round(4000 / hz);
    for (let k = lo; k < hi; k++) { const d = Math.log(H[k] + 1e-7) - Math.log(prevH[k] + 1e-7); if (d > 0) fl += d * Math.min(1, H[k] * 2e3); prevH[k] = H[k]; }
    flux.h.push(fl); if (flux.h.length > 48) flux.h.shift();
    const mu = flux.h.reduce((a, b) => a + b, 0) / flux.h.length, sd = Math.sqrt(flux.h.reduce((a, b) => a + (b - mu) * (b - mu), 0) / flux.h.length);
    const hTot = hE[2] + hE[3] + hE[4], hDb = dB(hTot); let nTot = 0; for (let k = bandIdx[2][0]; k <= bandIdx[4][1]; k++) nTot += m[k] * m[k];   // the whole sound, unseparated, for its true attack
    const nv = voices.note;
    if (fl > mu + P.det.note * sd + 0.5 && fl > flux.prev && hDb > lvlRef - 35 && (!nv || ts - nv.t0 > 0.07)) {
      if (nv && !nv.done) endVoice(nv, ts);
      voices.note = { kind: 'note', idx: t, t0: ts, peak: nTot + 1e-14, peakT: ts, env: 1, done: false, s: Math.min(1, (fl - mu) / (4 * sd + 1e-6)), rising: true };
      S.notes++; onEvent({ idx: t, kind: 'note', s: voices.note.s, sig: sigOf(pE, hE), lvl: lvlOf(pE, hE), pitch: mel.midi });
    }
    flux.prev = fl;
    // a swell: harmonic energy climbing steadily for a while with no onset
    eHist.push(hDb); if (eHist.length > 60) eHist.shift();
    if (eHist.length > 30 && hDb - eHist[eHist.length - 28] > 7 && eHist.slice(-28).every((x, i, a) => i === 0 || x > a[i - 1] - 0.6) && (!voices.note || ts - voices.note.t0 > 0.3)) {
      if (voices.note && !voices.note.done) endVoice(voices.note, ts);
      voices.note = { kind: 'note', idx: t, t0: ts - 0.3, peak: nTot + 1e-14, peakT: ts, env: 1, done: false, s: 0.6, rising: true, swell: true };
      onEvent({ idx: t, kind: 'note', s: 0.6, sig: sigOf(pE, hE), lvl: lvlOf(pE, hE), pitch: mel.midi, swell: true });
    }
    { const v = voices.note; if (v && !v.done) {
      if (v.rising) { if (nTot >= v.peak) { v.peak = nTot; v.peakT = ts; } else if (ts - v.peakT > 0.03) { v.rising = false; v.attack = v.peakT - v.t0; v.gesture = v.swell ? 0 : v.attack < 0.025 ? 1 : v.attack < 0.1 ? 0.55 : 0.15; if (v.gesture >= 1) S.plucks++; else if (v.gesture < 0.3) S.swells++; } }
      v.env = Math.min(1, Math.sqrt(nTot / v.peak)); if (!v.rising && v.env < 0.1 && !v.d20) v.d20 = ts - v.peakT;
      if (v.env < 0.04 || ts - v.t0 > 8) endVoice(v, ts); } }
    // --- chroma (chord color), melody, dissonance ---
    chroma.fill(0);
    for (let k = Math.round(80 / hz); k < Math.round(4000 / hz); k++) { const f = k * hz, x = 12 * Math.log2(f / 440) + 69, pc = ((x % 12) + 12) % 12, i0 = Math.floor(pc), fr = pc - i0, w = H[k] * H[k]; chroma[i0 % 12] += w * (1 - fr); chroma[(i0 + 1) % 12] += w * fr; }
    { let s = 0; for (let i = 0; i < 12; i++) s += chroma[i]; if (s > 0) for (let i = 0; i < 12; i++) { chroma[i] /= s; chromaS[i] += (chroma[i] - chromaS[i]) * 0.05; } }
    melody(H, hz, ts, hDb);
    if (j % 2 === 0) dissonance(H, hz, j);   // every other frame is plenty for something that moves this slowly
    // --- build-ups, drops, resolutions, stillness ---
    tension(level, ts, pE[0] + pE[1] + hE[0] + hE[1]);
    // --- motifs: one fingerprint per bar (chord color and the band profile), compared with the ones heard before ---
    motifStep(ts, pE, hE);
    // --- the frame as it will be shown ---
    const sn = snaps[j % SNAP] || (snaps[j % SNAP] = {});
    sn.j = j; sn.kick = voices.kick && !voices.kick.done ? voices.kick.env : 0; sn.snare = voices.snare && !voices.snare.done ? voices.snare.env : 0; sn.hat = voices.hat && !voices.hat.done ? voices.hat.env : 0;
    sn.note = voices.note && !voices.note.done ? voices.note.env : 0; sn.gesture = voices.note?.gesture ?? 0.55;
    sn.sub = norm(all[0], 0); sn.pad = norm(hE[2] + hE[3], 2) * (voices.note?.gesture === 1 ? 0.6 : 1); sn.level = level - lvlRef;
    sn.melody = mel.conf > 1 ? Math.max(0, Math.min(1, (mel.midi - 48) / 36)) : -1; sn.contour = Math.max(-1, Math.min(1, mel.slope / 14)); sn.melAct = mel.act;
    sn.diss = diss.v; sn.build = build.v; sn.chroma = sn.chroma || new Float32Array(12); sn.chroma.set(chromaS);
    sn.roleA = roles.act[0]; sn.roleB = roles.act[1]; sn.turn = roles.turn; sn.motif = S.motifId; sn.space = S.space;
    decayRoles(HOP / S.rate);
  }
  const norm = (e, b) => Math.max(0, Math.min(1, (dB(e) - (pk[b] - 36)) / 36));
  // a sound's character: the shape of its spectrum across the six bands (levels relative to their mean), unit length
  function sigOf(pE, hE) { const v = pE.map((x, i) => 10 * Math.log10(x + hE[i] + 1e-14)), mu = v.reduce((a, b) => a + b, 0) / 6, c = v.map(x => x - mu), l = Math.hypot(...c) || 1; return c.map(x => x / l); }
  const lvlOf = (pE, hE) => dB(pE.reduce((a, b) => a + b, 0) + hE.reduce((a, b) => a + b, 0));
  function endVoice(v, ts) {
    v.done = true; const d = v.d20 ?? (ts - v.peakT);
    if (d > 0.005) S.decay[v.kind] = S.decay[v.kind] ? S.decay[v.kind] * 0.85 + d * 0.15 : d;   // how long each kind of sound rings, on average
  }
  // --- events: echoes, salience, roles ---
  function onEvent(e) {
    const ts = e.idx / S.rate; e.t = ts; e.gen = 0;
    // echo: a weaker copy of a recent sound with the same character, at the delay this song keeps using
    for (let i = hist.length - 1; i >= 0; i--) {
      const p = hist[i], d = ts - p.t; if (d > 1.6) break; if (d < 0.08) continue;
      const sim = p.sig.reduce((a, x, q) => a + x * e.sig[q], 0); if (sim < P.det.echoSim || !(p.lvl > e.lvl + P.det.echoDb) || p.lvl - e.lvl > 24) continue;
      const bin = Math.round(d * 100); if (bin < 160) { lag[bin] += 1; if (bin > 0) lag[bin - 1] += 0.4; if (bin < 159) lag[bin + 1] += 0.4; }
      const near = S.delayMs && Math.abs(d * 1000 - S.delayMs) < 18, chain = p.gen > 0 && p.lag && Math.abs(d - p.lag) < 0.018;
      if (near || chain) { e.gen = p.gen + 1; e.lag = d; e.parent = p.kind; S.echoes++; break; }
    }
    for (let i = 0; i < 160; i++) lag[i] *= 0.995;
    let best = 0, bi = 0; for (let i = 8; i < 160; i++) if (lag[i] > best) { best = lag[i]; bi = i; }
    if (best > 4) { S.delayMs = bi * 10; S.delayVotes = best; }
    hist.push(e); if (hist.length > 60) hist.shift();
    // salience: how much this sound stands out from the recent ones of its kind (for the expressiveness gate)
    const h = sal[e.kind] || (sal[e.kind] = []); h.push(e.s); if (h.length > 40) h.shift();
    e.rank = h.length < 5 ? 1 : h.filter(x => x < e.s).length / (h.length - 1);   // until there's a history, everything counts
    if (e.gen > 0) e.rank = 1;   // an echo is quieter by nature: it still shows, as an echo (fainter)
    // call and response: melodic events split into a low and a high voice (two running register centers)
    if (e.kind === 'note' && mel.conf > 1) {
      const p = mel.midi, r = Math.abs(p - roles.c[0]) < Math.abs(p - roles.c[1]) ? 0 : 1; roles.c[r] += (p - roles.c[r]) * 0.1;
      if (roles.c[0] > roles.c[1]) roles.c.reverse();
      if (r !== roles.last && ts - roles.lastT < 4) { e.turn = r; roles.turn = r; } roles.last = r; roles.lastT = ts; roles.act[r] = 1;
    }
    events.push(e); if (events.length > 400) events = events.slice(-200);
    S.density = S.density * 0.97 + 0.03;   // rough onsets-per-event density (decays in tension())
  }
  function decayRoles(dt) { for (let r = 0; r < 2; r++) roles.act[r] *= Math.exp(-dt / 0.9); }
  // --- melody: the strongest harmonic series in the harmonic part ---
  function melody(H, hz, ts, hDb) {
    let best = 0, bf = 0, sum = 0, n = 0;
    const at = f => { const x = f / hz, k = Math.floor(x), fr = x - k; return k + 1 < K ? H[k] * (1 - fr) + H[k + 1] * fr : 0; };
    for (let c = 120; c < 1200; c *= 1.0194) { let s = 0; for (let h = 1; h <= 6; h++) s += at(c * h) * Math.pow(0.8, h - 1); sum += s; n++; if (s > best) { best = s; bf = c; } }
    const conf = n ? best / (sum / n + 1e-12) : 0;
    if (conf > 2.2 && hDb > lvlRef - 30) { const midi = 69 + 12 * Math.log2(bf / 440); const d = mel.conf > 1 ? midi - mel.midi : 0;
      mel.avg = mel.avg === undefined ? midi : mel.avg + (midi - mel.avg) * (HOP / S.rate / 1.2); mel.slope += ((midi - mel.avg) * 2.5 - mel.slope) * 0.15;
      if (Math.abs(d) > 0.6) mel.act = Math.min(1, mel.act + 0.25);
      mel.midi = mel.conf > 1 ? mel.midi + d * 0.5 : midi; mel.conf = Math.min(3, conf - 1); }
    else { mel.conf = Math.max(0, mel.conf - 0.05); mel.slope *= 0.95; }
    mel.act *= 0.985;
  }
  // --- dissonance: roughness is the fast beating of partials too close together (Plomp-Levelt). With notes a
  // semitone apart the partials can't be told apart in the spectrum, but their beating can: each frequency's level
  // flutters at the difference frequency. So: how much the steady (harmonic) part flutters over the last 140 ms.
  function dissonance(H, hz, j) {
    const lo = Math.round(150 / hz), hi = Math.round(4000 / hz), n = 13; if (j < n) return;
    let R = 0, W = 1e-20;
    for (let k = lo; k < hi; k++) { const w = H[k] * H[k]; if (w < 1e-12) continue;
      let s = 0, s2 = 0; for (let q = 0; q < n; q++) { const v = mags[(j - q) % RING][k]; s += v; s2 += v * v; }
      const mu = s / n, sd = Math.sqrt(Math.max(0, s2 / n - mu * mu)); R += w * sd / (mu + 1e-12); W += w; }
    const am = R / W; diss.raw = am;
    diss.prev = diss.v; diss.v += (Math.max(0, Math.min(1, (am - 0.03) / 0.2)) - diss.v) * 0.05;
  }
  // --- tension: dissonance plus a build-up (energy and brightness climbing over seconds); drops and resolutions ---
  let tl = { e: [], last: 0, rel: [] };
  function tension(level, ts, lowE) {
    if (ts - tl.last >= 0.25) { tl.last = ts; tl.e.push(level); if (tl.e.length > 32) tl.e.shift();
      const n = tl.e.length; if (n > 8) { let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sx += i; sy += tl.e[i]; sxy += i * tl.e[i]; sxx += i * i; } const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);   // dB per quarter second
        build.v += (Math.max(0, Math.min(1, slope / 0.35)) - build.v) * 0.25; }
      S.density *= 0.9; }
    // a drop: a jump in level right after a build-up
    if (build.v > 0.5) { build.held = (build.held || 0) + HOP / S.rate; if (build.held > P.det.build) build.armed = ts; } else build.held = 0;
    tl.low = tl.low || []; const low = dB(lowE); tl.low.push(low); if (tl.low.length > 190) tl.low.shift(); const recent = tl.low.length > 20 ? tl.low.slice(0, -10).reduce((a, b) => a + b, 0) / (tl.low.length - 10) : low;
    if (ts - build.armed < 2 && low - recent > P.det.dropDb && level > lvlRef - 8 && ts - (build.dropT || 0) > 4) { build.dropT = ts; S.drops++; events.push({ idx: ts * S.rate, t: ts, kind: 'drop', s: 1, rank: 1 }); build.v = 0; }
    // a resolution: the roughness falls away quickly
    tl.rel.push(diss.v); if (tl.rel.length > 40) tl.rel.shift();
    if (tl.rel.length > 30 && Math.max(...tl.rel.slice(0, 15)) - diss.v > 0.3 && ts - (build.resT || 0) > 2) { build.resT = ts; events.push({ idx: ts * S.rate, t: ts, kind: 'resolve', s: 1, rank: 1 }); }
    S.tensionAvg = S.tensionAvg * 0.999 + (0.5 * diss.v + 0.5 * build.v) * 0.001;
  }
  function motifStep(ts, pE, hE) {
    const bpm = (typeof CymClock !== 'undefined' && CymClock.C.conf > 0.4 && CymClock.C.bpm) || 0, bar = bpm ? 4 * 60 / bpm : 2;
    const w = hE[2] + hE[3] + hE[4]; for (let i = 0; i < 12; i++) motif.acc[i] += chroma[i] * Math.sqrt(w); const sg = sigOf(pE, hE); for (let i = 0; i < 6; i++) motif.acc[12 + i] += sg[i] * 0.5; motif.n++;
    if (ts - motif.t0 < bar) return;
    motif.t0 = ts; const v = Array.from(motif.acc), l = Math.hypot(...v); motif.acc.fill(0); motif.n = 0; if (l < 1e-6) return;
    const u = v.map(x => x / l); let best = -1, bi = -1;
    motif.list.forEach((mm, i) => { const s = mm.v.reduce((a, x, q) => a + x * u[q], 0); if (s > best) { best = s; bi = i; } });
    if (best > P.det.motifSim) { const mm = motif.list[bi]; mm.v = mm.v.map((x, q) => x * 0.9 + u[q] * 0.1); const n2 = Math.hypot(...mm.v); mm.v = mm.v.map(x => x / n2); mm.seen++;
      if (bi !== S.motifId && !motif.recent.includes(bi) && mm.seen > 1) events.push({ idx: ts * S.rate, t: ts, kind: 'motif', id: bi, s: 1, rank: 1 });   // a motif returns
      S.motifId = bi; }
    else if (motif.list.length < 16) { motif.list.push({ v: u, seen: 1 }); S.motifId = motif.list.length - 1; S.motifs = motif.list.length; }
    motif.recent.push(S.motifId); if (motif.recent.length > 8) motif.recent.shift();
  }

  // ---------- each displayed frame: the music at the moment heard ----------
  // h: the sample heard as the frame is seen; got: exact percussive hits this frame (from CymSync); upcoming: events ahead
  function frameAt(h, got, upcoming, dt) {
    if (!S.ready || !nextP) return null;
    const j = Math.max(0, Math.min(nextP - 1, Math.floor(h / HOP))), a = snaps[j % SNAP], b = snaps[Math.min(nextP - 1, j + 1) % SNAP] || a;
    if (!a || a.j !== j) return null;
    const lag = (nextP - 1 - j) * HOP / S.rate;   // how far the separation runs ahead of what you hear
    const M = { on: true, lead: lag * 1000, caught: (nextP - 1) * HOP >= h - HOP };
    M.kickEnv = Math.max(a.kick, b.kick, got.kick || 0); M.snareEnv = Math.max(a.snare, b.snare, got.snare || 0); M.hatEnv = Math.max(a.hat, b.hat, got.hat || 0);
    M.noteEnv = Math.max(a.note, b.note); M.gesture = b.gesture;
    // what reached your ears since the last frame, gated by expressiveness
    const from = live.prevH == null || h < live.prevH || h - live.prevH > S.rate * 0.3 ? h - 1 : live.prevH; live.prevH = h;
    const thr = 1 - P.expr, rest = P.restraint * a.build;   // restraint: during a build only the strongest sounds speak
    M.ev = { note: null, echo: null, drop: false, resolve: false, turn: -1, motif: -1, kick: 0, snare: 0, hat: 0, onset: 0 };
    for (const e of events) if (e.idx > from && e.idx <= h) {
      const pass = e.rank >= Math.min(0.97, thr + rest * 0.5) || e.kind === 'drop' || e.kind === 'resolve' || e.kind === 'motif';
      if (e.kind === 'drop') M.ev.drop = true; else if (e.kind === 'resolve') M.ev.resolve = true; else if (e.kind === 'motif') M.ev.motif = e.id;
      else if (pass) { if (e.gen > 0) M.ev.echo = { gen: e.gen, s: e.s, kind: e.parent || e.kind }; if (e.kind === 'note') M.ev.note = { s: e.s, swell: !!e.swell }; else if (M.ev[e.kind] !== undefined) M.ev[e.kind] = Math.max(M.ev[e.kind], e.s); if (e.turn !== undefined) M.ev.turn = e.turn; }
    }
    events = events.filter(e => e.idx > h - S.rate * 2);
    // anticipation: a ramp into the next known hit, so a gesture can wind up and peak on it
    let ah = 0; for (const e of upcoming) { const d = (e.idx - h) / S.rate * 1000; if (d > 0 && d < P.ahead && (e.k === 'kick' || e.k === 'snare')) ah = Math.max(ah, Math.pow(1 - d / P.ahead, 2) * e.s); }
    M.ahead = ah;
    // each element on its own timescale
    const k = (tau) => 1 - Math.exp(-dt / tau);
    live.sub += (a.sub - live.sub) * k(a.sub > live.sub ? 0.35 : 1.4); M.subSwell = live.sub;                      // sub-bass: slow, massive
    if (M.ev.kick) live.kickV += M.ev.kick * 9 * (0.5 + 0.5 * (S.decay.kick ? Math.min(1, S.decay.kick / 0.25) : 1));
    const kk = 160; live.kickV += (-kk * live.kickSpring - 2 * 0.3 * Math.sqrt(kk) * live.kickV) * dt; live.kickSpring += live.kickV * dt;   // kick: short and elastic
    M.kickSpring = Math.max(-1, Math.min(1, live.kickSpring));
    M.hatSpark = M.hatEnv;                                                                                           // hi-hats: fleeting
    M.melody = a.melody < 0 ? (live.melLast ?? 0.5) : (live.melLast = a.melody); M.contour = a.contour;            // melody: flowing
    live.melPh += dt * (0.05 + a.melAct * 0.6); M.melodyPhase = live.melPh % 1;
    live.pad += (a.pad - live.pad) * k(2.5); M.pad = live.pad;                                                        // pads: gradual
    let x = 0, y = 0; for (let i = 0; i < 12; i++) { const ang = ((i * 7) % 12) / 12 * 2 * Math.PI; x += Math.cos(ang) * a.chroma[i]; y += Math.sin(ang) * a.chroma[i]; }   // circle of fifths: related chords sit near each other
    if (x * x + y * y > 1e-6) { live.hx += (x - live.hx) * k(1.5); live.hy += (y - live.hy) * k(1.5); }
    M.chord = ((Math.atan2(live.hy, live.hx) / (2 * Math.PI)) + 1) % 1; M.chroma = a.chroma;
    if (M.ev.echo) live.echo = Math.max(live.echo, M.ev.echo.s * Math.pow(0.7, M.ev.echo.gen - 1)); live.echo *= Math.exp(-dt / Math.max(0.15, (S.delayMs || 300) / 1000)); M.echo = live.echo;
    M.space = a.space; M.diss = a.diss; M.build = a.build; M.tension = Math.min(1, 0.55 * a.diss + 0.6 * a.build);
    const st = Math.max(0, Math.min(1, (-a.level - 18) / 20)); live.still += (st - live.still) * k(st > live.still ? 0.4 : 0.15); M.still = live.still;   // silence: stillness
    M.motion = Math.max(0.05, (1 - 0.9 * live.still) * (1 - 0.7 * rest));
    M.roleA = a.roleA; M.roleB = a.roleB; M.turn = a.turn; M.motifId = a.motif; M.motif = a.motif < 0 ? 0 : (a.motif * 0.618034) % 1;
    const C = typeof CymClock !== 'undefined' ? CymClock.C : null; M.phrase = C && C.conf > 0.4 ? (C.ph % 32) / 32 : 0;
    return M;
  }
  // modulation sources (0..1) for the artwork and color matrices
  const SOURCES = [['m_kick', 'Kick, its real envelope'], ['m_kickSpring', 'Kick, elastic'], ['m_snare', 'Snare, its real envelope'], ['m_hat', 'Hi-hats, fleeting'], ['m_note', 'Notes, as they were played'],
    ['m_sub', 'Sub-bass, slow swell'], ['m_melody', 'Melody pitch'], ['m_contour', 'Melody rising or falling'], ['m_pad', 'Pads and chords, slow'], ['m_chord', 'Chord color'],
    ['m_tension', 'Tension'], ['m_diss', 'Dissonance'], ['m_build', 'Build-up'], ['m_echo', 'Echoes'], ['m_space', 'Reverb space'], ['m_still', 'Silence, stillness'],
    ['m_call', 'Call (the low voice)'], ['m_resp', 'Response (the high voice)'], ['m_motif', 'Recurring motif'], ['m_phrase', 'Place in the phrase'], ['m_ahead', 'Anticipation of the next hit']];
  function sources(M) {
    if (!M) return {};
    return { m_kick: M.kickEnv, m_kickSpring: 0.5 + 0.5 * M.kickSpring, m_snare: M.snareEnv, m_hat: M.hatSpark, m_note: M.noteEnv, m_sub: M.subSwell, m_melody: M.melody, m_contour: 0.5 + 0.5 * M.contour,
      m_pad: M.pad, m_chord: M.chord, m_tension: M.tension, m_diss: M.diss, m_build: M.build, m_echo: M.echo, m_space: M.space, m_still: M.still, m_call: M.roleA, m_resp: M.roleB, m_motif: M.motif, m_phrase: M.phrase, m_ahead: M.ahead };
  }
  // a few words on how this track behaves (shown in the settings)
  function character() {
    const d = S.decay, ms = v => v ? Math.round(v * 1000) + ' ms' : '–', bpm = typeof CymClock !== 'undefined' && CymClock.C.conf > 0.4 ? CymClock.C.bpm : 0;
    const beats = S.delayMs && bpm ? S.delayMs / (60000 / bpm) : 0, frac = beats ? [[0.25, '1/16'], [0.5, '1/8'], [0.75, 'dotted 1/8'], [1, '1/4'], [1.5, 'dotted 1/4'], [2, '1/2'], [1 / 3, '1/8 triplet'], [2 / 3, '1/4 triplet']].find(([v]) => Math.abs(beats - v) < 0.06) : null;
    return { kickDecay: ms(d.kick), snareDecay: ms(d.snare), noteDecay: ms(d.note), delay: S.delayMs ? S.delayMs + ' ms' + (frac ? ' (' + frac[1] + ' note)' : '') : 'none heard', echoes: S.echoes,
      space: S.space < 0.15 ? 'dry' : S.space < 0.45 ? 'some room' : S.space < 0.75 ? 'spacious' : 'cavernous', tension: S.tensionAvg < 0.12 ? 'relaxed' : S.tensionAvg < 0.25 ? 'moderate' : 'tense',
      plucks: S.plucks, swells: S.swells, motifs: S.motifs, drops: S.drops };
  }
  return { P, S, reset, hit, process, frameAt, sources, SOURCES, character };
})();
