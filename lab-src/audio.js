// ================= Cymatic Laboratory: audio input and analysis =================
// Three interchangeable sources feed one analysis chain:
//   microphone (never monitored, never recorded or sent anywhere), a local audio file, and the app's own tone
//   generator (carrier pitch, volume and binaural/monaural/isochronic beats from the Sound settings).
// The chain: source -> high-pass (lo) -> low-pass (hi) -> sensitivity gain -> analyser. Only the file and the
// generator are heard; the microphone goes to the analyser alone, so it can't feed back.
const CymAudio = (() => {
  const FFT = 8192, BANDS = [[30, 140], [140, 450], [450, 1500], [1500, 6000]];
  let ctx = null, inBus = null, hp = null, lp = null, sens = null, an = null, out = null, anL = null, anR = null;
  let td = null, mag = null, prevMag = null;
  let micStream = null, micNode = null, fileEl = null, fileNode = null, gen = null;
  let source = 'gen';
  const P = { sens: 1, gateDb: -72, lo: 40, hi: 5000, smooth: 0.6, genWave: 'sine', pitch: 200, beat: 0, gmode: 'single', vol: 35, isoHz: 10 };
  // Smoothed analysis results, read by the coupling stage every frame.
  const A = { rms: 0, db: -120, peaks: [], dom: 0, domAmp: 0, f0: 0, harmonics: [], flux: 0, transient: false,
    transientAt: -1e9, centroid: 500, punch: 0, active: false, rate: 48000, td: null };
  let fluxAvg = 0, lastT = 0, floorSec = -1, floorAcc = 0, floorN = 0; const floorMins = [];

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); A.rate = ctx.sampleRate;
    inBus = ctx.createGain();
    hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.Q.value = 0.7;
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
    sens = ctx.createGain();
    an = ctx.createAnalyser(); an.fftSize = FFT; an.smoothingTimeConstant = 0; an.minDecibels = -130; an.maxDecibels = 0;
    inBus.connect(hp); hp.connect(lp); lp.connect(sens); sens.connect(an);
    // left and right waveforms for the oscilloscope (a mono source leaves the right one silent)
    const split = ctx.createChannelSplitter(2); sens.connect(split);
    anL = ctx.createAnalyser(); anR = ctx.createAnalyser(); anL.fftSize = anR.fftSize = 2048;
    split.connect(anL, 0); split.connect(anR, 1);
    A.tdL = new Float32Array(2048); A.tdR = new Float32Array(2048);
    out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);   // what you hear (file, generator)
    td = new Float32Array(FFT); mag = new Float32Array(FFT / 2); prevMag = new Float32Array(FFT / 2); A.td = td;
    applyFilters();
    return ctx;
  }
  function applyFilters() {
    if (!ctx) return;
    const t = ctx.currentTime;
    hp.frequency.setTargetAtTime(Math.max(10, P.lo), t, 0.05);
    lp.frequency.setTargetAtTime(Math.min(ctx.sampleRate / 2 - 100, P.hi), t, 0.05);
    sens.gain.setTargetAtTime(P.sens, t, 0.05);
  }

  // ---- generator: the app's tone modes (single, both-ears / monaural, binaural, isochronic) ----
  // The lab starts from your Sound settings (pitch, volume, beat type) and then keeps its own copy, so changing a
  // lab tone never changes your flicker sessions.
  function genFreqs() {
    const c = P.pitch, b = P.beat;
    return (P.gmode === 'mono' || P.gmode === 'bin') && b > 0 ? [c, c + b] : [c];
  }
  function startGen() {
    stopGen(); if (!ensure()) return;
    const t = ctx.currentTime, vol = P.vol / 100 * 0.25;
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(vol, t, 0.1);
    const fs = genFreqs(), oscs = fs.map(f => { const o = ctx.createOscillator(); o.type = P.genWave; o.frequency.value = f; return o; });
    let iso = null;
    if (P.gmode === 'bin' && oscs.length === 2) {   // left ear: tone; right ear: tone + offset
      const merger = ctx.createChannelMerger(2), gl = ctx.createGain(), gr = ctx.createGain(); oscs[0].connect(gl); oscs[1].connect(gr);
      gl.connect(merger, 0, 0); gr.connect(merger, 0, 1); merger.connect(g);
    } else {
      const sum = ctx.createGain(); sum.gain.value = 1 / oscs.length; oscs.forEach(o => o.connect(sum));
      if (P.gmode === 'iso') {   // isochronic: the tone pulses at the app's beat rate
        iso = ctx.createGain(); iso.gain.value = 0.5;
        const lfo = ctx.createOscillator(); lfo.frequency.value = Math.min(40, P.isoHz || 10);
        const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(iso.gain); lfo.start(); iso._lfo = lfo;
        sum.connect(iso); iso.connect(g);
      } else sum.connect(g);
    }
    g.connect(out); g.connect(inBus);
    oscs.forEach(o => o.start());
    gen = { g, oscs, iso, freqs: fs, mode: P.gmode };
  }
  function retuneGen() {   // follow live changes without restarting the oscillators
    if (!gen) return;
    const fs = genFreqs();
    if (fs.length !== gen.oscs.length || gen.mode !== P.gmode) return startGen();
    gen.oscs.forEach((o, i) => { o.type = P.genWave; o.frequency.setTargetAtTime(fs[i], ctx.currentTime, 0.03); });
    gen.g.gain.setTargetAtTime(P.vol / 100 * 0.25, ctx.currentTime, 0.05);
    gen.freqs = fs;
  }
  function stopGen() {
    if (!gen) return;
    const g = gen; gen = null;
    try { g.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } catch {}
    setTimeout(() => { try { g.oscs.forEach(o => o.stop()); g.iso?._lfo.stop(); g.g.disconnect(); } catch {} }, 300);
  }

  // ---- microphone ----
  async function startMic() {
    if (!ensure()) throw new Error('No audio support');
    if (!micStream) micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    micNode = ctx.createMediaStreamSource(micStream);
    micNode.connect(inBus);   // analysis only: never connected to the speakers
  }
  function stopMic() {
    try { micNode?.disconnect(); } catch {} micNode = null;
    micStream?.getTracks().forEach(t => t.stop()); micStream = null;
  }

  // ---- audio file ----
  function loadFile(file) {
    ensure();
    if (!fileEl) {
      fileEl = new Audio(); fileEl.crossOrigin = 'anonymous'; fileEl.loop = true; fileEl.preload = 'auto';
      fileNode = ctx.createMediaElementSource(fileEl);
      fileNode.connect(out);   // heard at its own pitch: simulation scaling never changes playback
    }
    if (fileEl._url) URL.revokeObjectURL(fileEl._url);
    fileEl._url = URL.createObjectURL(file); fileEl.src = fileEl._url; fileEl._name = file.name;
    CymSync.loadFile(file);   // decoded in the background, so the lookahead timing knows every hit in advance
    return fileEl;
  }
  function fileConnect(on) { if (!fileNode) return; try { fileNode.disconnect(inBus); } catch {} if (on) fileNode.connect(inBus); }

  // ---- external source (the PC audio bridge): analyzed, and heard unless "visualize only" ----
  let ext = null, extGain = null;
  function attachExternal(node) {
    ensure();
    if (ext && ext !== node) { try { ext.disconnect(); } catch {} }
    ext = node; if (!node) return;
    if (!extGain) { extGain = ctx.createGain(); extGain.connect(out); }
    try { node.disconnect(); } catch {}
    node.connect(inBus); node.connect(extGain);
  }
  function setExtVolume(v, visOnly) { ensure(); if (!extGain) { extGain = ctx.createGain(); extGain.connect(out); } extGain.gain.setTargetAtTime(visOnly ? 0 : v, ctx.currentTime, 0.05); }
  async function setSource(s) {
    ensure(); await ctx.resume();
    source = s;
    if (s !== 'mic') stopMic();
    if (s !== 'bridge' && ext) { try { ext.disconnect(); } catch {} ext = null; }
    if (s !== 'gen') stopGen();
    fileConnect(s === 'file');
    if (s !== 'file' && fileEl && !fileEl.paused) fileEl.pause();
    if (s === 'gen') startGen();
    if (s === 'mic') await startMic();
  }
  function stopAll() { stopGen(); stopMic(); if (fileEl) fileEl.pause(); try { ctx?.suspend(); } catch {} }

  // ---- analysis (once per frame) ----
  const binHz = () => A.rate / FFT;
  function analyze(now) {
    if (!an) return A;
    const dt = Math.min(0.1, Math.max(0.001, (now - (lastT || now)) / 1000)); lastT = now;
    an.getFloatTimeDomainData(td);
    let s = 0; for (let i = 0; i < FFT; i += 2) s += td[i] * td[i];
    const rms = Math.sqrt(s / (FFT / 2)), db = 20 * Math.log10(rms + 1e-9);
    const k = 1 - Math.pow(1 - Math.min(0.95, Math.max(0, 1 - P.smooth)), dt * 60);   // smoothing per frame, frame-rate independent
    A.rms += (rms - A.rms) * k; A.db = 20 * Math.log10(A.rms + 1e-9);
    // Adaptive gate: learn the room's noise floor (falls at once, rises slowly) and open only ~10 dB above it,
    // so hum, fans and breath between notes don't drive anything.
    // Noise floor = the quietest second in the last 30 s, ignoring digital silence (nothing playing yet).
    if (db > -110) {
      const sec = Math.floor(now / 1000);
      if (sec !== floorSec) {   // close the last second: its average level
        if (floorN) { floorMins.push(10 * Math.log10(floorAcc / floorN)); if (floorMins.length > 30) floorMins.shift(); }
        floorSec = sec; floorAcc = 0; floorN = 0;
      }
      floorAcc += Math.pow(10, db / 10); floorN++;
    }
    A.floor = floorMins.length ? Math.min(...floorMins) : -120;
    A.gate = Math.max(P.gateDb, Math.min(A.floor + 12, -45));   // never above -45 dB: music that never goes quiet must still get through
    A.active = db > A.gate;
    an.getFloatFrequencyData(mag);   // dB
    // Spectral flux (positive changes, linear magnitude) for transients.
    let flux = 0;
    const lo = Math.max(2, Math.floor(P.lo / binHz())), hi = Math.min(FFT / 2 - 2, Math.ceil(P.hi / binHz()));
    let cw = 0, cs = 0;
    for (let i = lo; i < hi; i++) { const m = Math.pow(10, mag[i] / 20), d = m - prevMag[i]; if (d > 0) flux += d; prevMag[i] = m; cw += m * i; cs += m; }
    for (let i = 0; i < lo; i++) prevMag[i] = 0; for (let i = hi; i < FFT / 2; i++) prevMag[i] = 0;
    if (cs > 1e-6) A.centroid = cw / cs * binHz();   // spectral centroid: how bright the sound is
    fluxAvg += (flux - fluxAvg) * Math.min(1, dt * 3);
    A.flux = flux;
    A.punch = flux / (fluxAvg + 0.01);
    if (A.active && flux > fluxAvg * 2.2 + 0.02 && now - A.transientAt > 120) { A.transient = true; A.transientAt = now; } else A.transient = false;
    // Peaks: local maxima above the gate, refined by parabolic interpolation, strongest first, at least 3 bins apart.
    const floor = P.gateDb - 10, cand = [];
    for (let i = lo + 1; i < hi - 1; i++) {
      const m = mag[i];
      if (m > floor && m > mag[i - 1] && m >= mag[i + 1] && m > mag[i - 2] && m >= mag[i + 2]) {
        const a = mag[i - 1], c = mag[i + 1], p = 0.5 * (a - c) / (a - 2 * m + c || 1e-9);
        cand.push({ f: (i + p) * binHz(), db: m - 0.25 * (a - c) * p });
      }
    }
    cand.sort((x, y) => y.db - x.db);
    const peaks = [];
    for (const c of cand) { if (peaks.length >= 12) break; if (peaks.every(q => Math.abs(q.f - c.f) > Math.max(3 * binHz(), 0.06 * Math.min(q.f, c.f)))) peaks.push(c); }
    A.bandDb = BANDS.map(([f1, f2]) => { let e = 0, n = 0; for (let i = Math.max(1, Math.floor(f1 / binHz())); i < Math.min(FFT / 2 - 1, Math.ceil(f2 / binHz())); i++) { e += Math.pow(10, mag[i] / 10); n++; } return 10 * Math.log10(e / Math.max(1, n) + 1e-20); });
    if (anL) { anL.getFloatTimeDomainData(A.tdL); anR.getFloatTimeDomainData(A.tdR);
      // a mono source arrives on the left only: give the right channel the same signal so both sides respond
      let l = 0, r = 0; for (let i = 0; i < 2048; i += 8) { l += A.tdL[i] * A.tdL[i]; r += A.tdR[i] * A.tdR[i]; } A.mono = r < l * 1e-4; if (A.mono) A.tdR.set(A.tdL); }
    // each channel's own spectrum, 128 log bands from 40 Hz to 16 kHz (dB): the left and right halves of Nervous System
    if (anL) {
      if (!A.stL) { A.stL = new Float32Array(128); A.stR = new Float32Array(128); A._fl = new Float32Array(1024); A._fr = new Float32Array(1024); }
      anL.getFloatFrequencyData(A._fl); anR.getFloatFrequencyData(A._fr); const hz = ctx.sampleRate / 2048;
      for (let b = 0; b < 128; b++) {
        const i1 = Math.max(1, Math.round(40 * Math.pow(400, b / 128) / hz)), i2 = Math.max(i1, Math.min(1023, Math.round(40 * Math.pow(400, (b + 1) / 128) / hz)));
        let l = -200, r = -200; for (let i = i1; i <= i2; i++) { l = Math.max(l, A._fl[i]); r = Math.max(r, A._fr[i]); } A.stL[b] = l; A.stR[b] = A.mono ? l : r;
      }
    }
    // 256 log-spaced bands from 30 Hz to 16 kHz, in dB (the strongest FFT bin in each): one per group of particles
    if (!A.fine) A.fine = new Float32Array(256);
    for (let b = 0; b < 256; b++) {
      const f1 = 30 * Math.pow(16000 / 30, b / 256), f2 = 30 * Math.pow(16000 / 30, (b + 1) / 256);
      const i1 = Math.max(1, Math.round(f1 / binHz())), i2 = Math.max(i1, Math.min(FFT / 2 - 1, Math.round(f2 / binHz())));
      let m = -200; for (let i = i1; i <= i2; i++) m = Math.max(m, mag[i]); A.fine[b] = m;
    }
    // 64 log-spaced bins from 40 Hz to 8 kHz, 0..1 (for spectrum displays)
    if (!A.spec) A.spec = new Float32Array(64);
    for (let b = 0; b < 64; b++) {
      const f1 = 40 * Math.pow(200, b / 64), f2 = 40 * Math.pow(200, (b + 1) / 64);
      let m = -200; for (let i = Math.max(1, Math.floor(f1 / binHz())); i <= Math.min(FFT / 2 - 1, Math.ceil(f2 / binHz())); i++) m = Math.max(m, mag[i]);
      A.spec[b] = Math.max(0, Math.min(1, (m + 95) / 70));
    }
        // Strongest frequency in each band (bass, low mids, mids, highs), so melody and bass both get a voice.
    A.bands = BANDS.map(([f1, f2]) => {
      let bi = -1, bm = -200;
      for (let i = Math.max(lo + 1, Math.floor(f1 / binHz())); i < Math.min(hi - 1, Math.ceil(f2 / binHz())); i++) if (mag[i] > bm && mag[i] >= mag[i - 1] && mag[i] >= mag[i + 1]) { bm = mag[i]; bi = i; }
      if (bi < 0) return null;
      const a0 = mag[bi - 1], c0 = mag[bi + 1], pp = 0.5 * (a0 - c0) / (a0 - 2 * bm + c0 || 1e-9);
      return { f: (bi + pp) * binHz(), db: bm };
    });
    const top = peaks.length ? peaks[0].db : -200;
    const live = A.active ? peaks.filter(q => q.db > top - 30) : [];
    live.forEach(q => q.a = Math.pow(10, (q.db - top) / 20));   // relative amplitude 0..1
    A.peaks = live;
    // Dominant frequency (smoothed in log-frequency so small jitter doesn't wobble the pattern).
    if (live.length) {
      const f = live[0].f;
      A.dom = !A.dom || Math.abs(Math.log2(f / A.dom)) > 0.5 ? f : A.dom * Math.pow(f / A.dom, k);
      A.domAmp += (1 - A.domAmp) * k;
    } else A.domAmp += (0 - A.domAmp) * k;
    // Fundamental (the pitch being sung or played): harmonic summation. Every candidate pitch from 50 Hz up is
    // scored by the energy on its first 8 harmonics (weighted 1/sqrt(n)), so vowels, which only change which
    // harmonics are loud, don't move it. A candidate an octave down that explains nearly as much wins (octave check).
    const L = prevMag, bh = binHz(), at = f => { const x = f / bh, k = Math.round(x); return k > 1 && k < FFT / 2 - 1 ? Math.max(L[k - 1], L[k], L[k + 1]) : 0; };
    const score = c => { let sc = 0; for (let h = 1; h <= 8; h++) { const fh = c * h; if (fh > P.hi) break; sc += at(fh) / Math.sqrt(h); } return sc; };
    let best = 0, bestScore = 0, sum = 0, nC = 0;
    const cLo = Math.max(50, P.lo), cHi = Math.min(900, P.hi / 2);
    if (A.active && cHi > cLo) for (let c = cLo; c < cHi; c *= 1.0072) { const sc = score(c); sum += sc; nC++; if (sc > bestScore) { bestScore = sc; best = c; } }
    if (best && best / 2 >= cLo && score(best / 2) >= 0.86 * bestScore) best /= 2;
    A.voiced = !!best && nC > 0 && bestScore > 2.2 * sum / nC;
    if (!A.voiced) best = 0;
    A.f0 = best ? (!A.f0 || Math.abs(Math.log2(best / A.f0)) > 0.3 ? best : A.f0 * Math.pow(best / A.f0, k)) : A.f0 * 0.98;
    A.harmonics = best ? live.filter(q => { const h = q.f / best, n = Math.round(h); return n >= 1 && Math.abs(h - n) < 0.03 * n; })
      .map(q => ({ n: Math.round(q.f / best), f: q.f, a: q.a })).sort((x, y) => x.n - y.n) : [];
    return A;
  }
  // Band level in dB between two frequencies (frequency-band isolation for the readout and band coupling).
  function band(f1, f2) {
    if (!an) return -120;
    let s = 0, n = 0; for (let i = Math.max(1, Math.floor(f1 / binHz())); i <= Math.min(FFT / 2 - 1, Math.ceil(f2 / binHz())); i++) { s += Math.pow(10, mag[i] / 10); n++; }
    return n ? 10 * Math.log10(s / n + 1e-20) : -120;
  }
  return {
    P, A, analyze, band, setSource, stopAll, loadFile, applyFilters, retuneGen, genFreqs,
    get ctx() { return ctx; }, get source() { return source; }, get file() { return fileEl; }, get gen() { return gen; },
    resume() { ensure(); return ctx?.resume(); },
    resumeCtx() { ensure(); ctx?.resume(); return ctx; }, attachExternal, setExtVolume
  };
})();

// ================= Coupling: analysis -> simulation drive =================
// Every simulation is driven by a list of components { f (dish Hz), a (0..1), phys } built here from the source.
// Physically modeled: the medium is shaken at the source's own frequencies times one scale factor, so the ratios
// between partials are exact (direct, dominant, polyphonic). Artistic: frequency mapping squeezes a chosen audio
// range into a chosen dish range on a log scale (ratios become powers of themselves unless the ranges match).
const CymCouple = {
  P: { mode: 'dominant', strength: 1, scale: 0.25, maxN: 6, mapLo: 80, mapHi: 1000, simLo: 12, simHi: 90, squeeze: false },
  components(A, src) {
    const P = this.P, out = [];
    // The generator's frequencies are known exactly: use them instead of the FFT estimates.
    let parts = src === 'gen' && CymAudio.gen ? CymAudio.gen.freqs.map((f, i) => ({ f, a: i ? 0.8 : 1 })) : A.peaks.map(q => ({ f: q.f, a: q.a }));
    if (src !== 'gen' && !A.active) parts = [];
    const lvl = src === 'gen' ? 1 : Math.min(1, Math.max(0, (A.db - (A.gate ?? CymAudio.P.gateDb)) / 30));
    const map = f => {
      if (P.mode !== 'map' && !(P.mode === 'bands' && P.squeeze)) return f * P.scale;
      const p = Math.log(P.simHi / P.simLo) / Math.log(P.mapHi / P.mapLo);
      return P.simLo * Math.pow(Math.max(P.mapLo * 0.5, f) / P.mapLo, p);
    };
    if (P.mode === 'bands') {
      // One component per band. Levels are compared band against band, then compressed, so quieter treble still
      // shapes the pattern next to loud bass (the ear hears them as comparable too).
      const bs = src === 'gen' ? parts.map(q => ({ f: q.f, db: 20 * Math.log10(q.a) })) : (A.active ? (A.bands || []).filter(Boolean) : []);
      const mx = Math.max(-200, ...bs.map(b => b.db));
      bs.filter(b => b.db > mx - 36).forEach(b => out.push({ f: map(b.f), a: Math.pow(10, (b.db - mx) / 40) * lvl, phys: !P.squeeze }));
    } else if (P.mode === 'dominant') {
      // Voices and instruments: follow the pitch being sung or played (the fundamental), not whichever harmonic is
      // loudest at the moment, which jumps between harmonics as vowels change.
      if (src === 'gen') { const f = parts[0]?.f; if (f) out.push({ f: map(f), a: lvl, phys: true }); }
      else if (A.voiced && A.f0 > 0) {
        const f0 = this.hold(A.f0, this.h0 || (this.h0 = {})), fl = A.peaks[0] ? this.hold(A.peaks[0].f, this.h1 || (this.h1 = {})) : 0;
        out.push({ f: map(f0), a: lvl, phys: true });
        if (fl && Math.abs(Math.log2(fl / f0)) > 0.1) out.push({ f: map(fl), a: 0.6 * lvl, phys: true });   // the vowel's color
      } else if (A.dom && A.domAmp > 0.05) out.push({ f: map(this.hold(A.dom, this.h1 || (this.h1 = {}))), a: A.domAmp * lvl, phys: true });
    } else {
      const n = P.mode === 'direct' ? 8 : P.maxN;
      parts.slice(0, n).forEach(q => out.push({ f: map(q.f), a: q.a * lvl, phys: P.mode !== 'map' }));
    }
    out.forEach(c => c.a *= P.strength);
    // Release: when the sound stops, hold the last drive and fade it over ~1.5 s instead of vanishing at once.
    const now = performance.now(), dt = Math.min(0.1, (now - (this.lastT || now)) / 1000); this.lastT = now;
    if (src !== 'gen') {
      const tot = out.reduce((t, c) => t + c.a, 0);
      if (out.length && (tot >= 0.6 * (this.lastTot || 0) || this.rel < 1)) { this.last = out.map(c => ({ ...c })); this.lastTot = tot; this.rel = 1; }   // remember the last strong moment, not the fading tail
      if (out.length) this.rel = 1;
      else if (this.last && this.rel > 0) { this.rel = Math.max(0, this.rel - dt / 1.5); if (this.rel === 0) this.lastTot = 0; return this.last.map(c => ({ ...c, a: c.a * this.rel * this.rel })); }
    }
    return out;
  },
  // A new pitch must hold for 150 ms before the drive moves to it; small drifts glide.
  hold(f, H) {
    const now = performance.now();
    if (!H.hf) H.hf = f;
    if (Math.abs(Math.log2(f / H.hf)) > 0.05) {
      if (!H.cand || Math.abs(Math.log2(f / H.cand)) > 0.05) { H.cand = f; H.candT = now; }
      if (now - H.candT > 150) { H.hf = f; H.cand = 0; }
    } else { H.hf *= Math.pow(f / H.hf, 0.25); H.cand = 0; }
    return H.hf;
  }
};
