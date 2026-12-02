// ================= Cymatic Laboratory: Flicker Audio Bridge (receiver) =================
// Receives your PC's sound from the Flicker Audio Bridge app on the same network. Two transports:
//   stream: raw 48 kHz stereo over a WebSocket, played through a small jitter buffer (AudioWorklet)
//   webrtc: Opus over WebRTC, the WebSocket only carries the connection setup
// and two ways to reach the PC from this HTTPS page: a plain address (needs the browser's local-network permission
// and an exception for mixed content) or a secure one with the PC's own certificate (approve it once).
const CymBridge = (() => {
  const PLAIN = 8765, SECURE = 8766;
  const WORKLET = `
  class BridgePlayer extends AudioWorkletProcessor {
    constructor(o) {
      super(); const p = o.processorOptions; this.cap = 48000 * 2; this.buf = new Float32Array(this.cap * 2);
      this.w = 0; this.r = 0; this.n = 0; this.frac = 0; this.primed = false; this.target = p.target; this.base = p.srcRate / sampleRate; this.under = 0;
      this.port.onmessage = e => {
        const d = e.data;
        if (d.target) { this.target = d.target; return; }
        if (this.n + d.length / 2 > this.cap - 128) { const drop = this.n + d.length / 2 - (this.cap - 128); this.r = (this.r + 2 * Math.ceil(drop)) % (this.cap * 2); this.n -= Math.ceil(drop); }
        for (let i = 0; i < d.length; i++) { this.buf[this.w] = d[i]; this.w = (this.w + 1) % (this.cap * 2); }
        this.n += d.length / 2;
      };
    }
    process(_, outs) {
      const L = outs[0][0], R = outs[0][1] || outs[0][0], len = this.cap * 2;
      if (!this.primed) { if (this.n >= this.target) this.primed = true; else { L.fill(0); R.fill(0); return true; } }
      // keep the buffer near its target: play up to 1% faster when it grows, slower when it shrinks
      const ratio = this.base * (1 + Math.max(-0.01, Math.min(0.01, (this.n - this.target) / this.target * 0.02)));
      for (let i = 0; i < L.length; i++) {
        if (this.n < 2) { if (this.primed) this.under++; this.primed = false; L[i] = R[i] = 0; continue; }   // count dropouts, not samples
        const a = this.r, b = (this.r + 2) % len, f = this.frac;
        L[i] = this.buf[a] + (this.buf[b] - this.buf[a]) * f; R[i] = this.buf[a + 1] + (this.buf[b + 1] - this.buf[a + 1]) * f;
        this.frac += ratio; while (this.frac >= 1) { this.frac -= 1; this.r = (this.r + 2) % len; this.n--; }
      }
      if (currentFrame % 9600 < 128) this.port.postMessage({ fill: this.n, under: this.under });
      return true;
    }
  }
  registerProcessor('bridge-player', BridgePlayer);`;

  const S = { state: 'idle', msg: '', node: null, ws: null, pc: null, el: null, fill: 0, under: 0, transport: '', route: '', retry: 0, want: null };
  const listeners = new Set(); const emit = () => listeners.forEach(f => f(S));
  const host = a => (a || '').trim().replace(/^\w+:\/\//, '').replace(/[:/].*$/, '');
  const url = (addr, secure, path) => `${secure ? 'https' : 'http'}://${host(addr)}:${secure ? SECURE : PLAIN}${path}`;
  const wsUrl = (addr, secure, path) => `${secure ? 'wss' : 'ws'}://${host(addr)}:${secure ? SECURE : PLAIN}${path}`;
  const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), ms))]);

  // ---------- the connection test: which routes does this browser allow? ----------
  async function tryFetch(u, opt) { try { const r = await timeout(fetch(u, { cache: 'no-store', ...opt }), 4000); const j = await r.json(); return j.app === 'flicker-bridge' ? { ok: true, info: j } : { ok: false, why: 'something else answered' }; } catch (e) { return { ok: false, why: e.message || String(e) }; } }
  function tryWs(u) {
    return new Promise(res => {
      let ws; try { ws = new WebSocket(u); } catch (e) { return res({ ok: false, why: e.message }); }
      const t = setTimeout(() => { try { ws.close(); } catch {} res({ ok: false, why: 'timed out' }); }, 4000);
      ws.onopen = () => { clearTimeout(t); ws.close(); res({ ok: true }); };
      ws.onerror = () => { clearTimeout(t); res({ ok: false, why: 'blocked or refused' }); };
    });
  }
  async function test(addr, code) {
    const h = host(addr); if (!h) return [{ name: 'Address', ok: false, why: 'type your PC\'s address first' }];
    const q = '?code=' + encodeURIComponent(code || '');
    const out = [];
    out.push({ name: 'Plain address', ...(await tryFetch(url(h, false, '/ping'))) });
    out.push({ name: 'Plain address with local-network permission', ...(await tryFetch(url(h, false, '/ping'), { targetAddressSpace: 'local' })) });
    out.push({ name: 'Secure address (PC certificate)', ...(await tryFetch(url(h, true, '/ping'))) });
    out.push({ name: 'Plain socket', ...(await tryWs(wsUrl(h, false, '/audio' + q))) });
    out.push({ name: 'Secure socket', ...(await tryWs(wsUrl(h, true, '/audio' + q))) });
    return out;
  }

  // ---------- receiving ----------
  async function ensureNode(ctx, srcRate, targetMs) {
    if (!S.node) {
      if (!ensureNode.loaded) { const b = new Blob([WORKLET], { type: 'application/javascript' }), u = URL.createObjectURL(b); await ctx.audioWorklet.addModule(u); ensureNode.loaded = true; }
      S.node = new AudioWorkletNode(ctx, 'bridge-player', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { srcRate, target: Math.round(srcRate * targetMs / 1000) } });
      S.node.port.onmessage = e => { S.fill = e.data.fill / srcRate * 1000; S.under = e.data.under; emit(); };
    }
    return S.node;
  }
  function closeAll() {
    try { S.ws?.close(); } catch {} try { S.pc?.close(); } catch {}
    S.ws = null; S.pc = null; if (S.el) { S.el.srcObject = null; }
  }
  // Connect to the PC. route: 'secure' | 'plain' | 'auto'; transport: 'stream' | 'webrtc'. Reconnects on its own.
  async function connect(opts) {
    S.want = opts; S.retry = 0; clearTimeout(S.rt); closeAll(); return open();
  }
  let attempt = 0;
  async function open() {
    const o = S.want; if (!o) return;
    const my = ++attempt;   // a newer attempt cancels this one
    const ctx = CymAudio.resumeCtx(); if (!ctx) return;
    S.state = 'connecting'; S.msg = 'Connecting…'; emit();
    const routes = o.route === 'auto' ? [true, false] : [o.route === 'secure'];
    const q = '?code=' + encodeURIComponent(o.code || '');
    for (const secure of routes) {
      try {
        if (my !== attempt) return false;
        closeAll();
        if (o.transport === 'webrtc') await openRtc(ctx, wsUrl(o.addr, secure, '/rtc' + q));
        else await openStream(ctx, wsUrl(o.addr, secure, '/audio' + q), o.latency || 80);
        if (my !== attempt) return false;
        S.route = secure ? 'secure' : 'plain'; S.transport = o.transport; S.state = 'live'; S.msg = `Receiving (${S.transport === 'webrtc' ? 'WebRTC, Opus' : 'stream, 48 kHz'} over the ${S.route} address)`; S.retry = 0; emit();
        return true;
      } catch (e) {
        if (my !== attempt) return false; S.msg = 'Could not connect: ' + (e.message || e);
        if (/pairing code/.test(e.message || '')) { S.state = 'error'; S.msg = 'Wrong pairing code: check the code in the PC window (it changes each time the app starts).'; emit(); return false; }   // no point retrying
      }
    }
    if (my !== attempt) return false;
    S.state = 'error'; emit(); scheduleRetry(); return false;
  }
  function scheduleRetry() {
    if (!S.want) return;
    const wait = Math.min(15000, 1000 * Math.pow(2, S.retry++));
    S.msg += ` · retrying in ${Math.round(wait / 1000)} s`; emit();
    clearTimeout(S.rt); S.rt = setTimeout(() => { if (S.want && S.state !== 'live') open(); }, wait);
  }
  function lost(why) { if (S.state === 'idle') return; S.state = 'error'; S.msg = why; closeAll(); emit(); scheduleRetry(); }
  function openStream(ctx, u, latency) {
    return new Promise((res, rej) => {
      const ws = new WebSocket(u); ws.binaryType = 'arraybuffer'; S.ws = ws; let ok = false;
      const t = setTimeout(() => { if (!ok) { ws.close(); rej(new Error('timed out')); } }, 5000);
      ws.onmessage = async e => {
        if (typeof e.data === 'string') {
          const m = JSON.parse(e.data);
          if (m.error) { clearTimeout(t); rej(new Error(m.error)); return; }
          if (m.rate) { const node = await ensureNode(ctx, m.rate, latency); CymAudio.attachExternal(node); ok = true; clearTimeout(t); res(); }
          return;
        }
        if (!S.node) return;
        const i16 = new Int16Array(e.data), f = new Float32Array(i16.length);
        for (let i = 0; i < i16.length; i++) f[i] = i16[i] / 32768;
        S.node.port.postMessage(f, [f.buffer]);
      };
      ws.onerror = () => { if (!ok) { clearTimeout(t); rej(new Error('blocked or refused')); } };
      ws.onclose = () => { if (ok && S.ws === ws) lost('The PC stopped sending'); };
    });
  }
  function openRtc(ctx, u) {
    return new Promise((res, rej) => {
      const ws = new WebSocket(u); S.ws = ws; let ok = false;
      const pc = new RTCPeerConnection({ iceServers: [] }); S.pc = pc;
      pc.addTransceiver('audio', { direction: 'recvonly' });
      const t = setTimeout(() => { if (!ok) { closeAll(); rej(new Error('timed out')); } }, 8000);
      pc.onicecandidate = e => { if (e.candidate && ws.readyState === 1) ws.send(JSON.stringify({ type: 'candidate', candidate: e.candidate.toJSON() })); };
      pc.ontrack = e => {
        // Chromium only routes a remote WebRTC stream into Web Audio while a (muted) media element also plays it
        if (!S.el) { S.el = new Audio(); S.el.muted = true; }
        S.el.srcObject = e.streams[0] || new MediaStream([e.track]); S.el.play().catch(() => {});
        const src = ctx.createMediaStreamSource(S.el.srcObject); CymAudio.attachExternal(src);
        ok = true; clearTimeout(t); res();
      };
      pc.onconnectionstatechange = () => { if (ok && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) lost('The WebRTC link dropped'); };
      ws.onopen = async () => { const off = await pc.createOffer(); await pc.setLocalDescription(off); ws.send(JSON.stringify({ type: 'offer', sdp: off.sdp })); };
      ws.onmessage = async e => {
        const m = JSON.parse(e.data);
        if (m.error) { clearTimeout(t); rej(new Error(m.error)); return; }
        if (m.type === 'answer') {
          // ask the decoder for stereo: add stereo=1 to the Opus line of the PC's answer
          const sdp = m.sdp.replace(/a=fmtp:(\d+) ([^\r\n]*)/g, (all, pt, p) => /opus/i.test(m.sdp.match(new RegExp('a=rtpmap:' + pt + ' ([^\\r\\n]*)'))?.[1] || '') && !/stereo=1/.test(p) ? `a=fmtp:${pt} ${p};stereo=1;sprop-stereo=1` : all);
          await pc.setRemoteDescription({ type: 'answer', sdp });
        } else if (m.type === 'candidate' && m.candidate) { try { await pc.addIceCandidate(m.candidate); } catch {} }
      };
      ws.onerror = () => { if (!ok) { clearTimeout(t); rej(new Error('blocked or refused')); } };
      ws.onclose = () => { if (!ok) { clearTimeout(t); rej(new Error('closed during setup')); } };
    });
  }
  function update(o) { if (S.want) Object.assign(S.want, o); }
  function disconnect() { S.want = null; attempt++; clearTimeout(S.rt); closeAll(); CymAudio.attachExternal(null); S.state = 'idle'; S.msg = ''; emit(); }
  return { test, connect, disconnect, update, S, on: f => listeners.add(f), PLAIN, SECURE, url };
})();
