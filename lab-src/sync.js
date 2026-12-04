// ================= Cymatic Laboratory: lookahead timing (CymSync) =================
// The PC stream waits in a buffer before it is played, and a loaded song is known in full, so the music can be
// analyzed BEFORE it is heard. Every hit (kick, snare, hi-hat, any onset) is found at its exact sample, the band
// levels are kept hop by hop (2.7 ms), and each frame is drawn for the sample you will be hearing when that frame
// reaches your eyes: the headset's audio output clock gives when a sample leaves the speakers, and the display
// delay plus your own fine-tuning give when the frame is seen. The heavy spectrum is taken from a window centered
// on that moment, so it no longer trails the sound either.
const CymSync = (() => {
  const H = 128, RING = 1 << 18, HOPS = 1 << 13, NB = 6;   // hop 2.7 ms; ~5.5 s of samples; ~22 s of hops
  const FN = 4096;                                          // spectrum window (85 ms, centered on the moment heard)
  const CUT = [140, 450, 1500, 6000];                       // band edges: bass | low mids | mids | highs | air
  const S = { mode: 'off', rate: 48000, lead: 0, outLat: 0, heard: 0, avail: 0, kicks: 0, basses: 0, snares: 0, hats: 0, onsets: 0, file: null, decoding: false };
  const P = { visOnly: false };
  let ring = new Float32Array(RING), whole = null, wr = 0, an = 0, anc = null, arr = null, prevHeard = null, fileClock = null;
  const hop = Array.from({ length: NB }, () => new Float32Array(HOPS).fill(-140));   // per-hop energy (dB) by band
  let z1 = new Float64Array(4), z2 = new Float64Array(4), coef = [];
  const st = { pk: new Float32Array(NB).fill(-60), last: { kick: -1e12, snare: -1e12, hat: -1e12, onset: -1e12 } };
  let events = [];

  function reset(mode, rate) {
    S.mode = mode; S.rate = rate || S.rate; wr = 0; an = 0; anc = null; arr = null; prevHeard = null; fileClock = null; events = [];
    z1.fill(0); z2.fill(0); hop.forEach(h => h.fill(-140)); st.pk.fill(-60); for (const k in st.last) st.last[k] = -1e12;
    coef = CUT.map(fc => 1 - Math.exp(-2 * Math.PI * fc / S.rate));
    S.kicks = S.basses = S.snares = S.hats = S.onsets = 0;
    if (mode !== 'off') CymMind.reset(S.rate);   // the musical intelligence listens to the same stream
  }
  // ---------- input ----------
  // bridge: interleaved stereo float frames, as they arrive (before the jitter buffer)
  function push(f) {
    if (S.mode !== 'bridge') return;
    for (let i = 0; i + 1 < f.length; i += 2) ring[(wr++) & (RING - 1)] = 0.5 * (f[i] + f[i + 1]);
    arr = { idx: wr, perf: performance.now() };
    analyzeTo(wr);
  }
  // bridge: the player reports which sample it is reading at which audio-clock time
  function anchor(played, t) { if (S.mode === 'bridge') anc = { P: played, T: t }; }
  // file: decode the whole song once, so every hit is known ahead
  async function loadFile(file) {
    const ctx = CymAudio.ctx; if (!ctx || !file) return;
    S.decoding = true; S.file = null; whole = null; if (S.mode === 'file') S.mode = 'off';
    try {
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      const n = buf.length, m = new Float32Array(n), ch = buf.numberOfChannels;
      for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) m[i] += d[i] / ch; }
      whole = m; whole.rate = buf.sampleRate; S.file = file.name; reset('file', buf.sampleRate);
    } catch (e) { S.file = null; whole = null; }
    S.decoding = false;
  }
  const sample = i => S.mode === 'file' ? (i < whole.length ? whole[i] : 0) : ring[i & (RING - 1)];

  // ---------- analysis: filter bank energies per hop, and hit detection ----------
  function analyzeTo(end) {
    const c0 = coef[0], c1 = coef[1], c2 = coef[2], c3 = coef[3];
    while (an + H <= end) {
      let e0 = 0, e1 = 0, e2 = 0, e3 = 0, e4 = 0, e5 = 0;
      for (let i = an; i < an + H; i++) {
        const x = sample(i);
        z1[0] += c0 * (x - z1[0]); z2[0] += c0 * (z1[0] - z2[0]);
        z1[1] += c1 * (x - z1[1]); z2[1] += c1 * (z1[1] - z2[1]);
        z1[2] += c2 * (x - z1[2]); z2[2] += c2 * (z1[2] - z2[2]);
        z1[3] += c3 * (x - z1[3]); z2[3] += c3 * (z1[3] - z2[3]);
        const b0 = z2[0], b1 = z2[1] - z2[0], b2 = z2[2] - z2[1], b3 = z2[3] - z2[2], b5 = x - z2[3];
        e0 += b0 * b0; e1 += b1 * b1; e2 += b2 * b2; e3 += b3 * b3; e4 += x * x; e5 += b5 * b5;
      }
      const h = an / H, j = h & (HOPS - 1);
      hop[0][j] = db(e0); hop[1][j] = db(e1); hop[2][j] = db(e2); hop[3][j] = db(e3); hop[4][j] = db(e4); hop[5][j] = db(e5);
      detect(h);
      an += H;
    }
  }
  const db = e => 10 * Math.log10(e / H + 1e-14);
  const pw = d => Math.pow(10, d / 10);
  // mean energy (dB) of hops a..b (inclusive) in one band
  function mean(b, a, z) { let s = 0, n = 0; for (let h = Math.max(0, a); h <= z; h++) { s += pw(hop[b][h & (HOPS - 1)]); n++; } return n ? 10 * Math.log10(s / n + 1e-14) : -140; }
  // A hit is a sudden rise: the last few milliseconds against the tens of milliseconds just before, in a band that
  // is loud enough (within 30 dB of its recent peak). Each kind has its own band, threshold and refractory time.
  const KINDS = [
    { k: 'kick', b: 0, now: 4, base: [26, 10], thr: 6.5, gap: 0.11 },     // bass below 140 Hz, 11 ms against 27-70 ms before
    { k: 'snare', b: 3, now: 2, base: [18, 6], thr: 8, gap: 0.12 },       // 1.5-6 kHz crack
    { k: 'hat', b: 5, now: 2, base: [14, 4], thr: 9, gap: 0.06 },         // above 6 kHz
    { k: 'onset', b: 4, now: 2, base: [18, 6], thr: 6, gap: 0.08 },       // anything, the whole band
  ];
  function detect(h) {
    const decay = 6 * H / S.rate;   // the recent peak falls 6 dB a second
    for (let b = 0; b < NB; b++) st.pk[b] = Math.max(hop[b][h & (HOPS - 1)], st.pk[b] - decay);
    if (h < 32) return;
    let hit = 0; const now = [];
    for (const K of KINDS) {
      const ln = mean(K.b, h - K.now + 1, h), base = mean(K.b, h - K.base[0], h - K.base[1]), rise = ln - base;
      const loud = ln > st.pk[K.b] - 30 && ln > -72;
      let idx = h * H + H / 2;   // the rise starts in the first recent hop that jumps clear of the level before it
      for (let k = h - K.now - 1; k <= h; k++) if (hop[K.b][k & (HOPS - 1)] > base + K.thr * 0.5) { idx = k * H + H / 2; break; }
      const thr = K.thr * (CymMind.P.det[K.k] || 1);   // training can make each kind of hit easier or harder to hear
      if (loud && rise > thr && idx - st.last[K.k] > K.gap * S.rate) {
        const s = Math.max(0.15, Math.min(1, (rise - thr) / 12 + 0.35));
        st.last[K.k] = idx; const ev = { idx, k: K.k, s }; events.push(ev); CymMind.hit(ev); if (K.k !== 'onset') now.push(idx); hit = Math.max(hit, s);   // 'kick' = any sharp low-end hit (kick drum or punchy bass note)
      }
    }
    // kicks and snares are onsets too
    if (hit && st.last.onset < h * H - 0.08 * S.rate) { const i0 = now.length ? Math.min(...now) : h * H; st.last.onset = i0; const ev = { idx: i0, k: 'onset', s: hit }; events.push(ev); CymMind.hit(ev); }
    if (events.length > 600) events = events.slice(-300);
  }

  // ---------- clocks ----------
  // the stream sample heard at performance time perfT (ms)
  // Which audio-clock time is leaving the speakers at a given performance time. The browser's timestamps can be
  // coarse or jumpy, so they are followed with a steady line (real time) that is nudged toward each reading.
  let clk = null;
  function ctxAt(ctx, perfT) {
    const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
    let c, p;
    if (ts && ts.performanceTime > 0 && ts.contextTime > 0) { c = ts.contextTime; p = ts.performanceTime; S.outLat = Math.max(0, (ctx.currentTime - c) * 1000); }
    else { S.outLat = ((ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * 1000; c = ctx.currentTime - S.outLat / 1000; p = performance.now(); }
    const off = c - p / 1000;
    if (!clk || Math.abs(off - clk.off) > 0.05 || clk.ctx !== ctx) clk = { off, ctx }; else if (p !== clk.p) clk.off += (off - clk.off) * 0.03;
    clk.p = p;
    return perfT / 1000 + clk.off;
  }
  function heardAt(perfT) {
    const ctx = CymAudio.ctx; if (!ctx) return null;
    if (S.mode === 'bridge') {
      if (P.visOnly) { if (!arr) return null; ctxAt(ctx, perfT); return arr.idx + (perfT - arr.perf - 25) * S.rate / 1000; }   // heard on the PC: as fresh as it gets
      if (!anc) return null;
      return anc.P + (ctxAt(ctx, perfT) - anc.T) * S.rate;
    }
    if (S.mode === 'file') {
      const el = CymAudio.file; if (!el || !whole) return null;
      const now = performance.now(), ct = el.currentTime;
      ctxAt(ctx, now);
      if (el.paused) { fileClock = null; return ct * S.rate; }
      // currentTime moves in small steps: follow it with a steady clock that is nudged toward it
      let est = fileClock ? fileClock.pos + (now - fileClock.perf) / 1000 * el.playbackRate : ct;
      if (!fileClock || Math.abs(est - ct) > 0.08) est = ct; else est += (ct - est) * 0.05;
      fileClock = { pos: est, perf: now };
      return (est + (perfT - now) / 1000 - S.outLat / 1000) * S.rate;
    }
    return null;
  }

  // ---------- the spectrum, centered on the moment heard ----------
  const win = new Float32Array(FN).map((_, i) => 0.42 - 0.5 * Math.cos(2 * Math.PI * i / FN) + 0.08 * Math.cos(4 * Math.PI * i / FN));   // Blackman, like the AnalyserNode
  const re = new Float32Array(FN), im = new Float32Array(FN), mag = new Float32Array(FN / 2);
  const rev = new Uint32Array(FN); { const bits = Math.log2(FN); for (let i = 0; i < FN; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; } }
  const cosT = new Float32Array(FN / 2).map((_, i) => Math.cos(2 * Math.PI * i / FN)), sinT = new Float32Array(FN / 2).map((_, i) => -Math.sin(2 * Math.PI * i / FN));
  function spectrum(center, avail) {
    let s0 = Math.round(center - FN / 2); if (s0 + FN > avail) s0 = avail - FN;   // short of lookahead: the newest window
    for (let i = 0; i < FN; i++) { const x = s0 + i >= 0 ? sample(s0 + i) : 0; re[rev[i]] = x * win[i]; im[rev[i]] = 0; }
    for (let size = 2; size <= FN; size <<= 1) {
      const half = size >> 1, step = FN / size;
      for (let i = 0; i < FN; i += size) for (let j = 0; j < half; j++) {
        const k = j * step, wr_ = cosT[k], wi = sinT[k], a = i + j, b = a + half;
        const tr = re[b] * wr_ - im[b] * wi, ti = re[b] * wi + im[b] * wr_;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let k = 0; k < FN / 2; k++) mag[k] = 20 * Math.log10(Math.hypot(re[k], im[k]) / FN + 1e-12);
    return mag;
  }
  let fineIdx = null, specIdx = null;
  function bandsFor(rate) {
    const hz = rate / FN, fi = [], si = [];
    for (let b = 0; b < 256; b++) { const f1 = 30 * Math.pow(16000 / 30, b / 256), f2 = 30 * Math.pow(16000 / 30, (b + 1) / 256), i1 = Math.max(1, Math.round(f1 / hz)); fi.push([i1, Math.max(i1, Math.min(FN / 2 - 1, Math.round(f2 / hz)))]); }
    for (let b = 0; b < 64; b++) { const f1 = 40 * Math.pow(200, b / 64), f2 = 40 * Math.pow(200, (b + 1) / 64); si.push([Math.max(1, Math.floor(f1 / hz)), Math.min(FN / 2 - 1, Math.ceil(f2 / hz))]); }
    fineIdx = fi; specIdx = si; bandsFor.rate = rate;
  }

  // ---------- each frame ----------
  // perfT: when the frame being drawn will be seen. Writes the frame's view of the music into A; false if unavailable.
  const ENV_W = [8, 4, 2, 2];   // band level windows in hops (the bass needs a full cycle: 21 ms)
  function apply(A, perfT) {
    if (S.mode === 'off') return false;
    let h = heardAt(perfT); if (h == null || !isFinite(h)) return false;
    if (S.mode === 'file') {
      // a seek or a loop: start the analysis again just before the new position
      if (prevHeard != null && (h < prevHeard - S.rate * 0.05 || h > an + S.rate)) { reset('file', whole.rate); an = Math.max(0, Math.floor(h / H) * H - 32 * H); }
      analyzeTo(Math.min(whole.length, Math.floor(h + S.rate * 0.4)));
    }
    const avail = S.mode === 'file' ? Math.min(whole.length, an) : an;
    h = Math.max(0, Math.min(h, avail - 1)); S.heard = h; S.avail = avail; S.lead = (avail - h) / S.rate * 1000;
    const p0 = prevHeard == null || h - prevHeard > S.rate * 0.25 || h < prevHeard ? h - 1 : prevHeard;
    prevHeard = h;
    // the hits that reach your ears by this frame
    const got = { kick: 0, bass: 0, snare: 0, hat: 0, onset: 0 };
    for (const ev of events) if (ev.idx > p0 && ev.idx <= h) { got[ev.k] = Math.max(got[ev.k], ev.s); S[ev.k === 'hat' ? 'hats' : ev.k === 'bass' ? 'basses' : ev.k + 's']++; }
    events = events.filter(ev => ev.idx > h - 2 * S.rate);
    // band levels: the loudest moment since the last frame, so short hits are never skipped
    const h1 = Math.floor(h / H) - 1, h0 = Math.min(h1, Math.floor(p0 / H));
    A.bandDb = ENV_W.map((w, b) => { let m = -140; for (let k = h0; k <= h1; k++) m = Math.max(m, mean(b, k - w + 1, k)); return m; });
    // spectrum
    if (bandsFor.rate !== S.rate) bandsFor(S.rate);
    const M = spectrum(h, avail);
    if (!A.fine) A.fine = new Float32Array(256);
    for (let b = 0; b < 256; b++) { const [i1, i2] = fineIdx[b]; let m = -200; for (let i = i1; i <= i2; i++) m = Math.max(m, M[i]); A.fine[b] = m; }
    if (!A.spec) A.spec = new Float32Array(64);
    for (let b = 0; b < 64; b++) { const [i1, i2] = specIdx[b]; let m = -200; for (let i = i1; i <= i2; i++) m = Math.max(m, M[i]); A.spec[b] = Math.max(0, Math.min(1, (m + 95) / 70)); }
    // the musical intelligence: what this moment means, and which of its sounds deserve a reaction
    if (CymMind.P.on) {
      CymMind.process(sample, avail);
      const up = events.filter(ev => ev.idx > h);
      const dtF = S.lastPerf ? Math.min(0.1, Math.max(0.001, (perfT - S.lastPerf) / 1000)) : 1 / 60; S.lastPerf = perfT;
      const M = CymMind.frameAt(h, got, up, dtF); A.mind = M;
      if (M && M.caught) { got.kick = M.ev.kick; got.snare = M.ev.snare; got.hat = M.ev.hat; got.onset = M.ev.onset || (M.ev.note ? M.ev.note.s : 0); }   // expressiveness: only the sounds that stand out
    } else A.mind = null;
    const any = Math.max(got.onset, got.kick, got.bass, got.snare);
    A.transient = any > 0; if (any > 0) { A.transientAt = performance.now(); A.punch = 2 + any * 4; }
    A.sync = got;
    return true;
  }

  // ---------- timing test: ticks through the speakers, a pulse in the picture ----------
  // The ticks are scheduled on the audio clock; the pulse is shown for the moment each tick leaves the speakers,
  // through the same clocks as the music, so lining them up tunes everything at once.
  const T = { on: false, next: 0, ticks: [] };
  function testTick() {
    const ctx = CymAudio.ctx; if (!T.on || !ctx) return;
    if (!T.next || T.next < ctx.currentTime) T.next = ctx.currentTime + 0.15;
    while (T.next < ctx.currentTime + 0.3) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 1500; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0, T.next); g.gain.linearRampToValueAtTime(0.35, T.next + 0.001); g.gain.exponentialRampToValueAtTime(0.001, T.next + 0.04);
      o.start(T.next); o.stop(T.next + 0.05); T.ticks.push(T.next); T.next += 0.5;
    }
    T.ticks = T.ticks.filter(t => t > ctx.currentTime - 1);
  }
  // 1 while the frame seen at perfT coincides with a tick (70 ms), else 0
  function testPulse(perfT) {
    const ctx = CymAudio.ctx; if (!T.on || !ctx) return 0; testTick();
    const tau = ctxAt(ctx, perfT);
    return T.ticks.some(t => tau >= t && tau < t + 0.07) ? 1 : 0;
  }
  function test(on) { T.on = on; T.next = 0; T.ticks = []; }

  // follow the sound source: a loaded song, the PC stream (switched on by the bridge itself), or nothing
  function follow(src) {
    if (src === 'file') { if (whole && S.mode !== 'file') reset('file', whole.rate); else if (!whole && S.mode === 'file') reset('off'); }
    else if (src !== 'bridge' && S.mode !== 'off') reset('off');
  }
  return { S, P, get _events() { return events; }, reset, push, anchor, loadFile, apply, follow, test, testPulse, get testing() { return T.on; }, stop() { if (S.mode === 'bridge') reset('off'); } };
})();
