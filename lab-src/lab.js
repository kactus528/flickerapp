// ================= Cymatic Laboratory: controller =================
const CymLab = (() => {
  const { M, Q } = CymGL, TAU = Math.PI * 2;
  // ---------- settings (a preset is a complete copy of this) ----------
  const DEF = {
    env: 'liquid',
    liquid: { fluid: 'water', rho: 1000, sigma: 72, nu: 1, gravity: 9.81, depth: 4, size: 90, shape: 'circle', sides: 7, accel: 1.5, diss: 0.6, wall: 0.03, nl: 0.8, scale: 0.25 },
    plate: { material: 'steel', thick: 1, size: 240, shape: 'square', sides: 5, q: 60, grains: 16384, grain: 1, scale: 1, beatKick: 0 },
    volume: { shape: 'sphere', size: 0.5, sound: 343, q: 30, srcAt: 'off', vis: 'particles', qty: 'intensity', count: 16384, iso: 0.35, scale: 1, pull: 4, jit: 0.08 },
    couple: { mode: 'dominant', strength: 1, maxN: 6, mapLo: 80, mapHi: 1000, simLo: 12, simHi: 90, squeeze: false },
    audio: { source: 'gen', pitch: 200, beat: 0, gmode: 'single', wave: 'sine', vol: 35, sens: 1, gateDb: -72, lo: 40, hi: 5000, smooth: 0.6, taps: true, tapStrength: 1, bridgeAddr: '', bridgeCode: '', bridgeRoute: 'auto', bridgeTransport: 'stream', bridgeLatency: 80, bridgeVisOnly: false, bridgeVol: 0.9 },
    look: { mat: 0, tint: '#8fd3ff', tint2: '#ff8a5c', alpha: 1, refl: 1, emis: 1, glow: 0.4, bg: 'night', lightAz: 35, lightEl: 50, qty: 0, contours: false, height: 1, sand: '#f2e6c8', grain: 1, react: false, dyn: 0 },
    view: { mag: 1, yaw: 0.7, pitch: 0.62, speed: 1, spin: 0 },
    illum: { mode: 'continuous', phase: 0, drift: 15, pat: 1, patAmt: 0.5 },
    flick: { on: false, hz: 8, duty: 0.5, intensity: 0.35, phase: 0, target: 'scene' },
    med: { sweep: 'off', lo: 160, hi: 320, period: 90, trans: 6, breath: false, mins: 15 },
    rd: { pattern: 'coral', speed: 20, mod: 1, seeds: true },
    fluid: { palette: 'psychedelic', force: 1, ink: 1, swirl: 1, fade: 0.35 },
    kal: { src: 'fluid', n: 8, mirror: true, rec: false, zoom: 0, rot: 0 },
    scope: { delay: 2.5, trail: 36, gain: 1, stereo: true, width: 2.5 },
    swarm: { mode: 'field', count: 16384, speed: 1, k1: 1, k2: 1, k3: 1 },
    attr: { system: 'lorenz', count: 16384, speed: 1, mod: 1 },
    opart: { style: 'rays', grow: 0.3, fork: 0.3, cycle: true, hold: 4,
      nerve: { breathBeats: 8, kick: { on: true, amt: 1, spd: 1 }, sub: { on: true, amt: 1, spd: 1 }, snare: { on: true, amt: 1, spd: 1 }, hats: { on: true, amt: 1, spd: 1 },
        melody: { on: true, amt: 1, spd: 1 }, currents: { on: true, amt: 1, spd: 1 }, spokes: { on: true, amt: 1, spd: 1 }, breath: { on: true, amt: 1, spd: 1 }, phrase: { on: true, amt: 1, spd: 1 } }, spokes: 96, mode: 'day', split: 0.8, contrast: 0.85, speed: 0.4, react: 1, twist: 0, warp: 1, pulse: 1, thin: 0.5 },
    plasma: { count: 24, palette: 'classic', wander: 1, crackle: 1, thick: 1, beat: 1, glass: 1, branches: true },
    smoke: { present: 'sculpture', scale: 1.6, quality: 'auto', freeze: false, adv: false,
      speed: 1, buoy: 0.6, weight: 0.25, grav: 1, gdir: 'down', ambT: 0, smokeT: 1, cool: 0.35, visc: 0.04, diff: 0.01, vort: 0.35, turb: 0.15, turbScale: 1, drag: 0.08, persist: 10, open: true, mac: true,
      wind: 0.02, windDir: 30, currents: 3, curStr: 1, convection: 0.4, dens: 1, ambient: 0.05, ambScale: 3,
      em: [{ on: true, type: 'point', x: 0.5, y: 0.07, z: 0.5, dir: 'up', speed: 0.15, size: 0.042, len: 0.28, rate: 2, heat: 4, move: 0.1 }, { on: false, type: 'point', x: 0.22, y: 0.25, z: 0.4, dir: 'side', speed: 0.18, size: 0.045, len: 0.2, rate: 0.6, heat: 0.6, move: 0.25 }],
      lights: [{ on: true, type: 'shaft', x: -1.6, y: 1.4, z: -0.3, aim: true, yaw: 79, pitch: -40, w: 0.55, h: 0.8, angle: 18, len: 4, inten: 1.2, hue: 38, sat: 0.45, soft: 0.05, aniso: 0.55, period: 0.3 }, { on: false, type: 'shaft', x: 1.6, y: 1.2, z: 0.4, aim: true, yaw: 79, pitch: -40, w: 0.55, h: 0.8, angle: 18, len: 4, inten: 0.9, hue: 210, sat: 0.45, soft: 0.05, aniso: 0.55, period: 0.3 }, { on: false, type: 'cone', x: 0, y: 1.8, z: 1.2, aim: true, yaw: 79, pitch: -40, w: 0.55, h: 0.8, angle: 16, len: 4, inten: 1.0, hue: 300, sat: 0.45, soft: 0.05, aniso: 0.55, period: 0.3 }, { on: false, type: 'spot', x: -1.4, y: 0.2, z: 1.4, aim: true, yaw: 79, pitch: -40, w: 0.35, h: 0.8, angle: 18, len: 4, inten: 0.8, hue: 170, sat: 0.45, soft: 0.05, aniso: 0.55, period: 0.3 }],
      amb: 0.03, shadow: 0.85, scat: 7, abs: 1.5, expo: 2.8, detail: 0.35,
      mem: { on: false, planes: 1, thick: 0.035, orient: 'vertical', rot: 0.015, sweep: 0.6, sync: 'phrase', audio: 0.4, inten: 1.4, hue: 200 },
      col: { pal: true, sep: 0.33, spread: 0.25, flow: 0.02, sync: false, harmony: 0.5 },
      mus: { on: true, resp: 1, sub: 1, bassline: 1, kick: 1, snare: 1, mid: 1, melody: 1, treble: 1, harmony: 1, energy: 1, stereo: 1, structure: 1 },
      mods: [], locks: { physics: false, light: false, color: false, emit: false }, edit: 0, editE: 0 },
    odyssey: { count: 16384, travel: 0, musicTravel: false, change: 'music', every: 40, scale: 1, cohesion: 1, turb: 1, shock: 1, orbit: 0.35, dust: true, size: 1, palette: 'psychedelic',
      kinds: { temple: true, garden: true, leviathan: true, arch: true, well: true, forest: true } },
    vector: { palette: 'psychedelic', travel: 0, musicTravel: false, spin: 0, grid: true, wall: true, ribbons: true, shapes: true, tunnel: true },
    perf: { res: 256, quality: 'auto', diag: false },
    chroma: CymChroma.DEF(),
    optic: CymOptDefs.DEF(),
    sig: { gain: 0, floor: -200, range: 40, curve: 1, att: 15, rel: 220, min: 0, max: 1, sens: 1, norm: true },
    clock: { mode: 'auto', bpm: 120, mult: 1, nudge: 0 },
    sync: { on: true, offset: 0 },
    mind: { on: true, learn: true, expr: 0.7, restraint: 0.5, ahead: 140, maps: { envelopes: 1, echo: 1, tension: 1, contour: 1, pads: 1, still: 0.6, call: 1, motif: 1, scene: 1 } },
    spark: { on: false, assign: 'random', range: 30, gain: 1 }
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const VIS_ENVS = ['rd', 'fluid', 'kal', 'scope', 'swarm', 'attr', 'vector', 'odyssey', 'plasma', 'opart', 'optic', 'smoke'], WIN_ENVS = ['rd', 'fluid', 'kal', 'opart'];
  const ENV_NAMES = { liquid: 'Liquid', volume: 'Volume', plate: 'Chladni plate', rd: 'Living Geometry', fluid: 'Liquid Light', kal: 'Kaleidoscope', scope: 'Oscilloscope', swarm: 'Particles', attr: 'Strange Attractor', vector: 'Vector Dreamscape', odyssey: 'Particle Odyssey', plasma: 'Plasma Ball', opart: 'Op-Art Pulse', optic: 'Optical art', smoke: 'Luminous Currents' };
  const isVis = () => VIS_ENVS.includes(L.env);
  const merge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; } return a; };
  const L = merge(clone(DEF), store.get('gf-cym-last') || {});
  // the PC connection is kept on its own, so presets and resets never forget it
  const SYNCABLE = () => L.audio.source === 'file' || L.audio.source === 'bridge';
  const MIND = () => SYNCABLE() && L.sync.on && L.mind.on;
  const BR_KEYS = ['bridgeAddr', 'bridgeCode', 'bridgeRoute', 'bridgeTransport', 'bridgeLatency', 'bridgeVisOnly', 'bridgeVol'];
  const brKeep = () => Object.fromEntries(BR_KEYS.map(k => [k, L.audio[k]]));
  Object.assign(L.audio, Object.fromEntries(Object.entries(store.get('gf-bridge') || {}).filter(([k, v]) => BR_KEYS.includes(k) && v !== undefined && v !== '')));
  if (!store.get('gf-cym-last')) { L.audio.pitch = state.pitch || 200; L.audio.vol = state.toneVol ?? 35; L.audio.gmode = state.bin ? 'bin' : state.mono ? 'mono' : state.iso ? 'iso' : 'single'; if (L.audio.gmode !== 'single' && L.audio.gmode !== 'iso') L.audio.beat = Math.min(40, state.hz || 10); }

  // ---------- presets: parameters only, never canned pictures ----------
  // Music presets share their sound settings: band coupling, song source, beat ripples.
  const M_LIQ = (lo, hi, tap) => ({ audio: { source: 'file', smooth: 0.3, taps: true, tapStrength: tap ?? 2.2 }, couple: { mode: 'bands', squeeze: true, mapLo: 35, mapHi: 4000, simLo: lo, simHi: hi, strength: 1.3 } });
  const M_PLATE = (lo, hi) => ({ audio: { source: 'file', smooth: 0.3, taps: true }, couple: { mode: 'bands', squeeze: true, mapLo: 35, mapHi: 4000, simLo: lo, simHi: hi, strength: 1.2 } });
  const M_VIS = () => ({ audio: { source: 'file', smooth: 0.3, taps: true } });
  const M_BAND = () => ({ audio: { source: 'file', smooth: 0.3, taps: true }, couple: { mode: 'bands', squeeze: false, strength: 1.2 } });
  const PRESETS = [
    // ---- Music: made for songs (choose one under Sound source). Each tunes one medium to react to a full mix. ----
    { group: 'music', name: 'Music Pool', note: 'A glowing pool. Bass swells, the melody draws fine rings, every beat ripples the surface and the glow follows the song.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 120, depth: 5, shape: 'circle', accel: 1.6, wall: 0.35, nl: 0.5, diss: 1.5 }, ...M_LIQ(14, 120),
        look: { mat: 3, tint: '#3dffcf', glow: 0.5, emis: 1.0, react: true, dyn: 0.4, bg: 'void', height: 1.1 }, illum: { mode: 'local' }, view: { pitch: 0.6, spin: 0.06 } } },
    { group: 'music', name: 'Mercury Bass', note: 'A wide square pool of mercury tuned low: the bass rolls heavy chrome waves and beats crack across them.',
      cfg: { env: 'liquid', liquid: { fluid: 'mercury', size: 160, depth: 6, shape: 'square', accel: 1.4, wall: 0.3, nl: 0.6, diss: 1.2 }, ...M_LIQ(10, 80, 3),
        look: { mat: 1, bg: 'dawn', dyn: 0.6, height: 1.5 }, view: { pitch: 0.45, spin: 0.04 } } },
    { group: 'music', name: 'Liquid Gold Rings', note: 'A hexagonal dish of gold. Strong wall waves turn every note into rings racing inward.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 110, depth: 4, shape: 'hexagon', accel: 1.5, wall: 0.6, nl: 0.4, diss: 1.6 }, ...M_LIQ(16, 140),
        look: { mat: 4, bg: 'night', dyn: 0.5, height: 1.2 }, view: { pitch: 0.7, spin: 0.05 } } },
    { group: 'music', name: 'Neon Contours', note: 'Seen from above, glowing lines of equal height redraw themselves with every note, in colors that follow the song.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 140, depth: 5, shape: 'circle', accel: 1.6, wall: 0.4, nl: 0.5, diss: 1.4 }, ...M_LIQ(14, 130),
        look: { mat: 5, tint: '#ff5ad8', glow: 0.6, react: true, dyn: 0.5, bg: 'void', height: 1.0 }, view: { pitch: 1.3, spin: 0.03 } } },
    { group: 'music', name: 'Frozen Groove', note: 'Crystal waves held still by strobe sampling, crawling slowly forward while the music reshapes them. No flashing.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 100, depth: 4, shape: 'hexagon', accel: 1.7, wall: 0.35, nl: 0.6, diss: 1.2 }, ...M_LIQ(16, 120),
        look: { mat: 6, tint: '#b8e2ff', bg: 'night', dyn: 0.4 }, illum: { mode: 'drift', drift: 25 }, view: { pitch: 0.65, spin: 0.04 } } },
    { group: 'music', name: 'Sand Dancer', note: 'A steel plate played by the song at its own pitches. Sand races to the still lines of each note and jumps on every beat.',
      cfg: { env: 'plate', plate: { material: 'steel', size: 300, thick: 1, shape: 'square', q: 20, beatKick: 2, scale: 1 }, ...M_PLATE(80, 700),
        look: { mat: 9, bg: 'night', sand: '#ffe6a8' }, view: { pitch: 1.1, spin: 0.04 } } },
    { group: 'music', name: 'Drum Skin', note: 'A thin round aluminum sheet, quick to answer. Glowing grains bounce hard on the kick and settle between hits.',
      cfg: { env: 'plate', plate: { material: 'aluminum', size: 400, thick: 0.6, shape: 'circle', q: 15, beatKick: 3, scale: 1 }, ...M_PLATE(60, 500),
        look: { mat: 3, bg: 'void', sand: '#9ef0ff', glow: 0.7 }, view: { pitch: 1.0, spin: 0.05 } } },
    { group: 'music', name: 'Resonant Sphere', note: 'A sphere of air a little over two metres across, sized so bass and melody both land on its resonances. Particles chase the still places.',
      cfg: { env: 'volume', volume: { shape: 'sphere', size: 1.2, vis: 'particles', count: 16384, q: 25, scale: 0.5, pull: 2.5, jit: 0.17 }, ...M_BAND(),
        look: { tint: '#7fe8ff', glow: 0.7, bg: 'void' }, view: { spin: 0.05 } } },
    { group: 'music', name: 'Sound Cathedral', note: 'A two-metre cube. Translucent walls mark where the music is loudest and rebuild with every chord.',
      cfg: { env: 'volume', volume: { shape: 'cube', size: 1.0, vis: 'iso', qty: 'intensity', iso: 0.55, q: 20, scale: 0.35 }, ...M_BAND(),
        look: { tint: '#ffcf6b', tint2: '#6bc6ff', alpha: 0.8, bg: 'night' }, view: { spin: 0.04, pitch: 0.4 } } },
    { group: 'music', name: 'Pillar of Sound', note: 'A cylinder of air two metres tall. Rings of light stack and shift as the song moves through its modes.',
      cfg: { env: 'volume', volume: { shape: 'cylinder', size: 1.0, vis: 'particles', count: 16384, q: 25, scale: 0.5, pull: 2.5, jit: 0.17 }, ...M_BAND(),
        look: { tint: '#ffb86b', glow: 0.6, bg: 'void' }, view: { spin: 0.05, pitch: 0.35 } } },
    { group: 'music', name: 'Open Sky', note: 'No walls at all: standing waves from the song hang in open space as colored glow.',
      cfg: { env: 'volume', volume: { shape: 'free', size: 3, vis: 'fog', qty: 'intensity', q: 25, scale: 1 }, ...M_BAND(),
        look: { tint: '#b48cff', tint2: '#3dd6ff', glow: 0.5, bg: 'void' }, view: { spin: 0.03, pitch: 0.3 } } },
    { group: 'music', name: 'Alien Culture', note: 'A living culture grows coral-like cells. Bass feeds it, highs dissolve it, beats seed new colonies.',
      cfg: { env: 'rd', rd: { pattern: 'coral', speed: 22, mod: 1, seeds: true }, ...M_VIS(), look: { tint: '#2de0b0', tint2: '#f3ff9a', glow: 0.4, react: true, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Mitosis', note: 'Cells divide and divide again in time with the bass, and dissolve on bright, busy passages.',
      cfg: { env: 'rd', rd: { pattern: 'mitosis', speed: 22, mod: 0.8, seeds: true }, ...M_VIS(), look: { tint: '#ff5fa8', tint2: '#fff0f7', glow: 0.5, react: false, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Liquid Light Show', note: 'Four colored inks, one per band, poured from four sides and swirled by the music, like a 1960s overhead projector show.',
      cfg: { env: 'fluid', fluid: { palette: 'psychedelic', force: 1, ink: 1, swirl: 1, fade: 0.35 }, ...M_VIS(), look: { glow: 0.4, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Ink Bloom', note: 'Deep blue and violet inks that linger and curl slowly into each other.',
      cfg: { env: 'fluid', fluid: { palette: 'ink', force: 0.7, ink: 1.2, swirl: 1.8, fade: 0.12 }, ...M_VIS(), look: { glow: 0.3, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Kaleidoscope', note: 'The liquid light show seen through eight mirrored segments.',
      cfg: { env: 'kal', kal: { src: 'fluid', n: 8, mirror: true, rec: false, zoom: 0, rot: 0 }, fluid: { palette: 'psychedelic', force: 1.1, ink: 1.1, swirl: 1.2, fade: 0.3 }, ...M_VIS(), look: { glow: 0.4, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Living Mandala', note: 'A growing cell culture mirrored six ways and nested inside itself.',
      cfg: { env: 'kal', kal: { src: 'rd', n: 6, mirror: true, rec: true, zoom: 0, rot: 0 }, rd: { pattern: 'coral', speed: 22, mod: 1, seeds: true }, ...M_VIS(), look: { tint: '#9b7bff', tint2: '#ffe9a8', glow: 0.5, react: true, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Phosphor Mandala', note: 'The waveform traced on a glowing phosphor screen, mirrored ten ways.',
      cfg: { env: 'kal', kal: { src: 'scope', n: 10, mirror: true, rec: false, zoom: 0, rot: 0 }, scope: { delay: 2.5, trail: 30, gain: 1, stereo: true, width: 2.5 }, ...M_VIS(), look: { tint: '#57f2ff', tint2: '#ff4fd8', glow: 0.5, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Hyperdimensional Scope', note: 'The sound wave itself as a glowing 3D sculpture, leaving trails as it changes. Grab it and look inside.',
      cfg: { env: 'scope', scope: { delay: 2.5, trail: 36, gain: 1, stereo: true, width: 2.5 }, ...M_VIS(), look: { tint: '#57f2ff', tint2: '#ff4fd8', glow: 0.6, bg: 'void' }, view: { yaw: 0.5, pitch: 0.3 } } },
    { group: 'music', name: 'Magnetic Universe', note: 'Thousands of particles in invisible fields: the bass pulls, the mids spin opposite vortices, the highs push and stir.',
      cfg: { env: 'swarm', swarm: { mode: 'field', count: 24576, speed: 1, k1: 1, k2: 1, k3: 1 }, ...M_VIS(), look: { tint: '#8fd6ff', tint2: '#ff3df2', glow: 0.5, bg: 'void' }, view: { yaw: 0.4, pitch: 0.25 } } },
    { group: 'music', name: 'Swarm', note: 'A living flock. The bass draws it into one body, the highs scatter it, the mids turn it, every beat bursts it apart.',
      cfg: { env: 'swarm', swarm: { mode: 'flock', count: 16384, speed: 1, k1: 1, k2: 1, k3: 1 }, ...M_VIS(), look: { tint: '#ffd36b', tint2: '#ff5e3a', glow: 0.5, bg: 'night' }, view: { yaw: 0.4, pitch: 0.25 } } },
    { group: 'music', name: 'Lorenz Dance', note: 'The Lorenz butterfly. The bass pushes it back and forth across the edge of chaos.',
      cfg: { env: 'attr', attr: { system: 'lorenz', count: 24576, speed: 1, mod: 1 }, ...M_VIS(), look: { tint: '#7cf3ff', tint2: '#ff4fa8', glow: 0.5, bg: 'void' }, view: { yaw: 0.3, pitch: 0.2 } } },
    { group: 'music', name: 'Aizawa Bloom', note: 'A glowing seed-pod shape that opens and tightens with the bass.',
      cfg: { env: 'attr', attr: { system: 'aizawa', count: 24576, speed: 1, mod: 1 }, ...M_VIS(), look: { tint: '#c8ff7a', tint2: '#3d7bff', glow: 0.5, bg: 'void' }, view: { yaw: 0.3, pitch: 0.2 } } },
    { group: 'music', name: 'Thomas Lattice', note: 'A cyclically symmetric attractor: loud bass tips it into chaos, quiet passages fold it into orbits.',
      cfg: { env: 'attr', attr: { system: 'thomas', count: 24576, speed: 1, mod: 1 }, ...M_VIS(), look: { tint: '#ffb36b', tint2: '#8f6bff', glow: 0.5, bg: 'void' }, view: { yaw: 0.3, pitch: 0.2 } } },
    { group: 'music', name: 'Vector Dreamscape', note: 'Neon ribbons, a spectrum wall, pulsing wire shapes and a hexagon tunnel around you. You stay still unless you turn on travel.',
      cfg: { env: 'vector', vector: { palette: 'psychedelic', travel: 0 }, ...M_VIS(), look: { glow: 0.4, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Vector Flight', note: 'The dreamscape with travel on: you drift into the tunnel, faster when the music is loud. Left stick sets the speed; pull it back to stop.',
      cfg: { env: 'vector', vector: { palette: 'sunset', travel: 0.5, musicTravel: true }, ...M_VIS(), look: { glow: 0.4, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Op-Art Pulse', note: 'A starburst of thin rays with split-color fringes. Bass sends pulses rippling outward through it, beats flare the colors apart, mids twist the rays, treble sharpens them. Nothing rotates.',
      cfg: { env: 'opart', opart: { mode: 'day' }, ...M_VIS(), look: { glow: 0.2, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Nervous System', note: 'Branching straight lines as a living nervous system. Kicks send waves out along every branch, sub-bass bends it like a spring, snares ripple through it, hi-hats shimmer, the melody drifts color outward, and each band sends its own colored current. The left and right channels play the two halves; the branching grows more intricate in intense sections and the center breathes over 8 beats.',
      cfg: { env: 'opart', opart: { style: 'nerve', mode: 'night', spokes: 8, split: 0.5, contrast: 1, thin: 0.45, fork: 0.3 }, ...M_VIS(), look: { glow: 0.2, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Op-Art Mitosis', note: 'Straight lines grow outward from the center, splitting into two again and again until they fill the circle, then fade and grow again; louder music grows them faster. Bass thickens the lines, beats flare the color fringes and push the growth.',
      cfg: { env: 'opart', opart: { style: 'mitosis', mode: 'day', spokes: 8, split: 1.4, contrast: 0.9, thin: 0.5 }, ...M_VIS(), look: { glow: 0.2, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Plasma Ball', note: 'A glass sphere of crawling lightning. Each filament answers to its own slice of the spectrum, the bass swells the core, beats fork new lightning. In VR, bring a controller to the glass and the filaments reach for it.',
      cfg: { env: 'plasma', plasma: { palette: 'classic' }, ...M_VIS(), look: { glow: 0.5, bg: 'void' }, view: { yaw: 0, pitch: 0.12 } } },
    { group: 'music', name: 'Particle Odyssey', note: 'Enormous structures (temples, gardens, leviathans, impossible architecture, gravity wells, crystal forests) built from particles by the music and torn down when it changes. You stay still; the structures come to you.',
      cfg: { env: 'odyssey', odyssey: { travel: 0, palette: 'psychedelic' }, ...M_VIS(), look: { glow: 0.45, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    { group: 'music', name: 'Odyssey Flight', note: 'The odyssey as a journey: you drift forward through each structure, faster when the music is loud, and the next one gathers ahead. Left stick sets the speed; pull it back to stop.',
      cfg: { env: 'odyssey', odyssey: { travel: 0.7, musicTravel: true, palette: 'sunset' }, ...M_VIS(), look: { glow: 0.45, bg: 'void' }, view: { yaw: 0, pitch: 0 } } },
    // ---- Explore: single tones and physics showcases ----
    { group: 'explore', name: 'Liquid Mandala', note: 'Water in a round dish shaken at 60 Hz: Faraday waves settle into a ring-bound mandala.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 90, depth: 4, shape: 'circle', accel: 1.6, wall: 0.08, nl: 0.7, scale: 0.25 }, audio: { source: 'gen', pitch: 240, gmode: 'single' }, look: { mat: 0, bg: 'night', tint: '#8fd3ff' }, illum: { mode: 'continuous' }, view: { mag: 1 } } },
    { group: 'explore', name: 'Harmonic Cathedral', note: 'A one-metre cube of air. The tone walks slowly through just-intonation steps and the standing-wave architecture rebuilds itself at each one.',
      cfg: { env: 'volume', volume: { shape: 'cube', size: 0.6, vis: 'iso', iso: 0.35, q: 25 }, audio: { source: 'gen', pitch: 140, gmode: 'single' }, couple: { mode: 'polyphonic' }, look: { tint: '#ffcf6b', tint2: '#6bc6ff', alpha: 0.8, bg: 'night' }, med: { sweep: 'harmonic', lo: 140, period: 140, trans: 8 } } },
    { group: 'explore', name: 'Mercury Ocean', note: 'A wide hexagonal pool of mercury at low frequency, magnified so the waves read as an ocean.',
      cfg: { env: 'liquid', liquid: { fluid: 'mercury', size: 220, depth: 6, shape: 'hexagon', accel: 1.2, scale: 0.25 }, audio: { source: 'gen', pitch: 96 }, look: { mat: 1, bg: 'dawn', height: 1.6 }, view: { mag: 5, pitch: 0.28 } } },
    { group: 'explore', name: 'First Resonance', note: 'A sphere of air half a metre across, driven at its first resonance. Glowing particles gather on the pressure nodes.',
      cfg: { env: 'volume', volume: { shape: 'sphere', size: 0.5, vis: 'particles', q: 40 }, audio: { source: 'gen', pitch: 227.3 }, couple: { mode: 'dominant' }, look: { tint: '#7fe8ff', glow: 0.6, bg: 'void' } } },
    { group: 'explore', name: 'Interfering Fifths', note: 'Two tones a fifth apart (200 and 300 Hz) shake a square dish at once. Their patterns interfere instead of taking turns.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 110, shape: 'square', accel: 1.8, scale: 0.25 }, audio: { source: 'gen', pitch: 200, beat: 100, gmode: 'mono' }, couple: { mode: 'polyphonic' }, look: { mat: 8, qty: 0, contours: true, bg: 'lab' } } },
    { group: 'explore', name: 'Bioluminescent Waters', note: 'A dark pool that glows where the water moves fastest. The tone glides slowly; breathe with the light.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 150, depth: 5, shape: 'circle', accel: 1.4, scale: 0.25 }, audio: { source: 'gen', pitch: 180 }, look: { mat: 3, tint: '#3dffcf', glow: 0.8, bg: 'void' }, med: { sweep: 'glide', lo: 150, hi: 260, period: 120, breath: true } } },
    { group: 'explore', name: 'Microscopic Universe', note: 'Fine capillary ripples on a small dish, magnified forty times and slowed: the surface becomes a landscape.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 40, depth: 3, shape: 'circle', accel: 1.8, scale: 0.4 }, audio: { source: 'gen', pitch: 260 }, look: { mat: 2, height: 1.4, bg: 'night' }, view: { mag: 40, pitch: 0.35, speed: 0.25 } } },
    { group: 'explore', name: 'Voice of Geometry', note: 'Hum, sing or speak: your voice\'s strongest frequency shakes the dish. Hold a note steady and watch it settle.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 90, shape: 'circle', accel: 1.6, scale: 0.3 }, audio: { source: 'mic' }, couple: { mode: 'dominant' }, look: { mat: 5, tint: '#ff9be8', glow: 0.7, bg: 'void' } } },
    { group: 'explore', name: 'Frozen Waves', note: 'Strobe sampling at one phase of the drive freezes the moving waves in place. Slide the phase drift to make them crawl or run backward.',
      cfg: { env: 'liquid', liquid: { fluid: 'water', size: 100, shape: 'hexagon', accel: 1.7, scale: 0.25 }, audio: { source: 'gen', pitch: 220 }, look: { mat: 6, tint: '#b8e2ff', bg: 'night' }, illum: { mode: 'strobe', drift: 0 } } },
    { group: 'explore', name: 'Chladni Sand', note: 'A steel plate driven from its center. Sand bounces off the moving parts and collects on the lines that stay still.',
      cfg: { env: 'plate', plate: { material: 'steel', size: 240, thick: 1, shape: 'square', q: 60 }, audio: { source: 'gen', pitch: 520 }, look: { mat: 9, bg: 'lab' } } }
  ];
  // the optical-art visuals' presets join the music presets: flicker stays off, the music drives the art

  // ---------- Luminous Currents: factory presets ----------
  const SM = (o) => ({ env: 'smoke', ...M_VIS(), look: { glow: 0, bg: 'void' }, view: { yaw: 0, pitch: 0.1 }, smoke: o.smoke, ...(o.chroma ? { chroma: o.chroma } : {}) });
  const SL = (k) => Object.assign({ on: true, type: 'shaft', x: -1.6, y: 1.4, z: -0.3, aim: true, yaw: 79, pitch: -40, w: 0.55, h: 0.8, angle: 18, len: 4, inten: 1.2, hue: 38, sat: 0.45, soft: 0.05, aniso: 0.55, period: 0.3 }, k);
  const OFF = SL({ on: false });
  PRESETS.push(
    { group: 'music', name: 'Afternoon Sun', note: 'One warm shaft of sunlight through dark air, smoke drifting up through it. Natural buoyancy, a little turbulence; the music only nudges the currents.',
      cfg: SM({ smoke: { lights: [SL({}), OFF, OFF, OFF], ambient: 0.05, turb: 0.12, vort: 0.35, mus: { resp: 0.5 }, expo: 2.8, scat: 7 } }) },
    { group: 'music', name: 'Cathedral of Light', note: 'Great shafts of warm and cool light crossing in a smoke-filled space you stand inside. Slow convection, broad currents moved by the music.',
      cfg: SM({ smoke: { present: 'room', speed: 0.7, ambient: 0.6, convection: 0.7, curStr: 1.2, currents: 3, turb: 0.1, expo: 1.2,
        lights: [SL({ x: -1.7, y: 1.7, z: -0.9, w: 0.5, h: 1.1, hue: 40, inten: 1.3 }), SL({ x: 1.7, y: 1.6, z: -0.4, w: 0.45, h: 1.0, hue: 210, sat: 0.35, inten: 1.0 }), SL({ x: 0.3, y: 1.9, z: 1.6, w: 0.4, h: 0.9, hue: 32, inten: 1.1 }), OFF], mus: { resp: 0.8 } } }) },
    { group: 'music', name: 'Chromatic Nebula', note: 'Colored lights crossing through tangled, interacting currents; the palette drifts and each beam carries its own part of it.',
      cfg: SM({ chroma: { on: true, pal: 'aurora' }, smoke: { currents: 5, curStr: 1.4, turb: 0.35, vort: 0.55, ambient: 0.5, expo: 1.3,
        lights: [SL({ type: 'cone', x: -1.5, y: 1.3, z: -0.8, angle: 14 }), SL({ type: 'cone', x: 1.5, y: 1.1, z: -0.6, angle: 14 }), SL({ type: 'spot', x: 0, y: -1.7, z: 0.9, w: 0.4 }), SL({ type: 'shaft', x: 0.2, y: 1.8, z: 1.4, w: 0.35, h: 0.6 })],
        col: { sep: 0.5, spread: 0.45, flow: 0.03 } } }) },
    { group: 'music', name: 'Light Membrane', note: 'A thin sheet of light slices through the smoke, showing its inner currents one cross-section at a time; it travels with the musical phrase.',
      cfg: SM({ smoke: { mem: { on: true, planes: 1, orient: 'vertical', sweep: 0.7, sync: 'phrase', thick: 0.04, inten: 2.2 }, ambient: 0.2, persist: 30, open: false, turb: 0.4, vort: 0.75, currents: 5, curStr: 1.3, expo: 3, lights: [OFF, OFF, OFF, OFF],
        em: [{ on: true, type: 'plane', x: 0.5, y: 0.06, z: 0.5, dir: 'up', speed: 0.2, size: 0.04, len: 0.35, rate: 1.6, heat: 3, move: 0.2 }, { on: true, type: 'point', x: 0.12, y: 0.35, z: 0.5, dir: 'side', speed: 0.3, size: 0.05, len: 0.2, rate: 1.2, heat: 0.5, move: 0.3 }], scat: 5, abs: 0.15, shadow: 0.35 } }) },
    { group: 'music', name: 'Zero Gravity', note: 'Smoke hanging in air with almost no weight: no rising or falling, only currents and turbulence carrying it.',
      cfg: SM({ smoke: { grav: 0.05, buoy: 0.05, currents: 4, curStr: 1.3, turb: 0.3, vort: 0.45, ambient: 0.45,
        em: [{ on: true, type: 'sphere', x: 0.5, y: 0.5, z: 0.5, dir: 'center', speed: 0.05, size: 0.04, len: 0.12, rate: 0.6, heat: 0, move: 0.3 }, { on: false, type: 'point', x: 0.2, y: 0.3, z: 0.4, dir: 'side', speed: 0.18, size: 0.045, len: 0.2, rate: 0.6, heat: 0.6, move: 0.25 }],
        lights: [SL({ type: 'broad', x: -1.2, y: 1.2, z: -1.2, inten: 0.8, hue: 200, sat: 0.2 }), SL({ type: 'spot', x: 1.6, y: 0.4, z: 0.6, w: 0.5, hue: 30, inten: 1.0 }), OFF, OFF] } }) },
    { group: 'music', name: 'Deep Psydub', note: 'Dense, slowly turning smoke in deep blue, purple, turquoise and amber light. Basslines move the great currents; melody and drums move the small ones.',
      cfg: SM({ chroma: { on: true, pal: 'psydub' }, smoke: { speed: 0.6, ambient: 0.8, dens: 1.3, currents: 4, curStr: 1.2, turb: 0.18, vort: 0.35, persist: 40, expo: 1.3,
        lights: [SL({ type: 'shaft', x: -1.6, y: 1.5, z: -0.6, w: 0.6, h: 0.9 }), SL({ type: 'cone', x: 1.5, y: 1.2, z: 0.4, angle: 20 }), SL({ type: 'spot', x: 0, y: -1.6, z: 1.2, w: 0.45 }), OFF],
        col: { sep: 0.4, spread: 0.3, flow: 0.012 }, mus: { resp: 1, sub: 1.3, bassline: 1.5, mid: 0.8, treble: 0.6, kick: 0.8 } } }) },
    { group: 'music', name: 'Stillness', note: 'Almost no forces: smoke settles and spreads in a soft light, barely touched by the music. For meditation and quiet watching.',
      cfg: SM({ smoke: { speed: 0.6, wind: 0.005, currents: 1, curStr: 0.3, turb: 0.04, vort: 0.15, ambient: 0.45, persist: 60, mus: { resp: 0.15 },
        em: [{ on: true, type: 'point', x: 0.5, y: 0.1, z: 0.5, dir: 'up', speed: 0.05, size: 0.04, len: 0.2, rate: 0.35, heat: 0.7, move: 0.05 }, { on: false, type: 'point', x: 0.2, y: 0.3, z: 0.4, dir: 'side', speed: 0.18, size: 0.045, len: 0.2, rate: 0.6, heat: 0.6, move: 0.25 }],
        lights: [SL({ type: 'spot', x: -1.2, y: 1.6, z: -0.4, w: 0.7, inten: 0.9, hue: 35, sat: 0.3, soft: 0.12 }), OFF, OFF, OFF] } }) });
  for (const op of CymOptLab.PRESETS) PRESETS.push({ group: 'music', name: op.name, note: op.note,
    cfg: Object.assign({}, op.cfg, M_VIS(), { look: { glow: 0.2, bg: 'void' }, view: { yaw: 0, pitch: 0 } }) });
  function applyPreset(p) {
    const keepPerf = clone(L.perf), keepFlick = { on: false };
    // Your own sound wins: while a song (or the microphone) is playing, presets change the scene and keep the audio.
    const keepAudio = L.audio.source !== 'gen' ? clone(L.audio) : null;
    const keepChroma = p.cfg.chroma ? null : clone(L.chroma);   // your colors stay unless the preset brings its own
    const keepBr = brKeep(), keepSync = clone(L.sync);
    Object.assign(L, merge(clone(DEF), clone(p.cfg)));
    Object.assign(L.audio, keepBr); L.sync = keepSync;   // your connection and timing belong to you, not the preset
    L.perf = keepPerf; L.flick.on = keepFlick.on; if (keepChroma) L.chroma = keepChroma;
    if (keepAudio) for (const k of ['source', 'sens', 'gateDb', 'lo', 'hi', 'smooth', 'taps']) L.audio[k] = keepAudio[k];
    if (p.cfg.liquid?.fluid) setFluid(p.cfg.liquid.fluid, true);
    L.preset = p.name; changed('preset');
  }
  function setFluid(f, keep) {
    const d = CymSim.LIQUIDS[f]; if (!d) return; L.liquid.fluid = f;
    L.liquid.rho = d.rho; L.liquid.sigma = d.sigma; L.liquid.nu = d.nu;
    if (!keep) changed('liquid.fluid');
  }

  // ---------- runtime ----------
  let gl = null, canvas = null, R = null, grid = null, sand = null, vparts = null, vfield = null, caps = null, err = '';
  let running = false, raf = 0, lastNow = 0, frameN = 0, stepAcc = 0;
  let xr = null, xrRef = null, xrMode = false;
  const live = { vgain: 0, slowmo: 1, steps: 0, fit: null, comps: [], modes: [], fps: 0, ftime: 0, quality: 1, gain: 1, envMax: 1, sandScale: 1,
    medStart: 0, medOn: false, phaseAt: 0, cph: [0, 0, 0, 0], tick: 0, fadeOut: 0, ended: false };
  const QUAL = [   // adaptive quality levels, best first
    { budget: 40, mesh: 256, parts: 32768, steps: 64 }, { budget: 28, mesh: 192, parts: 16384, steps: 48 },
    { budget: 20, mesh: 160, parts: 12288, steps: 36 }, { budget: 14, mesh: 128, parts: 8192, steps: 28 }, { budget: 9, mesh: 96, parts: 4096, steps: 20 }];
  let qi = 1, slowT = 0, fastT = 0;

  function initGL() {
    if (gl) return true;
    canvas = $('#cyCanvas');
    gl = canvas.getContext('webgl2', { antialias: true, xrCompatible: true, alpha: false, premultipliedAlpha: false });
    if (!gl) { err = 'This browser has no WebGL2, which the lab needs.'; return false; }
    caps = CymGL.caps(gl);
    if (!caps.f16) { err = 'This device can\'t render to float textures, which the simulations need.'; return false; }
    CymSim.fmt = caps.f32 ? 'rgba32f' : 'rgba16f';
    if (!caps.lin && CymSim.fmt === 'rgba32f') CymSim.fmt = caps.f16 ? 'rgba16f' : 'rgba32f';   // half floats filter linearly everywhere
    try { R = new CymRender.Renderer(gl); } catch (e) { err = e.message; return false; }
    return true;
  }
  const visObjs = {};
  function ensureVis() {
    const e = L.env, parts = Math.round(QUAL[qi].parts * (xrMode ? 0.75 : 1.5));
    let o = visObjs[e];
    if (e === 'swarm' || e === 'attr' || e === 'odyssey') { const want = Math.min(L[e].count, parts); if (o && Math.abs(o.count - want) > 2048) { o = null; } if (!o) o = e === 'swarm' ? new CymVis.Swarm(gl, want) : e === 'odyssey' ? new CymVis.Odyssey(gl, want) : new CymVis.Attractor(gl, want); }
    if (!o && e === 'plasma') o = new CymVis.Plasma(gl);
    if (!o && e === 'opart') o = new CymVis.OpArt(gl);
    if (!o && e === 'optic') o = new CymOptLab.Optic(gl);
    if (!o && e === 'smoke') o = new CymSmoke.Luminous(gl, L.smoke, xrMode);
    if (!o) o = e === 'rd' ? new CymVis.RD(gl, 256) : e === 'fluid' ? new CymVis.Fluid(gl, 128, 256) : e === 'kal' ? new CymVis.Kaleido(gl) : e === 'scope' ? new CymVis.Scope(gl) : new CymVis.Vector(gl);
    visObjs[e] = o; return o;
  }
  function ensureSim() {
    if (isVis()) { try { ensureVis(); } catch (er) { console.error(er); toast('This visual could not start: ' + er.message); } return; }
    if (L.env === 'liquid' || L.env === 'plate') {
      const kind = L.env === 'plate' ? 'plate' : 'liquid';
      const N = kind === 'plate' ? (live.plateN || 64) : L.perf.res;
      if (!grid || grid.N !== N || grid.kind !== kind) { grid?.dispose(); grid = new CymSim.Grid(gl, N, kind); setLinear(grid); }
      const sh = L.env === 'plate' ? L.plate : L.liquid;
      grid.setShape(sh.shape, sh.sides);
      if (L.env === 'plate') {
        const key = L.plate.shape + L.plate.sides;
        if (fineMask.key !== key) { if (fineMask.t) gl.deleteTexture(fineMask.t); fineMask.t = CymGL.tex(gl, 256, 256, 'rgba8', CymSim.maskData(256, L.plate.shape, L.plate.sides), gl.LINEAR); fineMask.key = key; }
        const want = L.plate.grains; if (!sand) sand = new CymSim.Sand(gl, want); else if (Math.abs(sand.count - want) > 1024) sand.resize(want); }
    }
    if (L.env === 'volume') { const want = Math.min(L.volume.count, QUAL[qi].parts * (xrMode ? 0.5 : 1)); if (!vparts) vparts = new CymSim.VolParticles(gl, want); else if (Math.abs(vparts.count - want) > 2048) vparts.resize(want); }
  }
  const fineMask = { t: null, key: '' };
  function setLinear(g) {   // smooth surfaces need filtered height lookups
    const lin = CymSim.fmt === 'rgba16f' || caps.lin;
    for (const r of [...g.S, g.H]) { gl.bindTexture(gl.TEXTURE_2D, r.t); const f = lin ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); }
  }

  // ---------- audio settings -> engine ----------
  function syncAudio() {
    const P = CymAudio.P, a = L.audio;
    P.sens = a.sens; P.gateDb = a.gateDb; P.lo = a.lo; P.hi = a.hi; P.smooth = a.smooth; P.genWave = a.wave;
    P.pitch = live.sweepPitch || a.pitch; P.beat = a.beat; P.gmode = a.gmode; P.vol = a.vol; P.isoHz = Math.min(40, state.hz || 10);
    CymAudio.applyFilters();
    Object.assign(CymCouple.P, L.couple);
    CymCouple.P.scale = (L[L.env] || {}).scale || 1;
  }
  async function applySource() {
    syncAudio();
    try {
      if (L.audio.source !== 'bridge') CymBridge.disconnect();
      await CymAudio.setSource(L.audio.source);
      if (L.audio.source === 'bridge') { CymAudio.setExtVolume(L.audio.bridgeVol, L.audio.bridgeVisOnly); if (L.audio.bridgeAddr) bridgeConnect(); else bridgeFind(); }
      $('#cyMicNote').textContent = L.audio.source === 'mic' ? 'Listening. The microphone is analyzed on this device only: nothing is recorded, sent or played back.' : L.audio.source === 'file' && !CymAudio.file ? 'Choose a song below to start.' : '';
    } catch (e) {
      $('#cyMicNote').textContent = 'The microphone isn\'t available: ' + (e.message || e.name) + (xrMode ? '. Allow it outside VR first.' : '');
    }
  }

  // Find the PC on the network: on request, when there's no address yet, or when the saved one stops answering.
  async function bridgeFind(why) {
    const res = $('#cyBrRes'), say = m => { if (res) res.textContent = m; if (xrMode) toastVR(m); };
    say(why || 'Looking for your PC…');
    const r = await CymBridge.find(L.audio.bridgeAddr, say);
    if (!r) { say('No PC found. Is the Flicker Audio Bridge app running on the same Wi-Fi? You can still type its address.'); return false; }
    const moved = r.host !== L.audio.bridgeAddr;
    L.audio.bridgeAddr = r.host; if (L.audio.bridgeRoute !== 'auto') L.audio.bridgeRoute = r.secure ? 'secure' : 'plain';
    const ai = $('#cyBrAddr'); if (ai) ai.value = r.host; changed('audio.bridgeAddr');
    say(`Found your PC at ${r.host}${r.info?.device ? ' (' + r.info.device + ')' : ''}`);
    if (!L.audio.bridgeCode) { const ci = $('#cyBrCode'); if (ci) ci.focus(); if (res) res.textContent += ' · now type the pairing code from the PC window (only once).'; return true; }
    if (L.audio.source === 'bridge' && (moved || CymBridge.S.state !== 'live')) bridgeConnect();
    return true;
  }
  // when the saved address stops answering, look for the PC again (once per failure streak)
  CymBridge.on(S => {
    if (S.state === 'live') live.brSearched = false;
    else if (S.state === 'error' && S.retry >= 2 && !live.brSearched && L.audio.source === 'bridge' && !/pairing code/.test(S.msg)) { live.brSearched = true; bridgeFind('Your PC isn\'t answering at ' + L.audio.bridgeAddr + '. Looking for it…'); }
  });
  function bridgeConnect() {
    const a = L.audio; CymBridge.connect({ addr: a.bridgeAddr, code: a.bridgeCode, route: a.bridgeRoute, transport: a.bridgeTransport, latency: a.bridgeLatency });
  }
  function bridgeUI() {
    const st = $('#cyBrState'), res = $('#cyBrRes'), cert = $('#cyBrCert'); if (!st) return;
    const S = CymBridge.S; st.textContent = S.msg + (S.state === 'live' && S.transport === 'stream' ? ` · buffer ${Math.round(S.fill)} ms${S.under ? ' · ' + S.under + ' gaps' : ''}` : '');
    if (cert && L.audio.bridgeAddr) cert.href = CymBridge.url(L.audio.bridgeAddr, true, '/');
  }
  // ---------- one simulation frame ----------
  // ---------- Luminous Currents helpers ----------
  const smokeModsBox = { get smoke() { return L.smoke.mods; }, set smoke(v) { L.smoke.mods = v; } };
  CymOptDefs.ENGINES.smoke = { name: 'Luminous Currents', params: CymSmoke.MOD_DEFS, mods: () => [CymMod.mk('m_sub', 'curStr', 0.25, { att: 600, rel: 2500 }), CymMod.mk('m_tension', 'turb', 0.15, { att: 1500, rel: 3000 })], variants: [''] };
  // constrained randomization: physically believable ranges, locked groups untouched
  function smokeRandom() {
    const S = L.smoke, k = S.locks, r = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
    if (!k.physics) Object.assign(S, { speed: r(0.5, 1.3), buoy: r(0.2, 1.2), turb: r(0.05, 0.45), vort: r(0.15, 0.7), wind: r(0, 0.05), windDir: Math.round(r(-180, 180)), currents: Math.round(r(1, 5)), curStr: r(0.5, 1.6), convection: r(0.1, 1), ambient: r(0.2, 0.8), persist: Math.round(r(15, 50)) });
    if (!k.light) { const types = ['shaft', 'spot', 'cone', 'shaft', 'parallel']; S.lights.forEach((l, i) => { const a = r(0, 2 * Math.PI); Object.assign(l, { on: i === 0 || Math.random() < 0.45, type: pick(types), x: Math.cos(a) * 1.6, y: r(0.4, 1.8), z: Math.sin(a) * 1.6, aim: true, w: r(0.3, 0.7), h: r(0.5, 1), angle: Math.round(r(10, 24)), inten: r(0.8, 1.5), aniso: r(0.3, 0.7) }); }); S.mem.on = Math.random() < 0.15; }
    if (!k.color) { S.lights.forEach(l => { l.hue = Math.round(r(0, 360)); l.sat = r(0.2, 0.7); }); Object.assign(S.col, { sep: r(0.1, 0.6), spread: r(0.1, 0.5), flow: r(0, 0.04) }); }
    if (!k.emit) S.em.forEach((e, i) => Object.assign(e, { on: i === 0 || Math.random() < 0.4, type: pick(['point', 'line', 'plane', 'sphere', 'ring']), x: r(0.25, 0.75), y: r(0.06, 0.3), z: r(0.25, 0.75), dir: pick(['up', 'up', 'side', 'center']), rate: r(0.4, 1.2), heat: r(0.4, 1.6), speed: r(0.05, 0.25), move: r(0, 0.4) }));
    changed('smoke.random'); render();
  }
  // measure each quality level for a few seconds (frames per second here, on this device)
  async function smokeBench() {
    const out = $('#cySmPerf'), keep = L.smoke.quality, res = [];
    for (const q of ['low', 'medium', 'high', 'ultra']) { L.smoke.quality = q; if (out) out.textContent = 'Measuring ' + q + '…'; await new Promise(r => setTimeout(r, 1200)); let n = 0, s = 0; const t0 = performance.now(); while (performance.now() - t0 < 2500) { await new Promise(r => setTimeout(r, 100)); s += live.fps; n++; } res.push(`${q}: ${Math.round(s / n)} fps`); }
    L.smoke.quality = keep; const msg = res.join(' · ') + (xrMode ? ' (in the headset)' : ' (flat screen)'); if (out) out.textContent = msg; toast(msg); if (xrMode) toastVR(msg);
  }
  // ---------- training mode: noticing the moments worth rating, and the better-1-or-2 comparisons ----------
  function trainFrame(F) {
    const M = F.mind, E = M.ev, rec = CymTrain.record, up = (k, v, on) => { const was = live.tr?.[k]; (live.tr = live.tr || {})[k] = v; return v && !was && on; };
    if (E.echo) rec('echo', E.echo.gen > 1 ? 'repeat ' + E.echo.gen : '');
    if (E.drop) rec('drop'); if (E.resolve) rec('resolve'); if (E.motif >= 0) rec('motif'); if (E.turn >= 0) rec('turn');
    if (E.note) rec('note', E.note.swell ? 'a swell' : M.gesture >= 1 ? 'a pluck' : '');
    if (F.kick) rec('kick'); else if (F.snare) rec('snare'); else if (F.hat) rec('hat');
    if (up('still', M.still > 0.5, true)) rec('still');
    if (up('build', M.build > 0.5, CymMind.P.restraint > 0.05)) rec('build');
    if (up('tension', M.tension > 0.6, true)) rec('tension');
    if (up('contour', Math.abs(M.contour) > 0.5, true)) rec('contour', M.contour > 0 ? 'opening' : 'closing');
    if (up('pad', M.pad > 0.6, true)) rec('pad');
    const ok = visObjs.odyssey?.kind; if (L.env === 'odyssey' && ok && live.odyKind && ok !== live.odyKind) rec('structure'); live.odyKind = ok;
    const c = CymTrain.compareTick(L); if (c) { toast(c.say); if (xrMode) { toastVR(c.say); drawHud(); } paintTrain(); }
    // keep the panel's "just now" line fresh
    const cur = CymTrain.current(); if (cur !== live.trCur) { live.trCur = cur; if (xrMode) drawHud(); paintTrain(); }
  }
  const momentText = m => m ? CymTrain.KINDS[m.kind].l + (m.note ? ' (' + m.note + ')' : '') : !live.F?.mind ? 'training listens to a loaded song or the PC stream' : 'nothing yet: keep listening';
  function trainRate(how) { const r = CymTrain.rate(how); const msg = r ? { up: '👍 Noted: more like that', strong: 'Noted: gentler next time', weak: 'Noted: stronger next time', wrong: 'Noted: harder to set off next time' }[how] : 'Nothing to rate just now'; toast(msg); if (xrMode) { toastVR(msg); drawHud(); } paintTrain(); }
  function trainMissed(k) { CymTrain.missed(k); const msg = 'Noted: listen harder for ' + CymTrain.KINDS[k].miss; toast(msg); if (xrMode) { toastVR(msg); vr.missPick = false; drawHud(); } paintTrain(); }
  function trainAnswer(w) { CymTrain.answer(w); const msg = w ? 'Version ' + w + ': noted' : 'Same: no change'; toast(msg); if (xrMode) { toastVR(msg); drawHud(); } paintTrain(); }
  function trainToggle(on) { CymTrain.S.on = on ?? !CymTrain.S.on; CymTrain.S.nextCmp = performance.now() + 20000; if (!CymTrain.S.on) CymTrain.S.cmp = null; const msg = CymTrain.S.on ? 'Training on: rate what it does' : 'Training off'; toast(msg); if (xrMode) { toastVR(msg); drawHud(); } paintTrain(); }
  // the flat-screen training block
  function paintTrain() {
    const box = $('#cyTrain'); if (!box || !box.offsetParent) return;
    const S = CymTrain.S, c = S.cmp, lines = CymTrain.summary(L);
    box.innerHTML = `<div class="presets"><button class="chip" type="button" data-t="toggle" aria-pressed="${S.on}">${S.on ? 'Training on' : 'Start training'}</button></div>` + (S.on ? (c ? (c.phase === 'ask' ? `<p class="lbl">Which was better?</p><div class="presets"><button class="chip" data-t="a1" type="button">Version 1</button><button class="chip" data-t="a0" type="button">Same</button><button class="chip" data-t="a2" type="button">Version 2</button></div>`
        : `<p class="note">Comparing ${CymTrain.PARAMS[c.p].l.toLowerCase()}: now playing version ${c.phase === 'A' ? 1 : 2} of 2.</p>`) : '')
      + `<p class="note"><b>Just now:</b> ${momentText(CymTrain.current())}</p><div class="presets"><button class="chip" data-t="up" type="button">👍 Good</button><button class="chip" data-t="strong" type="button">Too strong</button><button class="chip" data-t="weak" type="button">Too weak</button><button class="chip" data-t="wrong" type="button">Shouldn't have happened</button></div>
        <p class="note">It missed:</p><div class="presets">${['kick', 'snare', 'echo', 'drop', 'note'].map(k => `<button class="chip" data-m="${k}" type="button">${CymTrain.KINDS[k].miss}</button>`).join('')}</div>` : '')
      + `<p class="lbl cygroup">What it learned</p>${lines.length ? '<ul class="note">' + lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>' : '<p class="note">Nothing yet. A few dozen ratings in a kind of music make a clear difference there.</p>'}
        <div class="presets"><button class="chip" data-t="undo" type="button">Undo last lesson</button><button class="chip" data-t="export" type="button">Export</button><button class="chip" data-t="import" type="button">Import</button><button class="chip" data-t="reset" type="button">Forget everything</button></div><p class="note">${S.ratings.length} lessons in all.</p>`;
    box.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.t;
      if (t === 'toggle') trainToggle(); else if (t === 'up' || t === 'strong' || t === 'weak' || t === 'wrong') trainRate(t); else if (t[0] === 'a' && t.length === 2) trainAnswer(+t[1]);
      else if (t === 'undo') { toast(CymTrain.undo() ? 'Last lesson undone' : 'Nothing to undo'); paintTrain(); }
      else if (t === 'reset') { if (confirm('Forget everything training has learned?')) { CymTrain.reset(); paintTrain(); } }
      else if (t === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([CymTrain.exportJSON()], { type: 'application/json' })); a.download = 'flicker-training.json'; a.click(); }
      else if (t === 'import') { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = async () => { try { toast('Imported ' + CymTrain.importJSON(await f.files[0].text()) + ' lessons'); } catch (e) { toast('That isn\'t a training file'); } paintTrain(); }; f.click(); } }));
    box.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => trainMissed(b.dataset.m)));
  }
  function simFrame(now, dt, refresh) {
    const A = CymAudio.analyze(now), src = L.audio.source; let speed = live.paused ? 0 : L.view.speed;
    // Lookahead timing: the frame is drawn for the sound you'll hear when it is seen (about two frames from now in
    // the headset, plus your fine-tuning), from music that was analyzed before it was played.
    CymSync.follow(src); CymSync.P.visOnly = !!L.audio.bridgeVisOnly;
    const seenAt = now + (xrMode ? 2 : 1.5) * 1000 / (refresh || 60) + (L.sync.offset || 0);
    // the settings in use: your sliders, adjusted by what training has learned for music like this
    const eff = L.mind.learn !== false || CymTrain.S.cmp ? CymTrain.effective(L) : { maps: { ...L.mind.maps }, det: { ...CymTrain.DET_DEF }, expr: L.mind.expr, restraint: L.mind.restraint, ahead: L.mind.ahead };
    live.maps = eff.maps; Object.assign(CymMind.P, { on: !!L.mind.on, expr: eff.expr, restraint: eff.restraint, ahead: eff.ahead, det: eff.det });
    live.synced = !!L.sync.on && (src === 'file' || src === 'bridge') && CymSync.apply(A, seenAt);
    if (!live.synced) { A.sync = null; A.mind = null; }
    // silence and restraint slow everything toward stillness (as much as you allow)
    if (A.mind && L.mind.on) speed *= 1 - (live.maps.still ?? 0.6) * (1 - A.mind.motion);
    live.testPulse = CymSync.testing ? CymSync.testPulse(seenAt) : 0;
    // Meditation: sweeps move the generator, breath shapes the drive.
    let breath = 1;
    // Frequency movement runs whenever it's set (presets use it too); breath and the timer belong to meditation.
    if (src === 'gen' && L.med.sweep !== 'off' && L.med.period > 0 && !live.paused) {
      const m = L.med; if (!live.sweepStart) live.sweepStart = now;
      const t = Math.max(0, (now - live.sweepStart) / 1000);
      let f;
      if (m.sweep === 'glide') f = m.lo * Math.pow(m.hi / m.lo, 0.5 - 0.5 * Math.cos(TAU * t / m.period));
      else { const R8 = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8, 2, 15 / 8, 5 / 3, 3 / 2, 4 / 3, 5 / 4, 9 / 8], st = m.period / R8.length, i = Math.floor(t / st) % R8.length; f = m.lo * R8[i]; }
      if (!isFinite(f)) f = m.lo;
      live.sweepPitch = live.sweepPitch ? live.sweepPitch * Math.pow(f / live.sweepPitch, Math.min(1, dt / Math.max(0.2, m.trans))) : f;
      CymAudio.P.pitch = live.sweepPitch; CymAudio.retuneGen();
    } else if (live.sweepPitch) { live.sweepPitch = 0; live.sweepStart = 0; CymAudio.P.pitch = L.audio.pitch; CymAudio.retuneGen(); }
    if (live.medOn) {
      const t = Math.max(0, (now - live.medStart) / 1000), m = L.med;
      if (m.breath) { const ph = breathPhases(state), cyc = ph.reduce((a, b) => a + b, 0) || 11; let u = t % cyc, k = 0;
        for (; k < 4; k++) { if (u < ph[k]) break; u -= ph[k]; }
        const x = ph[k] ? u / ph[k] : 0, ease = 0.5 - 0.5 * Math.cos(Math.PI * x);
        breath = k === 0 ? 0.35 + 0.65 * ease : k === 1 ? 1 : k === 2 ? 1 - 0.65 * ease : 0.35; live.breath = breath; }
      if (t > m.mins * 60 && !live.ended) { live.ended = true; live.fadeOut = now; }
    }
    if (live.ended) { const f = Math.max(0, 1 - (now - live.fadeOut) / 8000); breath *= f; if (f === 0 && !live.paused) { live.paused = true; endMeditation(true); } }
    // Loudness and brightness of the sound, smoothed, for the music-reactive look.
    const lv = src === 'gen' ? 0.8 : Math.max(0, Math.min(1.2, (A.db - CymAudio.P.gateDb) / 45));
    live.level = (live.level ?? 0) + (lv - (live.level ?? 0)) * Math.min(1, dt * 6);
    const hc = Math.max(0, Math.min(1, (Math.log2(A.centroid || 500) - Math.log2(150)) / Math.log2(5000 / 150)));
    live.hue = (live.hue ?? 0.5) + (0.45 + hc * 0.55 - (live.hue ?? 0.5)) * Math.min(1, dt * 1.5);
    const F = features(A, src, dt); live.F = F;
    F.genOn = src === 'gen'; F.sig = CymSig.update(A, F, dt, L.sig); CymClock.update(dt, F, L.clock);
    if (F.mind && CymTrain.S.on) trainFrame(F);
    if (F.mind) { Object.assign(F.sig, CymMind.sources(F.mind));
      // a recurring motif brings back its colors (when the color engine is on)
      const mid = F.mind.motifId; if (live.maps.motif > 0 && L.chroma.on && mid >= 0 && mid !== live.motifPal) { live.motifPal = mid; const ids = CymChroma.allIds(); live.motifBase = live.motifBase ?? Math.max(0, ids.indexOf(L.chroma.pal));
        L.chroma.pal = ids[(live.motifBase + mid * 5) % ids.length]; if (L.chroma.morph === 'journey') L.chroma.morph = 'off'; } }
    F.head = live.head; F.stick = live.stick; F.qi = qi; F.chroma = L.chroma;
    CymChroma.update(gl, dt, F, A, L.chroma);
    CymChroma.spark(gl, dt, A, sparkOK() ? L.spark : null);
    const cpal = L.chroma.on ? CymChroma.pal4() : null;
    let comps = CymCouple.components(A, src);
    comps.forEach(c => c.a *= breath);
    comps = comps.filter(c => c.f > 0.5 && c.a > 0.002).sort((a, b) => b.a - a.a);
    live.comps = comps;
    const prim = comps[0];
    if (L.env === 'liquid' || L.env === 'plate') {
      // Liquid: fit the grid to the highest strong frequency, so every partial makes waves the grid can show
      // (fitting to a strong bass note would leave the higher notes finer than the grid).
      const isL = L.env === 'liquid', hiF = prim ? comps.filter(c => c.a >= prim.a * 0.25).reduce((m, c) => Math.max(m, c.f), prim.f) : 0;
      const fd = prim ? hiF : (live.lastF || 40);
      live.lastF = fd;
      if (!isL) {   // plates show only a few bending waves across: size the grid to about 12 cells per wave
        const m = CymSim.PLATES[L.plate.material] || CymSim.PLATES.steel, t = L.plate.thick / 1000;
        const beta = Math.sqrt(m.E * 1e9 * t ** 3 / (12 * 0.91) / (m.rho * t)), lam = TAU / Math.sqrt(TAU * fd / beta) * 1000;
        const ideal = 12 * L.plate.size / (lam * 0.96), opts = [32, 48, 64, 96, 128, 192, 256].filter(v => v <= Math.max(64, L.perf.res));
        const pick = opts.find(v => v >= ideal) || opts[opts.length - 1];
        if (!live.plateN || pick / live.plateN > 1.4 || live.plateN / pick > 1.9) { live.plateN = pick; ensureSim(); live.fitKey = ''; }
      }
      const key = isL ? JSON.stringify(L.liquid) + (Math.round(Math.log2(fd) * 24) / 24).toFixed(3) + grid.N : JSON.stringify(L.plate) + fd.toFixed(1) + grid.N;
      if (key !== live.fitKey) { live.fit = isL ? CymSim.fitLiquid(L.liquid, fd, grid.N) : CymSim.fitPlate(L.plate, fd, grid.N); live.fitKey = key; }
      const fit = live.fit;
      const budget = QUAL[qi].budget * (xrMode ? 0.7 : 1);
      const want = fit.stepsPerSec * dt * speed;
      stepAcc += want;
      let n = Math.floor(stepAcc); stepAcc -= n;
      live.slowmo = n > budget ? n / budget : 1;
      if (n > budget) { n = Math.round(budget); stepAcc = 0; }
      live.steps = n;
      const dcomps = comps.slice(0, 8).map(c => ({ w: TAU * c.f * fit.dtr, a: c.a }));
      let strobe = null;
      if (L.illum.mode === 'strobe' || L.illum.mode === 'drift') {
        if (L.illum.mode === 'drift') live.phaseAt += L.illum.drift * Math.PI / 180 * dt * speed;
        strobe = { period: isL ? 2 * TAU : TAU, at: L.illum.phase * Math.PI / 180 + (L.illum.mode === 'drift' ? live.phaseAt : 0) };
      }
      let tap = L.audio.taps && A.transient && src !== 'gen' && isL ? [0.25 + Math.random() * 0.5, 0.25 + Math.random() * 0.5, 6 + 4 * Math.random(), 0.15 * fit.c2 * (L.audio.tapStrength ?? 1) * Math.min(3, Math.max(0.6, A.punch / 2.5))] : null;
      if (tap) live.lastTap = tap.slice();
      else if (L.audio.taps && isL && F.mind && F.mind.ev.echo && live.lastTap && (live.maps.echo ?? 1) > 0) { const g = Math.pow(0.62, F.mind.ev.echo.gen) * live.maps.echo; tap = [...live.lastTap.slice(0, 3), live.lastTap[3] * g]; }   // an echo: the same drop again, fainter
      if (n > 0) grid.run(n, dcomps, fit, isL ? { mu: Math.max(0.002, fit.A * fit.gf * TAU / fit.P * 0.8), A: fit.A, wall: L.liquid.wall * 0.02, nl: L.liquid.nl ?? 0, noise: 2e-4, env: 1 - 1 / (3 * fit.P), tap }
        : { mu: 0, A: 0.0008 * 30 / fit.P, noise: 0, env: 1 - 1 / (2 * fit.P), drv: 1800 }, strobe);
      if (L.env === 'plate' && sand && speed > 0) sand.update(grid, Math.min(0.05, dt * speed) * 60, 0.004 * (1 + (src !== 'gen' && now - A.transientAt < 120 ? (L.plate.beatKick || 0) * Math.min(3, A.punch / 2) : 0)), 0.6, live.sandScale, fineMask.t);
      // display gain: keep the picture readable whatever the amplitude (read back a few times a second)
      if (++live.tick % 20 === 0) measure();
    } else if (L.env === 'volume') {
      const V = L.volume;
      V.src = V.srcAt === 'center' ? [0.02, 0.03, 0.01] : [0.31, 0.17, 0.43];
      live.modes = comps.length ? CymSim.volumeModes(V, comps) : [];
      // Bake the field into a 3D texture only when the modes change (at most every few frames while sweeping).
      const n = qi <= 1 && !xrMode ? 64 : 48;
      if (!vfield || vfield.n !== n) { vfield?.dispose(); vfield = new CymSim.VolField(gl, n); }
      const key = V.shape + live.modes.map(m => m.t + ':' + m.p.join(',') + ':' + m.amp.toFixed(3) + ':' + m.ph.toFixed(2) + ':' + m.ci).join('|');
      vfield.step(dt, 0.25);
      // the next field waits until the current cross-fade has finished
      if (key !== vfield.key && (vfield.mix >= 1 || !vfield.key) && live.modes.length) { vfield.bake(live.modes); vfield.key = key; live.bakeAt = live.tick; }
      live.tick++;
      // Sound in air oscillates hundreds of times a second: the moving pressure is shown slowed to 0.4 Hz.
      const f0 = comps[0]?.f || 1;
      for (let i = 0; i < 4; i++) live.cph[i] = (live.cph[i] + TAU * 0.4 * ((comps[i]?.f || f0) / f0) * dt * speed) % (TAU * 1000);
      // loudness: the overall level of the drive scales the field (the baked shape is normalized)
      const lvl = Math.min(1.6, comps.reduce((m, c) => Math.max(m, c.a), 0));
      live.vgain += (lvl - (live.vgain ?? 0)) * Math.min(1, dt * (lvl > live.vgain ? 8 : 1.2));
      if (L.illum.mode === 'strobe' || L.illum.mode === 'drift') {
        if (L.illum.mode === 'drift') live.phaseAt += L.illum.drift * Math.PI / 180 * dt * speed;
        const p = L.illum.phase * Math.PI / 180 + (L.illum.mode === 'drift' ? live.phaseAt : 0); live.cph = [p, p, p, p];
      }
      if (V.vis === 'particles' && vparts && live.modes.length && speed > 0) vparts.update(vfield, live.cph, V.shape, Math.min(0.05, dt * speed), V.pull ?? 4, V.jit ?? 0.08, Math.max(0.05, live.vgain), src === 'gen' ? 0.0005 : 0.0015);
      live.slowmo = 1; live.steps = 0;
    } else if (isVis()) {
      const o = visObjs[L.env] || ensureVis();
      if (speed > 0) {
        const vdt = dt * speed;
        if (L.env === 'kal') o.update(vdt, F, L.kal, L, { rd: L.rd, fluid: L.fluid, scope: L.scope, tint: hexC(L.look.tint), tint2: hexC(L.look.tint2), pal: cpal });
        else if (L.env === 'vector') o.update(vdt, F, L.vector, cpal || (CymVis.PALETTES[L.vector.palette] || CymVis.PALETTES.psychedelic).map(CymVis.hex3).map(c => L.look.react ? reactTint(c) : c));
        else if (L.env === 'smoke') { F.fps = live.fps; F.refresh = xrMode ? (xr?.frameRate || 72) : 60; o.update(dt * (live.paused ? 0 : L.view.speed), F, L.smoke, cpal, null, xrMode); }   // the air keeps moving in silence (stillness doesn't slow the physics)
        else o.update(vdt, F, L[L.env], cpal, xrMode ? vr.touch : null);
      } else if (L.env === 'optic') o.update(0, F, L.optic, cpal, null);   // paused: time stands still, but a new preset or variation still shows
      live.slowmo = 1; live.steps = 0; live.F = F;
    }
  }
  // Audio features every music visual shares: energy per band (relative to its own recent peak), beats, color.
  function features(A, src, dt) {
    const db = A.bandDb || [-120, -120, -120, -120];
    live.bpk = live.bpk || [-60, -60, -60, -60]; live.be = live.be || [0, 0, 0, 0];
    const e = db.map((d, i) => {
      live.bpk[i] = Math.max(d, live.bpk[i] - 4 * dt);
      const v = A.active || src === 'gen' ? Math.max(0, Math.min(1, (d - (live.bpk[i] - 30)) / 30)) : 0;
      live.be[i] += (v - live.be[i]) * Math.min(1, v > live.be[i] ? (live.synced ? 1 : dt * 14) : dt * (A.mind && live.maps.envelopes ? 4 + 21 * live.maps.envelopes : 4)); return live.be[i];   // with sound envelopes, levels fall as the sound itself does   // in sync, a hit lands at full strength on its frame
    });
    return { e, level: Math.min(1, live.level || 0), punch: A.punch || 0, beat: src !== 'gen' && !!A.transient && L.audio.taps !== false, hue: live.hue, tdL: A.tdL, tdR: A.tdR, rate: A.rate || 48000, spec: A.spec, t: performance.now() / 1000,
      ...(A.sync ? { kick: A.sync.kick, snare: A.sync.snare, hat: A.sync.hat } : {}), mind: A.mind || null, mindMaps: live.maps };   // exact hits (lookahead timing only)
  }
  const hexC = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  function measure() {
    try {
      const N = grid.N, buf = new Float32Array(N * 4), st = grid.display;
      gl.bindFramebuffer(gl.FRAMEBUFFER, st.fb);
      let mx = 1e-6, me = 1e-6;
      for (const row of [N >> 2, N >> 1, (3 * N) >> 2]) { gl.readPixels(0, row, N, 1, gl.RGBA, gl.FLOAT, buf); for (let i = 0; i < N; i++) { mx = Math.max(mx, Math.abs(buf[i * 4])); me = Math.max(me, buf[i * 4 + 2]); } }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      live.peakLong = Math.max(me, (live.peakLong || 0) * 0.985);   // half-life ~13 s
      const dyn = L.look.dyn || 0, g = 1 / Math.max(me * (1 - dyn) + live.peakLong * dyn, 0.02);
      live.gain += (Math.min(400, g) - live.gain) * 0.3; live.envMax = me;
      live.envPeak = Math.max(me, (live.envPeak || 0) * 0.97); live.sandScale = 1 / Math.max(live.envPeak, 1e-5);
    } catch {}
  }

  // ---------- light: illumination modes and the frame-locked flicker ----------
  let flickFrame = 0;
  function lightFor(refresh) {
    const F = L.flick; let mul = 1, local = 0, localMul = 1;
    if (L.illum.mode === 'local') local = 1;
    if (F.on && !live.flickStopped) {
      const hz = safeHz(F.hz), e = exact(hz, refresh), n = e.n, on = Math.max(1, Math.min(n - 1, Math.round(n * F.duty)));
      const k = (flickFrame + Math.round(F.phase / 360 * n)) % n, lit = k < on;
      const dim = 1 - Math.min(0.6, F.intensity);
      if (F.target === 'geometry' && local) localMul = lit ? 1 : dim; else mul = lit ? 1 : dim;
      live.flickHz = e.hz;
    }
    flickFrame++;
    if (live.medOn && L.med.breath) mul *= 0.85 + 0.15 * (live.breath ?? 1);
    if (CymSync.testing) mul *= live.testPulse ? 1 : 0.4;   // timing test: the picture brightens with each tick
    if (live.ended) mul *= Math.max(0.15, 1 - (performance.now() - live.fadeOut) / 8000);
    return { mul, local, localMul };
  }
  // Same limits as the rest of the app: 3-16 Hz, or one of the frame-exact gamma rates. Never 16-30 Hz.
  const safeHz = hz => [40, 45, 60].includes(+hz) ? +hz : Math.max(3, Math.min(16, +hz || 8));

  // ---------- frame description for the renderer ----------
  const BGS = { void: [[0, 0, 0], [0.02, 0.02, 0.03], 0], night: [[0.004, 0.006, 0.02], [0.05, 0.06, 0.12], 0.9], dawn: [[0.06, 0.04, 0.06], [0.55, 0.35, 0.28], 0], lab: [[0.32, 0.33, 0.36], [0.78, 0.8, 0.84], 0], deep: [[0.0, 0.01, 0.03], [0.0, 0.12, 0.2], 0.4] };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  // Artistic: the hue drifts with how bright the sound is (spectral centroid), mixed with your chosen color.
  function reactTint(base) {
    const h = live.hue ?? 0.5, f = k => { const x = (k + h * 12) % 12; return 0.62 - 0.38 * Math.max(-1, Math.min(x - 3, 9 - x, 1)); };
    const c = [f(0), f(8), f(4)]; return base.map((v, i) => v * 0.35 + c[i] * 0.75);
  }
  function frameDesc(model, scale, light) {
    const visObj = isVis() ? visObjs[L.env] : null;
    const lk = L.look, bg = BGS[lk.bg] || BGS.night, az = lk.lightAz * Math.PI / 180, el = lk.lightEl * Math.PI / 180;
    const env = L.env, isPlate = env === 'plate';
    const plateCol = { steel: [0.55, 0.57, 0.6], aluminum: [0.7, 0.72, 0.75], brass: [0.72, 0.55, 0.25], glass: [0.3, 0.38, 0.4], wood: [0.45, 0.3, 0.17] }[L.plate.material] || [0.5, 0.5, 0.5];
    const fit = live.fit || { P: 16 };
    return {
      env, model, scale, shape: isPlate ? L.plate.shape : L.liquid.shape, sides: isPlate ? L.plate.sides : L.liquid.sides,
      bg0: bg[0], bg1: bg[1], stars: bg[2], lightDir: [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)],
      lightCol: lk.bg === 'lab' ? [1, 1, 1] : [1, 0.96, 0.9], lightMul: light.mul, local: light.local, localMul: light.localMul,
      bgPat: L.illum.mode === 'pattern' ? L.illum.pat : 0, patT: performance.now() / 1000, patAmt: L.illum.patAmt,
      grid, maskTex: isPlate ? fineMask.t : null, meshRes: isPlate ? 128 : Math.min(QUAL[qi].mesh, grid ? grid.N : 256), hVis: (isPlate ? 0.004 : 0.05) * lk.height * Math.min(live.gain, 60),
      hScale: Math.min(live.gain, 400) * 0.5, vScale: fit.P / TAU, alpha: lk.alpha, refl: lk.refl, emis: lk.emis * (lk.react ? 0.5 + 0.6 * Math.min(1, live.level || 0) : 1), glow: lk.glow,
      tint: isPlate && lk.mat !== 8 ? plateCol : lk.react ? reactTint(hex(lk.tint)) : hex(lk.tint), tint2: hex(lk.tint2), mat: isPlate && lk.mat !== 8 ? 9 : lk.mat, qty: lk.qty, contours: lk.contours,
      plateCol, sand: isPlate ? sand : null, sandCol: hex(lk.sand), grain: lk.grain,
      visObj, visP: L[L.env], lineW: (L.scope.width || 2.5) * (xrMode ? 1.6 : 1) * (window.devicePixelRatio > 1 ? 1.5 : 1), pal: [[0.012, 0.014, 0.025], lk.react ? reactTint(hex(lk.tint)) : hex(lk.tint), lk.react ? reactTint(hex(lk.tint2)) : hex(lk.tint2)],
      vshape: L.volume.shape, vis: L.volume.vis, vparts, field: vfield, vqty: L.volume.qty, vgain: live.vgain ?? 1, modes: live.modes, cph: live.cph, iso: L.volume.iso, steps: Math.round(QUAL[qi].steps * (xrMode ? 0.5 : 0.75)), volScale: xrMode ? (qi >= 3 ? 0.35 : 0.45) : (qi >= 3 ? 0.5 : 0.65)
    };
  }

  // ---------- flat view: orbit camera ----------
  const cam = { tx: 0, ty: 0, tz: 0, drag: null };
  function flatFrame(now) {
    raf = requestAnimationFrame(flatFrame);
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now;
    const refresh = est(now);
    resizeCanvas();
    simFrame(now, dt, refresh);
    const light = lightFor(refresh);
    const w = canvas.width, h = canvas.height, mag = L.view.mag, dist = (L.env === 'volume' || L.env === 'smoke' ? 4.8 : 3.1) / mag;
    if (L.view.spin && !cam.dragging && !live.paused) L.view.yaw += L.view.spin * dt;
    const cy = Math.cos(L.view.pitch);
    let eye = [cam.tx + dist * cy * Math.sin(L.view.yaw), cam.ty + dist * Math.sin(L.view.pitch) + 0.02 / mag, cam.tz + dist * cy * Math.cos(L.view.yaw)], look = [cam.tx, cam.ty, cam.tz];
    if (L.env === 'vector' || L.env === 'odyssey' || opticWorld()) { eye = [0, 0, 0.6]; look = [eye[0] - Math.sin(L.view.yaw) * cy, eye[1] + Math.sin(L.view.pitch), eye[2] - Math.cos(L.view.yaw) * cy]; }
    const view = { view: M.look(eye, look, [0, 1, 0]), proj: M.persp(0.75, w / h, Math.max(1e-4, dist * 0.02), 60), eye, pxScale: h / (2 * Math.tan(0.375)) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    R.draw(view, frameDesc(M.ident(), 1, light));
    adapt(dt, refresh); diag(now);
  }
  let rT = [], refreshEst = 60;
  function est(now) { rT.push(now); if (rT.length > 30) rT.shift(); if (rT.length > 10) { const d = (rT[rT.length - 1] - rT[0]) / (rT.length - 1); const r = 1000 / d; refreshEst = [60, 72, 75, 80, 90, 100, 120, 144, 165].reduce((a, b) => Math.abs(b - r) < Math.abs(a - r) ? b : a); } return refreshEst; }
  function resizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = canvas.getBoundingClientRect();
    const w = Math.max(64, Math.round(r.width * dpr)), h = Math.max(64, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function adapt(dt, refresh) {
    const ft = dt * 1000; live.ftime += (ft - live.ftime) * 0.05; live.fps = 1000 / live.ftime;
    if (L.perf.quality !== 'auto') { qi = { high: 0, medium: 1, low: 3 }[L.perf.quality] ?? 1; return; }
    const target = 1000 / refresh;
    if (live.ftime > target * 1.25) { slowT += dt; fastT = 0; if (slowT > 1 && qi < QUAL.length - 1) { qi++; slowT = 0; ensureSim(); } }
    else if (live.ftime < target * 1.05) { fastT += dt; slowT = 0; if (fastT > 4 && qi > 0) { qi--; fastT = 0; ensureSim(); } }
    else { slowT = 0; fastT = 0; }
  }
  const bar = v => '▮'.repeat(Math.round(v * 6)) + '▯'.repeat(6 - Math.round(v * 6));
  function diag(now) {
    if (now - (live.diagAt || 0) < 250) return; live.diagAt = now;
    const A = CymAudio.A, fit = live.fit, d = $('#cyDiag'), r = $('#cyRead');
    const f = n => n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2);
    if (r) {
      const parts = [];
      parts.push(`<b>${L.audio.source === 'gen' ? 'Tone' : L.audio.source === 'mic' ? 'Mic' : 'File'}</b> ${A.active || L.audio.source === 'gen' ? '' : '(quiet)'}`);
      if (L.audio.source !== 'gen') parts.push(`level ${A.db.toFixed(0)} dB`, A.dom ? `strongest ${f(A.dom)} Hz` : '', A.f0 ? `pitch ${f(A.f0)} Hz` : '', A.harmonics.length > 1 ? `harmonics ${A.harmonics.map(h => h.n).join(' ')}` : '');
      else parts.push(CymAudio.gen ? CymAudio.gen.freqs.map(x => f(x) + ' Hz').join(' + ') : '');
      if (!isVis()) parts.push(live.comps.length ? `drive ${live.comps.slice(0, 4).map(c => f(c.f)).join(', ')} Hz${live.comps[0].phys === false ? ' (artistic mapping)' : ''}` : 'no drive');
      if (isVis() && live.F) parts.push('bass ' + bar(live.F.e[0]) + ' low ' + bar(live.F.e[1]) + ' mid ' + bar(live.F.e[2]) + ' high ' + bar(live.F.e[3]));
      if (fit && L.env === 'liquid') parts.push(`waves ${fit.wavelength.toFixed(1)} mm (${fit.regime}) at ${f(fit.fr)} Hz`, `threshold ≈ ${fit.aThr.toFixed(2)} g`);
      if (fit && L.env === 'plate') parts.push(`bending waves ${fit.wavelength.toFixed(0)} mm`);
      if (fit && !fit.resolved && L.env !== 'volume') parts.push('<span class="warnc">finer than the grid can show: drawn at the resolution limit</span>');
      if (live.slowmo > 1.05 && L.env === 'liquid') parts.push(`<span class="warnc">slow motion ×${live.slowmo.toFixed(1)}</span>`);
      if (L.env === 'plate') parts.push('the vibration is shown slowed; the sand pattern is its real steady state');
      if (L.env === 'volume' && live.modes.length) parts.push(`${live.modes.length} modes, strongest near ${f(live.modes[0].f)} Hz`);
      r.innerHTML = parts.filter(Boolean).join(' · ');
    }
    if (d) { d.hidden = !L.perf.diag; if (L.perf.diag) d.textContent = `${live.fps.toFixed(0)} fps · ${live.ftime.toFixed(1)} ms · quality ${qi} · grid ${grid ? grid.N : '-'} · steps/frame ${live.steps} · ${fit ? (fit.stepsPerSec | 0) + ' steps/s' : ''}${live.flickHz ? ' · flicker ' + live.flickHz.toFixed(1) + ' Hz' : ''}`; }
    const mi = $('#cyMindInfo'); if (mi && mi.offsetParent) { const M = live.F?.mind, ch = CymMind.character(), pc = v => Math.round(v * 100) + '%';
      mi.innerHTML = M ? `<b>Now:</b> tension ${pc(M.tension)} · melody ${M.contour > 0.15 ? 'rising' : M.contour < -0.15 ? 'falling' : 'level'} · ${M.roleA > M.roleB + 0.1 ? 'the low voice speaks' : M.roleB > M.roleA + 0.1 ? 'the high voice answers' : 'no conversation'}${M.still > 0.5 ? ' · stillness' : ''}${M.build > 0.4 ? ' · building' : ''}${M.motifId >= 0 ? ' · motif ' + (M.motifId + 1) : ''}<br>
        <b>This track:</b> kicks ring ${ch.kickDecay}, snares ${ch.snareDecay} · echo ${ch.delay}${ch.echoes ? ' (' + ch.echoes + ' heard)' : ''} · ${ch.space} · ${ch.tension} · ${ch.plucks} plucked notes, ${ch.swells} swells · ${ch.motifs} motifs${ch.drops ? ' · ' + ch.drops + ' drops' : ''}` : 'Waiting for sound…'; }
    const si = $('#cySyncInfo'); if (si && si.offsetParent) { const Y = CymSync.S;
      si.textContent = live.synced ? `In sync: ${Math.round(Y.lead)} ms of lookahead · speaker delay ${Math.round(Y.outLat)} ms · hits so far: ${Y.kicks} kicks, ${Y.snares} snares, ${Y.hats} hi-hats` + (Y.lead < 45 && !L.audio.bridgeVisOnly ? ' · a bigger buffer gives the spectrum more room' : '')
        : CymSync.S.decoding ? 'Reading the song…' : L.audio.source === 'bridge' && L.audio.bridgeTransport === 'webrtc' ? 'Precise timing needs the Stream (48 kHz) transport.' : 'Waiting for sound…'; }
    const bn = $('#cyBpm'); if (bn && !bn.closest('.row').hidden) { const S = CymChroma.S; bn.textContent = S.bpm ? `Tempo ${Math.round(S.bpm)} BPM, one cycle every ${L.chroma.flow.sync} beat${L.chroma.flow.sync > 1 ? 's' : ''}${S.fRate >= 1.2 ? ' (slowed to the speed limit)' : ''}.` : 'Listening for a beat… until one is found, the flow speed above is used.'; }
    if (xrMode) drawHud();
  }

  // ---------- VR ----------
  const vr = { anchor: [0, 1.0, -0.55], rot: [0, 0, 0, 1], size: 0.18, grabs: new Map(), hudOn: true, btn: {}, tr: {}, hudTex: null, hudCv: null, hudDirty: true };
  async function enterVR() {
    if (!initGL()) { toast(err); return; }
    if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-vr').catch(() => false))) { toast('VR isn\'t available in this browser.'); return; }
    await CymAudio.resume();
    try {
      await gl.makeXRCompatible();
      xr = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    } catch (e) { toast('VR didn\'t start: ' + e.message); return; }
    xrMode = true; cancelAnimationFrame(raf); ensureSim();
    xr.updateRenderState({ baseLayer: new XRWebGLLayer(xr, gl, { antialias: true }) });
    try { xrRef = await xr.requestReferenceSpace('local-floor'); } catch { xrRef = await xr.requestReferenceSpace('local'); }
    try { const rates = [...(xr.supportedFrameRates || [])]; if (rates.length) xr.updateTargetFrameRate(Math.max(...rates)).catch(() => {}); } catch {}
    vr.placed = false; vr.hudCv = document.createElement('canvas'); vr.hudCv.width = PW; vr.hudCv.height = PH;
    vr.hudTex = CymGL.tex(gl, PW, PH, 'rgba8', null, gl.LINEAR);
    xr.addEventListener('end', () => { xrMode = false; xr = null; lastNow = 0; if (running) raf = requestAnimationFrame(flatFrame); });
    xr.requestAnimationFrame(xrFrame);
  }
  function resetVR(pose) {
    const p = pose.transform.position, o = pose.transform.orientation;
    const f = Q.rot([o.x, o.y, o.z, o.w], [0, 0, -1]), yaw = Math.atan2(f[0], f[2]) + Math.PI;
    const fx = Math.sin(yaw + Math.PI), fz = Math.cos(yaw + Math.PI);
    vr.rot = Q.axis([0, 1, 0], yaw); vr.placed = true; vr.kind = vrKind();
    if (vr.kind === 'window') { vr.anchor = [p.x + fx * 1.15, p.y - 0.05, p.z + fz * 1.15]; vr.size = 0.6; }                 // a round window at eye level
    else if (vr.kind === 'world') { vr.anchor = [p.x, p.y, p.z]; vr.size = 1; }                                                // a space around you
    else if (vr.kind === 'object') { vr.anchor = [p.x + fx * 0.75, p.y - 0.1, p.z + fz * 0.75]; vr.size = 0.3; }             // a sculpture in front of you
    else { vr.anchor = [p.x + fx * 0.5, p.y - 0.32, p.z + fz * 0.5]; vr.size = 0.18 * Math.max(1, L.view.mag) ** 0.5; }
  }
  const opticWorld = () => L.env === 'optic' && (L.optic.engine === 'forest' || L.optic.present !== 'flat');
  const vrKind = () => L.env === 'smoke' ? (L.smoke.present === 'sculpture' ? 'object' : 'world') : L.env === 'optic' ? (opticWorld() ? 'world' : 'window') : WIN_ENVS.includes(L.env) ? 'window' : L.env === 'vector' || L.env === 'odyssey' ? 'world' : ['scope', 'swarm', 'attr', 'plasma'].includes(L.env) ? 'object' : 'table';
  function xrFrame(now, frame) {
    if (!xr) return;
    xr.requestAnimationFrame(xrFrame);
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now;
    const pose = frame.getViewerPose(xrRef); if (!pose) return;
    if (!vr.placed || vr.kind !== vrKind()) resetVR(pose);
    const refresh = xr.frameRate || 72;
    handleInput(frame, pose, dt);
    // No automatic rotation in the headset: a turning world is a motion-sickness trigger. Orbit is flat-screen only.
    simFrame(now, dt, refresh);
    const light = lightFor(refresh);
    const layer = xr.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const model = M.trs(vr.anchor, vr.rot, vr.size);
    const desc = frameDesc(model, vr.size, light);
    desc.rays = vr.rays; desc.hud = vr.hudOn && !live.medHide && vr.hudM ? { m: vr.hudM, tex: vr.hudTex } : null;
    for (const v of pose.views) {
      const vp = layer.getViewport(v); gl.viewport(vp.x, vp.y, vp.width, vp.height);
      const p = v.transform.position;
      R.draw({ view: v.transform.inverse.matrix, proj: v.projectionMatrix, eye: [p.x, p.y, p.z], pxScale: vp.height * v.projectionMatrix[5] / 2 }, desc);
    }
    adapt(dt, refresh); diag(now);
  }
  function handleInput(frame, pose, dt) {
    vr.rays = []; let hands = []; const invM = M.inv(M.trs(vr.anchor, vr.rot, vr.size)); vr.touch = [];
    { const hp = pose.transform.position, ho = pose.transform.orientation, fw = Q.rot([ho.x, ho.y, ho.z, ho.w], [0, 0, -1]);   // head: a modulation source, never a camera control
      vr.head0 = vr.head0 || [hp.x, hp.y, hp.z]; live.head = { yaw: Math.atan2(-fw[0], -fw[2]), pitch: Math.asin(Math.max(-1, Math.min(1, fw[1]))), x: hp.x - vr.head0[0], y: hp.y - vr.head0[1] }; }
    // The left hand carries the panel; the right hand points at it (placed first so this frame's aim uses it).
    vr.hudM = null; vr.aim = null;
    for (const src of xr.inputSources) if (src.handedness === 'left' && src.gripSpace) { const gp = frame.getPose(src.gripSpace, xrRef); if (gp) { const t = gp.transform; vr.hudM = panelM([t.position.x, t.position.y, t.position.z], [t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w]); } }
    if (vr.hudOn && !vr.color && !live.medHide && vr.hudM) for (const src of xr.inputSources) if (src.handedness === 'right' && src.targetRaySpace) {
      const rp = frame.getPose(src.targetRaySpace, xrRef); if (rp) vr.aim = aimPanel(rp.transform);
    }
    const hb = vr.aim ? panelHit(vr.aim.px, vr.aim.py) : -1;
    if (hb !== vr.hover) { vr.hover = hb; drawHud(); }
    for (const src of xr.inputSources) {
      if (!src.gripSpace || !src.gamepad) continue;
      const gp = frame.getPose(src.gripSpace, xrRef); if (!gp) continue;
      const t = gp.transform, pos = [t.position.x, t.position.y, t.position.z], q = [t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w];
      const fw = Q.rot(q, [0, 0, -1]);
      if (src.handedness === 'right' && vr.aim) vr.rays.push([vr.aim.o, vr.aim.hit]);   // the laser, out to where it meets the panel
      else vr.rays.push([pos, pos.map((v, i) => v + fw[i] * 0.06)]);
      vr.touch.push(M.xf(invM, pos.map((v, i) => v + fw[i] * 0.05)));   // the controller's tip, in the visual's own space
      const g = src.gamepad, side = src.handedness, b = g.buttons, ax = g.axes;
      const press = i => { const k = side + i, on = !!b[i]?.pressed, was = vr.btn[k]; vr.btn[k] = on; return on && !was; };
      // a tap does one thing, holding (0.6 s) another
      const hold = i => { const k = side + i, st = vr.tr[k] || (vr.tr[k] = { down: 0, fired: false }), on = !!b[i]?.pressed, now = performance.now();
        if (on && !st.down) { st.down = now; st.fired = false; }
        if (on && !st.fired && now - st.down > 600) { st.fired = true; return 'hold'; }
        if (!on && st.down) { const r = st.fired ? null : 'tap'; st.down = 0; return r; }
        return null; };
      let tg = hold(0);
      if (side === 'right') {   // pointing at the panel: the trigger clicks what you point at, and does nothing else
        const on = !!b[0]?.pressed;
        if (vr.aim) { if (on && !vr.aimDown) panelClick(vr.hover); if (vr.tr.right0?.down) vr.tr.right0.fired = true; tg = null; }
        vr.aimDown = on;
      }
      if (side === 'right' && b.length) live.stick = [ax[2] || 0, -(ax[3] || 0)];
      if (b[1]?.pressed) hands.push({ side, pos, q }); else vr.grabs.delete(side);
      // thumbstick click on either hand: stop any flashing at once
      if (press(3)) { live.flickStopped = true; L.flick.on = false; changed('flick.on'); toastVR('Flicker off'); }
      if (side === 'left') { const y = hold(5);   // Y: tap shows or hides the panel, hold enters or leaves color mode
        if (y === 'hold' || (y === 'tap' && vr.color)) { vr.color = !vr.color; vr.hudOn = true; if (vr.color && !L.chroma.on) { L.chroma.on = true; } changed('chroma.on'); toastVR(vr.color ? 'Color mode' : 'Color mode off'); }
        else if (y === 'tap') vr.hudOn = !vr.hudOn; }
      if (vr.color) { vr.bHold = hold; colorInput(side, ax, tg, press, dt); continue; }
      if (side === 'right') {
        const zy = -(ax[3] || 0), zx = ax[2] || 0;
        if (Math.abs(zy) > 0.15 && !vr.aim) zoomAt(pose, Math.exp(zy * dt * 1.6));
        if (Math.abs(zx) > 0.3 && !vr.aim) vr.rot = Q.mul(Q.axis([0, 1, 0], -zx * dt * 1.2), vr.rot);
        if (CymTrain.S.on) {   // training: A is thumbs up (or version 1), B thumbs down (or version 2); refine the "down" on the panel
          const ask = CymTrain.S.cmp?.phase === 'ask';
          if (press(4)) { if (ask) trainAnswer(1); else trainRate('up'); }
          if (press(5)) { if (ask) trainAnswer(2); else { trainRate('strong'); vr.reason = performance.now(); vr.hudOn = true; drawHud(); } }
        } else {
          if (press(4)) { live.paused = !live.paused; toastVR(live.paused ? 'Paused' : 'Running'); }
          if (press(5)) { resetVR(pose); toastVR('View reset'); }
        }
        if (tg === 'tap') { live.varName = nextVariation(); toastVR(live.varName); vr.hudDirty = true; }
        else if (tg === 'hold' && L.env === 'optic') toastVR(opticMutate(0.35));
        else if (tg === 'hold') { const C = L.chroma, ids = CymChroma.allIds(), i = ids.indexOf(C.pal); C.pal = ids[(i + 1) % ids.length]; if (C.morph === 'journey') C.morph = 'off'; C.on = true; changed('chroma.pal'); toastVR(CymChroma.nameOf(C.pal, C)); }
      } else if (side === 'left') {
        const fy = -(ax[3] || 0), fx = ax[2] || 0;
        if (Math.abs(fy) > 0.15 && (L.env === 'vector' || L.env === 'odyssey')) { const o = L[L.env], mx = L.env === 'odyssey' ? 2.5 : 3; o.travel = Math.max(0, Math.min(mx, o.travel + fy * dt * 0.8)); if (fy < 0 && o.travel < 0.03) o.travel = 0; vr.hudDirty = true; }
        else if (Math.abs(fy) > 0.15 && L.audio.source === 'gen') { L.audio.pitch = Math.max(30, Math.min(2000, L.audio.pitch * Math.exp(fy * dt * 0.5))); live.sweepPitch = 0; syncAudio(); CymAudio.retuneGen(); vr.hudDirty = true; }
        if (Math.abs(fx) > 0.3) { const k = L.env === 'liquid' ? 'liquid' : null; if (k) { L.liquid.accel = Math.max(0, Math.min(4, L.liquid.accel + fx * dt * 0.6)); } else CymCouple.P.strength = L.couple.strength = Math.max(0, Math.min(3, L.couple.strength + fx * dt * 0.6)); }
        if (press(4)) { const sp = [1, 0.5, 0.25, 0.1], i = sp.indexOf(L.view.speed); L.view.speed = sp[(i + 1) % sp.length]; toastVR('Speed ×' + L.view.speed); }
        if (tg === 'tap' && vr.menu?.cat === 'lists') { const it = (Lists.get().lists.find(l => l.id === vr.menu.list)?.items || []).map(presetByName).filter(Boolean); if (it.length) { const nx = it[(it.findIndex(p => p.name === L.preset) + 1) % it.length]; applyPreset(nx); live.varName = ''; vr.menu.page = Math.floor(it.indexOf(nx) / 9); toastVR(nx.name); } }   // browsing a list: the next one in it
        else if (tg === 'tap') { const cur = PRESETS.find(p => p.name === L.preset), ci = CATS.findIndex(c => cur && c.has(cur)), grp = ci >= 0 ? catItems(ci) : PRESETS.filter(p => p.group === (L.audio.source === 'gen' ? 'explore' : 'music')), i = grp.indexOf(cur), nx = grp[(i + 1) % grp.length]; applyPreset(nx); live.varName = ''; if (vr.menu && ci >= 0) { vr.menu.cat = ci; vr.menu.page = Math.floor(grp.indexOf(nx) / PER_PAGE); } toastVR(nx.name); }   // the next visual in the same category
        else if (tg === 'hold' && L.env === 'optic') toastVR(opticDiscover());
        else if (tg === 'hold') { CymChroma.randomize(L.chroma); L.chroma.on = true; changed('chroma.custom'); toastVR('New palette'); }
      }
    }
    // grab: one hand moves and turns the experiment; two hands scale it about their midpoint
    if (hands.length === 1) {
      const h = hands[0], g = vr.grabs.get(h.side);
      if (!g || vr.grabs.size > 1) { vr.grabs.clear(); vr.grabs.set(h.side, { pos: h.pos, q: h.q, anchor: vr.anchor.slice(), rot: vr.rot.slice() }); }
      else {
        const dq = Q.mul(h.q, Q.conj(g.q)), rel = g.anchor.map((v, i) => v - g.pos[i]), rr = Q.rot(dq, rel);
        vr.anchor = h.pos.map((v, i) => v + rr[i]); vr.rot = Q.norm(Q.mul(dq, g.rot));
      }
    } else if (hands.length === 2) {
      const [a, b] = hands, mid = a.pos.map((v, i) => (v + b.pos[i]) / 2), d = Math.hypot(...a.pos.map((v, i) => v - b.pos[i]));
      const g = vr.grabs.get('both');
      if (!g) { vr.grabs.clear(); vr.grabs.set('both', { d, mid, size: vr.size, anchor: vr.anchor.slice(), yaw: Math.atan2(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]), rot: vr.rot.slice() }); }
      else {
        const k = Math.max(0.02, Math.min(2000, g.size * d / g.d)) / g.size;
        const yaw = Math.atan2(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) - g.yaw, qy = Q.axis([0, 1, 0], yaw);
        const rel = Q.rot(qy, g.anchor.map((v, i) => (v - g.mid[i]) * k));
        vr.anchor = mid.map((v, i) => v + rel[i]); vr.size = g.size * k; vr.rot = Q.norm(Q.mul(qy, g.rot));
      }
    }
  }
  // VR color mode: the sticks and buttons play the Chromatic Engine. Moving and scaling with the grips still work.
  function colorInput(side, ax, tg, press, dt) {
    const C = L.chroma, sx = ax[2] || 0, sy = -(ax[3] || 0), dz = v => Math.abs(v) > 0.15 ? (v - Math.sign(v) * 0.15) / 0.85 : 0;
    const step = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];
    if (side === 'right') {
      if (dz(sx)) { C.hue = ((C.hue + dz(sx) * dt * 90 + 540) % 360) - 180; vr.hudDirty = true; }
      if (dz(sy)) { C.sat = Math.max(0, Math.min(2, C.sat + dz(sy) * dt * 0.6)); vr.hudDirty = true; }
      if (tg) { const ids = CymChroma.allIds(); if (C.pal === 'custom') ids.push('custom'); C.pal = step(ids, C.pal, tg === 'tap' ? 1 : -1); if (C.morph === 'journey') C.morph = 'off'; toastVR(CymChroma.nameOf(C.pal, C)); }
      if (press(4)) { C.morph = step(['off', 'drift', 'energy', 'journey'], C.morph, 1); toastVR({ off: 'Morph: manual', drift: 'Morph: slow drift', energy: 'Morph: with the music', journey: 'Morph: journey' }[C.morph]); }
      const bb = vr.bHold(5);
      if (bb === 'tap') { C.flow.on = !C.flow.on; toastVR(C.flow.on ? 'Flowing color' : 'Flow off'); }
      else if (bb === 'hold') { C.hue = 0; C.sat = 1; C.shift = 0; C.spread = 1; C.iri = 0; toastVR('Colors reset'); }
    } else {
      // left stick: flick sideways for the next mapping, up and down to slide the colors along the gradient
      const fl = vr.flk || (vr.flk = { armed: true });
      if (Math.abs(sx) < 0.3) fl.armed = true;
      else if (fl.armed && Math.abs(sx) > 0.7) { fl.armed = false; C.map = step(CymChroma.MAPS.map(m => m[0]), C.map, sx > 0 ? 1 : -1); toastVR(CymChroma.MAPS.find(m => m[0] === C.map)[1]); }
      if (dz(sy) && C.flow.on) { C.flow.speed = Math.max(0.002, Math.min(1.2, C.flow.speed * Math.exp(dz(sy) * dt * 1.5))); vr.hudDirty = true; }
      else if (dz(sy)) { C.shift = ((C.shift + dz(sy) * dt * 0.25) % 1 + 1) % 1; vr.hudDirty = true; }
      if (tg) { CymChroma.randomize(C); toastVR('New palette'); }
      if (press(4)) { C.modsOn = C.modsOn === false; toastVR(C.modsOn ? 'Music moves the colors' : 'Colors hold still'); }
    }
    clearTimeout(colorInput.t); colorInput.t = setTimeout(() => changed('chroma.vr'), 600);   // save once you stop
  }
  // Right trigger: the next variation of whatever is showing (its own species, styles or systems).
  const LIQ_MATS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 8];
  const VARS = {
    fluid: [['Classic pour', { force: 1, swirl: 1, fade: 0.35, ink: 1 }], ['Long trails', { force: 0.7, swirl: 1.8, fade: 0.12, ink: 1.2 }], ['Splashes', { force: 1.7, swirl: 0.6, fade: 0.6, ink: 1.1 }], ['Whirlpools', { force: 0.6, swirl: 2.8, fade: 0.2, ink: 1 }]],
    kal: [['Liquid Light ×8', { src: 'fluid', n: 8, rec: false }], ['Living Geometry ×6, nested', { src: 'rd', n: 6, rec: true }], ['Oscilloscope ×10', { src: 'scope', n: 10, rec: false }], ['Liquid Light ×12, nested', { src: 'fluid', n: 12, rec: true }], ['Living Geometry ×5', { src: 'rd', n: 5, rec: false }]],
    scope: [['Classic', { delay: 2.5, trail: 36 }], ['Tight knots', { delay: 0.8, trail: 24 }], ['Wide sculpture', { delay: 5, trail: 40 }], ['Ribbons', { delay: 9, trail: 60 }]],
    opart: [['Nervous System', { style: 'nerve', mode: 'night', spokes: 8, split: 0.5 }], ['Nervous System, daylight', { style: 'nerve', mode: 'day', spokes: 8, split: 0.9 }], ['Mitosis', { style: 'mitosis', mode: 'day', spokes: 8, split: 1.4 }], ['Mitosis night', { style: 'mitosis', mode: 'night', spokes: 8, split: 1.4 }], ['Daylight', { style: 'rays', mode: 'day', twist: 0, warp: 1, spokes: 96 }], ['Night glow', { style: 'rays', mode: 'night', twist: 0, warp: 1, spokes: 96 }], ['Spiral', { style: 'rays', mode: 'day', twist: 0.6, warp: 0.6, spokes: 80 }], ['Fingerprint', { style: 'rays', mode: 'day', twist: 0, warp: 2.4, spokes: 140 }], ['Night spiral', { style: 'rays', mode: 'night', twist: -0.6, warp: 0.8, spokes: 72 }]],
    vector: [['Everything', { grid: true, wall: true, ribbons: true, shapes: true, tunnel: true }], ['Tunnel', { grid: true, wall: false, ribbons: false, shapes: false, tunnel: true }], ['Spectrum wall', { grid: true, wall: true, ribbons: false, shapes: false, tunnel: false }], ['Ribbons and shapes', { grid: true, wall: false, ribbons: true, shapes: true, tunnel: false }]]
  };
  // Frequency lights: every particle answers to one frequency and goes dark when it isn't in the music.
  const sparkOK = () => ['swarm', 'attr', 'odyssey'].includes(L.env) || (L.env === 'liquid' && L.look.mat === 7) || (L.env === 'volume' && L.volume.vis === 'particles') || (L.env === 'plate' && L.look.mat !== 8);
  const FL = ' · frequency lights';
  // ---------- Optical Laboratory ----------
  const optHist = { back: [], fwd: [], prev: null };
  const optSnap = () => JSON.stringify({ optic: L.optic, chroma: L.chroma });
  function optPush() { const sn = optSnap(); if (optHist.back[optHist.back.length - 1] !== sn) { optHist.back.push(sn); if (optHist.back.length > 40) optHist.back.shift(); } optHist.fwd = []; optHist.prev = sn; }
  function optRestore(sn) { const o = JSON.parse(sn); L.optic = merge(CymOptDefs.DEF(), o.optic); L.chroma = o.chroma; changed('optic.restore'); CymChroma.ui.renderLibrary(); }
  function optUndo() { if (!optHist.back.length) return toast('Nothing to undo'); optHist.fwd.push(optSnap()); optRestore(optHist.back.pop()); }
  function optRedo() { if (!optHist.fwd.length) return toast('Nothing to redo'); optHist.back.push(optSnap()); optRestore(optHist.fwd.pop()); }
  function optCompare() { if (!optHist.prev) return toast('Nothing to compare with yet'); const cur = optSnap(), p = optHist.prev; optHist.prev = cur; optRestore(p); toast('Showing the other version'); }
  function setVariant(i) {
    const O = L.optic, e = O.engine; O.v[e] = i;
    if (e === 'moire') CymOptLab.MOIRE_VARIANT_TYPES[i].forEach((t, k) => O.p.moire['t' + k] = t);
    changed('optic.v');
  }
  function setEngine(e) {
    optPush(); if (L.env !== 'optic') { L.env = 'optic'; changed('env'); } L.optic.engine = e; changed('optic.engine');
    if (!store.get('gf-optic-warned')) { store.set('gf-optic-warned', 1); toast('Optical art can cause strong visual effects even without flashing. If anything feels uncomfortable, look away or press Pause.'); }
  }
  function opticDiscover(seed) {
    optPush(); seed = seed || (Math.floor(Math.random() * 1e9) + 1);
    CymOptLab.discover(L.optic, L.chroma, seed); changed('optic.discover'); CymChroma.ui.renderLibrary(); return 'Discovered #' + seed;
  }
  function opticMutate(strength) {
    optPush(); const seed = Math.floor(Math.random() * 1e9) + 1;
    CymOptLab.mutate(L.optic, L.chroma, strength ?? L.optic.mutation ?? 0.3, seed); changed('optic.mutate'); return 'Mutated';
  }
  // Benchmark: shows each engine for a few seconds and records the frame rate (run it in the headset for real numbers)
  async function opticBench() {
    const out = [], keep = optSnap(), env = L.env, box = $('#cyOptBench');
    for (const e of CymOptDefs.ORDER) {
      const p = PRESETS.find(x => x.cfg.env === 'optic' && x.cfg.optic.engine === e); applyPreset(p);
      if (box) box.textContent = 'Measuring ' + CymOptDefs.ENGINES[e].name + '…'; if (xrMode) toastVR('Measuring ' + CymOptDefs.ENGINES[e].name);
      await new Promise(r => setTimeout(r, 2500)); let n = 0, sum = 0, worst = 999; const t0 = performance.now();
      while (performance.now() - t0 < 3000) { await new Promise(r => setTimeout(r, 100)); sum += live.fps; worst = Math.min(worst, live.fps); n++; }
      out.push({ e, name: CymOptDefs.ENGINES[e].name, fps: sum / n, worst, q: qi, vr: xrMode });
    }
    optRestore(keep); L.env = env; changed('env');
    const res = { when: new Date().toLocaleString(), device: xrMode ? 'headset' : 'this screen', target: xrMode ? (xr?.frameRate || 72) : refreshEst, out };
    store.set('gf-optic-bench', res); renderBench(); return res;
  }
  function renderBench() {
    const box = $('#cyOptBench'), r = store.get('gf-optic-bench'); if (!box) return;
    box.innerHTML = r ? `<p class="note">${r.when}, on ${r.device} (target ${r.target} fps):</p>` + r.out.map(x => `<div>${x.name}: <b>${x.fps.toFixed(0)}</b> fps average, ${x.worst.toFixed(0)} lowest${x.fps < r.target * 0.95 ? ' <span class="warnc">below target</span>' : ' <span class="okc">✓</span>'}</div>`).join('') : '<p class="note">No measurements yet.</p>';
  }

  function nextVariation() {
    const e = L.env, cyc = (list, cur) => list[(list.indexOf(cur) + 1) % list.length];
    if (e === 'smoke') {   // the light rig: shaft, spotlight, cone, parallel shafts, broad light, membrane
      const rigs = [['shaft', 'Window shaft'], ['spot', 'Spotlight'], ['cone', 'Cone of light'], ['parallel', 'Parallel shafts'], ['broad', 'Broad light'], ['mem', 'Light Membrane']];
      const cur = L.smoke.mem.on ? 'mem' : L.smoke.lights[0].type, n = rigs[(rigs.findIndex(r => r[0] === cur) + 1) % rigs.length];
      L.smoke.mem.on = n[0] === 'mem'; if (n[0] !== 'mem') { L.smoke.lights[0].type = n[0]; L.smoke.lights[0].on = true; } changed('smoke.rig'); return n[1]; }
    if (e === 'optic') { const O = L.optic, d = CymOptDefs.ENGINES[O.engine]; setVariant(((O.v[O.engine] | 0) + 1) % d.variants.length); return d.variants[O.v[O.engine]]; }
    // walk a list of [value, frequency lights on] pairs
    const walk = (list, cur, set) => { const i = list.findIndex(([v, f]) => v === cur && f === !!L.spark.on), n = list[(i + 1) % list.length]; set(n[0]); L.spark.on = n[1]; return n; };
    let name;
    if (e === 'liquid') { const n = walk(LIQ_MATS.flatMap(m => m === 7 ? [[7, false], [7, true]] : [[m, false]]), L.look.mat, v => L.look.mat = v); name = MAT_NAMES[n[0]] + (n[1] ? FL : ''); }
    else if (e === 'plate') { const n = walk([[9, false], [9, true], [8, false], [3, false]], L.look.mat, v => L.look.mat = v); name = { 9: 'Plate and sand', 8: 'Scientific', 3: 'Glowing sand' }[n[0]] + (n[1] ? FL : ''); }
    else if (e === 'volume') { const n = walk([['particles', false], ['particles', true], ['iso', false], ['fog', false], ['wire', false]], L.volume.vis, v => L.volume.vis = v); name = VIS_NAMES[n[0]] + (n[1] ? FL : ''); }
    else if (['swarm', 'attr', 'odyssey'].includes(e) && !L.spark.on) {   // each particle variation first gets its frequency-lights twin
      L.spark.on = true; name = (e === 'swarm' ? (L.swarm.mode === 'flock' ? 'Swarm' : 'Magnetic Universe') : e === 'attr' ? { lorenz: 'Lorenz', rossler: 'Rössler', aizawa: 'Aizawa', thomas: 'Thomas', halvorsen: 'Halvorsen' }[L.attr.system] : visObjs.odyssey?.name || 'Odyssey') + FL;
    }
    else if (e === 'rd') { L.rd.pattern = cyc(Object.keys(CymVis.RD_PATTERNS), L.rd.pattern); name = L.rd.pattern[0].toUpperCase() + L.rd.pattern.slice(1); visObjs.rd?.dispose(); delete visObjs.rd; }
    else if (e === 'swarm') { L.spark.on = false; L.swarm.mode = L.swarm.mode === 'flock' ? 'field' : 'flock'; name = L.swarm.mode === 'flock' ? 'Swarm' : 'Magnetic Universe'; }
    else if (e === 'attr') { L.spark.on = false; L.attr.system = cyc(Object.keys(CymVis.ATTR), L.attr.system); name = { lorenz: 'Lorenz', rossler: 'Rössler', aizawa: 'Aizawa', thomas: 'Thomas', halvorsen: 'Halvorsen' }[L.attr.system]; }
    else if (e === 'plasma') { L.plasma.palette = cyc(Object.keys(CymVis.PLASMA_PALS), L.plasma.palette); name = L.plasma.palette[0].toUpperCase() + L.plasma.palette.slice(1); }
    else if (e === 'odyssey') { L.spark.on = false; const o = visObjs.odyssey; name = o ? o.next(L.odyssey, L.odyssey.travel > 0.01 && o.anchor[2] > -4) : ''; }
    else if (VARS[e]) { const list = VARS[e]; live.vi = live.vi || {}; const i = ((live.vi[e] ?? 0) + 1) % list.length; live.vi[e] = i; Object.assign(L[e], list[i][1]); name = list[i][0]; }
    changed(e + '.variation'); return name || '';
  }
  function scaleM(sx, sy) { const m = M.ident(); m[0] = sx; m[5] = sy; return m; }
  // Zoom about the point you're looking at on the experiment (where the gaze meets its surface plane).
  function zoomAt(pose, k) {
    const o = pose.transform.orientation, p = pose.transform.position, eye = [p.x, p.y, p.z], dir = Q.rot([o.x, o.y, o.z, o.w], [0, 0, -1]);
    const inv = M.inv(M.trs(vr.anchor, vr.rot, vr.size)), eo = M.xf(inv, eye), d2 = M.xf(inv, eye.map((v, i) => v + dir[i])), rd = d2.map((v, i) => v - eo[i]);
    let pivot = vr.anchor;
    if (Math.abs(rd[1]) > 1e-4) { const t = -eo[1] / rd[1]; if (t > 0) { const hit = eo.map((v, i) => v + rd[i] * t); if (Math.abs(hit[0]) < 1.2 && Math.abs(hit[2]) < 1.2) pivot = M.xf(M.trs(vr.anchor, vr.rot, vr.size), hit); } }
    const ns = Math.max(0.02, Math.min(2000, vr.size * k)), kk = ns / vr.size;
    vr.anchor = vr.anchor.map((v, i) => pivot[i] + (v - pivot[i]) * kk); vr.size = ns;
  }
  let vrToast = '', vrToastAt = 0;
  function toastVR(s) { vrToast = s; vrToastAt = performance.now(); vr.hudDirty = true; }
  // ---------- VR menu panel (left hand) ----------
  // Every visual sorts into a category; the panel shows one category at a time as a paged grid, so the list can
  // grow to hundreds without getting harder to move through. Point with the right hand, pull the trigger to choose.
  const PW = 1024, PH = 640;
  const CATS = [
    { name: 'Cymatics', has: p => p.group === 'music' && ['liquid', 'plate', 'volume'].includes(p.cfg.env) },
    { name: 'Liquid light', has: p => ['rd', 'fluid', 'kal'].includes(p.cfg.env) },
    { name: 'Particles', has: p => ['swarm', 'attr', 'plasma', 'scope'].includes(p.cfg.env) },
    { name: 'Worlds', has: p => ['vector', 'odyssey'].includes(p.cfg.env) },
    { name: 'Op-art', has: p => p.cfg.env === 'opart' },
    { name: 'Optical art', has: p => p.cfg.env === 'optic' },
    { name: 'Atmosphere', has: p => p.cfg.env === 'smoke' },
    { name: 'Tone lab', has: p => p.group === 'explore' },
  ];
  const catItems = i => PRESETS.filter(CATS[i].has);
  const PER_PAGE = 12;
  const VSHAPES = [['sphere', 'Sphere'], ['cube', 'Cube'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['torus', 'Torus'], ['tetra', 'Tetrahedron'], ['octa', 'Octahedron'], ['dodeca', 'Dodecahedron'], ['icosa', 'Icosahedron'], ['free', 'Open space']];
  const TRAVEL = [0, 0.3, 0.8, 1.6];
  // the panel floats just above the left controller, tilted toward you
  function panelM(pos, q) { return M.mul(M.trs(pos, q, 1), M.mul(M.trs([0, 0.065, -0.035], Q.axis([1, 0, 0], -0.95), 1), scaleM(0.12, 0.075))); }
  function aimPanel(t) {
    const o = [t.position.x, t.position.y, t.position.z], q = [t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w], d = Q.rot(q, [0, 0, -1]);
    const inv = M.inv(vr.hudM), lo = M.xf(inv, o), l1 = M.xf(inv, o.map((v, i) => v + d[i])), ld = l1.map((v, i) => v - lo[i]);
    if (Math.abs(ld[2]) < 1e-6) return null;
    const k = -lo[2] / ld[2]; if (k <= 0 || k > 1.5) return null;   // up to 1.5 m away
    const x = lo[0] + ld[0] * k, y = lo[1] + ld[1] * k; if (Math.abs(x) > 1.02 || Math.abs(y) > 1.02) return null;
    return { o, hit: o.map((v, i) => v + d[i] * k), px: (x + 1) / 2 * PW, py: (1 - y) / 2 * PH };
  }
  function panelHit(x, y) { return (vr.btns || []).findIndex(b => !b.off && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  function panelClick(i) { const b = vr.btns?.[i]; if (!b || b.off) return; b.act(); drawHud(); }
  function menuState() {
    if (!vr.menu) { const cur = PRESETS.find(p => p.name === L.preset), ci = Math.max(0, CATS.findIndex(c => cur && c.has(cur))), it = catItems(ci);
      vr.menu = { cat: ci, page: Math.max(0, Math.floor(it.indexOf(cur) / PER_PAGE)) }; }
    return vr.menu;
  }
  function panelOptions() {   // one or two extra controls that suit what is showing
    const o = [], step = (list, cur) => list[(list.indexOf(cur) + 1) % list.length];
    if (CymSync.testing) {   // timing test: nudge the visuals earlier or later against the ticks
      const nud = d => () => { L.sync.offset = Math.max(-150, Math.min(150, (L.sync.offset || 0) + d)); changed('sync.offset'); toastVR('Timing ' + (L.sync.offset > 0 ? '+' : '') + L.sync.offset + ' ms'); };
      return [{ label: '‹ Earlier 5 ms', act: nud(-5) }, { label: `Later 5 ms › (${L.sync.offset > 0 ? '+' : ''}${L.sync.offset || 0})`, act: nud(5) }];
    }
    if (L.env === 'volume') o.push({ label: 'Shape: ' + VSHAPES.find(s => s[0] === L.volume.shape)?.[1], act: () => { const i = VSHAPES.findIndex(s => s[0] === L.volume.shape); L.volume.shape = VSHAPES[(i + 1) % VSHAPES.length][0]; changed('volume.shape'); } });
    if (L.env === 'vector' || L.env === 'odyssey') { const t = L[L.env].travel || 0; o.push({ label: 'Travel: ' + (t ? ['', 'slow', 'medium', 'fast'][Math.max(1, TRAVEL.findIndex(v => v >= t - 0.01))] : 'off'), act: () => { const i = TRAVEL.findIndex(v => v >= t - 0.01); L[L.env].travel = TRAVEL[(Math.max(0, i) + 1) % TRAVEL.length]; changed(L.env + '.travel'); } }); }
    if (L.env === 'optic') o.push({ label: 'Discover new', act: () => toastVR(opticDiscover()) });
    if (L.env === 'smoke') { const pr = [['sculpture', 'Sculpture'], ['room', 'Room'], ['immersive', 'All around']], i = pr.findIndex(p => p[0] === L.smoke.present);
      o.push({ label: 'Space: ' + pr[i][1], act: () => { L.smoke.present = pr[(i + 1) % 3][0]; changed('smoke.present'); vr.placed = false; } });
      o.push({ label: L.smoke.freeze ? 'Let it move' : 'Freeze the smoke', act: () => { L.smoke.freeze = !L.smoke.freeze; changed('smoke.freeze'); } }); }
    if (sparkOK()) o.push({ label: 'Frequency lights: ' + (L.spark.on ? 'on' : 'off'), act: () => { L.spark.on = !L.spark.on; changed('spark.on'); } });
    if (L.env === 'liquid' || L.env === 'plate') o.push({ label: 'Speed ×' + L.view.speed, act: () => { L.view.speed = step([1, 0.5, 0.25, 0.1], L.view.speed); } });
    return o.slice(0, 2);
  }
  function fitText(c, s, w, size, weight) { let f = size; c.font = `${weight || ''} ${f}px system-ui`; while (f > 16 && c.measureText(s).width > w) { f -= 2; c.font = `${weight || ''} ${f}px system-ui`; } return s; }
  function drawHud() {
    if (!vr.hudCv) return;
    const c = vr.hudCv.getContext('2d'), W = PW, H = PH;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(8,10,16,0.86)'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 34); c.fill();
    c.strokeStyle = vr.color ? 'rgba(255,207,107,0.6)' : 'rgba(160,190,255,0.35)'; c.lineWidth = 3; c.stroke();
    if (vr.color) { vr.btns = []; c.setTransform(2, 0, 0, 2, 0, 24); drawColorHud(c, 512); c.setTransform(1, 0, 0, 1, 0, 0); upload(); return; }
    const m = menuState(), B = vr.btns = [], toastOn = vrToast && performance.now() - vrToastAt < 2000;
    const btn = (x, y, w, h, label, act, o = {}) => {
      const i = B.length, hov = vr.hover === i && !o.off; B.push({ x, y, w, h, act, off: o.off });
      c.fillStyle = o.off ? 'rgba(255,255,255,0.03)' : o.sel ? 'rgba(255,207,107,0.26)' : hov ? 'rgba(160,190,255,0.30)' : 'rgba(255,255,255,0.08)';
      c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
      if (hov || o.sel) { c.strokeStyle = o.sel ? 'rgba(255,207,107,0.85)' : 'rgba(190,210,255,0.9)'; c.lineWidth = 3; c.stroke(); }
      c.fillStyle = o.off ? '#6d6880' : o.sel ? '#ffe2a8' : '#e9e4f2'; fitText(c, label, w - 24, o.size || 26, o.sel || hov ? 600 : 500);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x + w / 2, y + h / 2 + 1); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    };
    // choosing lists for the preset that was just hearted
    if (vr.pick) {
      const d = Lists.get(), name = vr.pick;
      c.fillStyle = '#ff9bbd'; fitText(c, `Keep “${name}” in…`, W - 56, 34, 600); c.fillText(`Keep “${name}” in…`, 28, 58);
      const cw2 = (W - 32 - 16) / 3;
      d.lists.slice(0, 11).forEach((l, k) => btn(16 + (k % 3) * (cw2 + 8), 90 + Math.floor(k / 3) * 78, cw2, 68, (l.items.includes(name) ? '♥ ' : '♡ ') + l.name, () => { const on = Lists.toggle(l.id, name); toastVR((on ? 'Added to ' : 'Removed from ') + l.name); }, { sel: l.items.includes(name) }));
      if (d.lists.length < 12) { const k = Math.min(11, d.lists.length); btn(16 + (k % 3) * (cw2 + 8), 90 + Math.floor(k / 3) * 78, cw2, 68, '+ New list', () => { Lists.create('', name); toastVR('New list: rename it on the flat screen'); }); }
      btn(16, 538, W - 32, 58, 'Done', () => { vr.pick = null; });
      c.fillStyle = '#8f89a3'; c.font = '19px system-ui'; c.fillText('Lists you make here are named List 2, List 3…: rename them in Presets on the flat screen', 28, 622);
      upload(); return;
    }
    // header: what is showing, or the latest change
    c.fillStyle = toastOn ? '#ffcf6b' : '#e9e4f2'; fitText(c, toastOn ? vrToast : (L.preset || ENV_NAMES[L.env]), 600, 34, 600); c.fillText(toastOn ? vrToast : (L.preset || ENV_NAMES[L.env]), 28, 58);
    const kept = L.preset && Lists.of(L.preset).length > 0;
    btn(W - 266, 18, 90, 54, kept ? '♥' : '♡', () => { if (!kept) { Lists.toggle('fav', L.preset); toastVR('Added to Favorites'); } vr.pick = L.preset; }, { off: !L.preset || !presetByName(L.preset), sel: kept, size: 34 });
    btn(W - 168, 18, 140, 54, 'Hide', () => { vr.hudOn = false; }, { size: 24 });
    // categories, with your lists first
    btn(16, 86, 76, 58, '♥', () => { m.cat = 'lists'; m.page = 0; }, { sel: m.cat === 'lists', size: 30 });
    const tx = 100, tw = (W - tx - 16 - 8 * (CATS.length - 1)) / CATS.length;
    CATS.forEach((ct, i) => btn(tx + i * (tw + 8), 86, tw, 58, ct.name, () => { m.cat = i; m.page = 0; }, { sel: m.cat === i, size: 24 }));
    // the visuals in this category (or list), a page at a time
    const gx = 76, gw = W - 152, cw = (gw - 16) / 3, ch = 62;
    let items, per = PER_PAGE, gy = 158;
    if (m.cat === 'lists') {
      const d = Lists.get(); if (!d.lists.some(l => l.id === m.list)) m.list = 'fav';
      const lw = Math.min(220, (gw - 8 * (d.lists.length - 1)) / d.lists.length);
      d.lists.slice(0, 6).forEach((l, k) => btn(gx + k * (lw + 8), 158, lw, 50, `${l.name} (${l.items.length})`, () => { m.list = l.id; m.page = 0; }, { sel: m.list === l.id, size: 22 }));
      items = (d.lists.find(l => l.id === m.list)?.items || []).map(n => presetByName(n)).filter(Boolean); per = 9; gy = 218;
      if (!items.length) { c.fillStyle = '#8f89a3'; c.font = '24px system-ui'; c.textAlign = 'center'; c.fillText('Empty: press ♡ at the top while a visual you like is showing', W / 2, 320); c.textAlign = 'left'; }
    } else items = catItems(m.cat);
    const pages = Math.max(1, Math.ceil(items.length / per)); m.page = Math.min(m.page, pages - 1);
    items.slice(m.page * per, (m.page + 1) * per).forEach((p, k) => btn(gx + (k % 3) * (cw + 8), gy + Math.floor(k / 3) * (ch + 8), cw, ch, p.name, () => { applyPreset(p); live.varName = ''; toastVR(p.name); }, { sel: p.name === L.preset }));
    btn(16, 158, 50, 4 * ch + 24, '‹', () => { m.page = (m.page - 1 + pages) % pages; }, { off: pages < 2, size: 40 });
    btn(W - 66, 158, 50, 4 * ch + 24, '›', () => { m.page = (m.page + 1) % pages; }, { off: pages < 2, size: 40 });
    if (pages > 1 && !CymTrain.S.on) { c.fillStyle = '#8f89a3'; c.font = '20px system-ui'; c.textAlign = 'center'; c.fillText(`page ${m.page + 1} of ${pages}`, W / 2, 452); c.textAlign = 'left'; }
    // training: what just happened and how you rate it, in place of the style row
    if (CymTrain.S.on) {
      const T = CymTrain.S, cmp = T.cmp, refine = vr.reason && performance.now() - vr.reason < 6000;
      c.fillStyle = '#ffcf6b'; c.font = '22px system-ui';
      const line = cmp ? (cmp.phase === 'ask' ? 'Which was better? (A = 1, B = 2)' : `Comparing ${CymTrain.PARAMS[cmp.p].l.toLowerCase()}: version ${cmp.phase === 'A' ? 1 : 2} of 2`) : refine ? 'Thumbs down noted. Was it…' : 'Just now: ' + momentText(CymTrain.current());
      fitText(c, line, W - 56, 22); c.fillText(line, 28, 456);
      if (vr.missPick) {
        const ks = ['kick', 'snare', 'echo', 'drop', 'note'], bw = (W - 32 - 8 * ks.length) / (ks.length + 1);
        ks.forEach((k, i) => btn(16 + i * (bw + 8), 466, bw, 62, CymTrain.KINDS[k].miss, () => trainMissed(k)));
        btn(16 + ks.length * (bw + 8), 466, bw, 62, 'Cancel', () => { vr.missPick = false; });
      } else if (cmp && cmp.phase === 'ask') { const bw = (W - 48) / 3; [['Version 1', 1], ['Same', 0], ['Version 2', 2]].forEach(([l, w], i) => btn(16 + i * (bw + 8), 466, bw, 62, l, () => trainAnswer(w), { sel: w === 1 || w === 2 })); }
      else if (refine) { const bw = (W - 48) / 3;
        btn(16, 466, bw, 62, 'Too strong ✓', () => { vr.reason = 0; toastVR('Noted: gentler next time'); });
        btn(16 + bw + 8, 466, bw, 62, 'Too weak', () => { CymTrain.undo(); trainRate('weak'); vr.reason = 0; });
        btn(16 + 2 * (bw + 8), 466, bw, 62, 'Shouldn\'t have happened', () => { CymTrain.undo(); trainRate('wrong'); vr.reason = 0; }); }
      else { const R = [['👍 Good', () => trainRate('up')], ['Too strong', () => trainRate('strong')], ['Too weak', () => trainRate('weak')], ['Shouldn\'t happen', () => trainRate('wrong')], ['It missed…', () => { vr.missPick = true; }]], bw = (W - 32 - 8 * (R.length - 1)) / R.length;
        R.forEach(([l, a], i) => btn(16 + i * (bw + 8), 466, bw, 62, l, a, { size: 24 })); }
    } else {
    // the style of what is showing, plus a control or two that suit it
    const opts = panelOptions(), sw = opts.length ? 420 : W - 32;
    btn(16, 466, sw, 62, 'Style: ' + (live.varName || 'next ›'), () => { live.varName = nextVariation(); toastVR(live.varName); });
    const ow = opts.length ? (W - 32 - sw - 8 * opts.length) / opts.length : 0;
    opts.forEach((op, k) => btn(16 + sw + 8 + k * (ow + 8), 466, ow, 62, op.label, op.act));
    }
    // quick controls
    const C = L.chroma, q = [
      [live.paused ? 'Resume' : 'Pause', () => { live.paused = !live.paused; }],
      ['Palette ›', () => { const ids = CymChroma.allIds(), i = ids.indexOf(C.pal); C.pal = ids[(i + 1) % ids.length]; if (C.morph === 'journey') C.morph = 'off'; C.on = true; changed('chroma.pal'); toastVR(CymChroma.nameOf(C.pal, C)); }],
      ['New palette', () => { CymChroma.randomize(C); C.on = true; changed('chroma.custom'); toastVR('New palette'); }],
      ['Color mode', () => { vr.color = true; if (!C.on) C.on = true; changed('chroma.on'); toastVR('Color mode'); }],
      ...(L.audio.source === 'bridge' && CymBridge.S.state !== 'live' ? [['Find my PC', () => bridgeFind()]] : []),
      [CymTrain.S.on ? 'End training' : 'Training', () => trainToggle()],
      [CymSync.testing ? 'End test' : 'Timing test', () => { CymSync.test(!CymSync.testing); toastVR(CymSync.testing ? 'Line the brightening up with the ticks' : 'Timing saved'); }],
      [L.flick.on ? 'Flicker off' : 'No flicker', () => { live.flickStopped = true; L.flick.on = false; changed('flick.on'); toastVR('Flicker off'); }, !L.flick.on],
    ], qw = (W - 32 - 8 * (q.length - 1)) / q.length;
    q.forEach(([l, a, off], k) => btn(16 + k * (qw + 8), 538, qw, 58, l, a, { off, size: 24 }));
    c.fillStyle = '#8f89a3'; c.font = '19px system-ui';
    c.fillText(`${C.on ? CymChroma.S.palName || '' : 'own colors'} · ${L.audio.source === 'gen' ? 'tone ' + Math.round(L.audio.pitch) + ' Hz' : L.audio.source === 'mic' ? 'microphone' : 'your music'}${L.perf.diag ? ` · ${live.fps.toFixed(0)} fps q${qi}` : ''}`, 28, 622);
    c.textAlign = 'right'; c.fillText(CymTrain.S.on ? 'training: A = 👍  B = 👎 · Y: show/hide' : 'point + trigger to choose · Y: show/hide', W - 28, 622); c.textAlign = 'left';
    upload();
    function upload() { gl.bindTexture(gl.TEXTURE_2D, vr.hudTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, vr.hudCv); }
  }
  function drawColorHud(c, W) {
    const C = L.chroma, S = CymChroma.S;
    c.fillStyle = '#ffcf6b'; c.font = '600 28px system-ui'; c.fillText('Colors', 24, 46);
    const tst = vrToast && performance.now() - vrToastAt < 2000;   // a fresh change shows where the palette name is
    c.fillStyle = tst ? '#ffcf6b' : '#e9e4f2'; c.font = '600 24px system-ui'; c.fillText(tst ? vrToast : (S.palName || CymChroma.nameOf(C.pal, C)), 130, 46);
    // the live gradient, exactly as the visuals are using it
    const img = c.createImageData(128, 1); img.data.set(S.bytes.subarray(0, 512));
    const tmp = vr.gradCv || (vr.gradCv = document.createElement('canvas')); tmp.width = 128; tmp.height = 1; tmp.getContext('2d').putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true; c.drawImage(tmp, 24, 60, W - 48, 26);
    c.font = '21px system-ui'; c.fillStyle = '#d8d2e6';
    const mapN = CymChroma.MAPS.find(m => m[0] === C.map)?.[1] || C.map, mor = { off: 'manual', drift: 'slow drift', energy: 'with the music', journey: 'journey' }[C.morph];
    c.fillText(`${mapN} · hue ${Math.round(C.hue)}° · saturation ${Math.round(C.sat * 100)}%`, 24, 116);
    c.fillText(C.flow.on ? `flow ${C.flow.speed >= 0.1 ? (1 / C.flow.speed).toFixed(1) + ' s' : (1 / C.flow.speed / 60).toFixed(1) + ' min'}/cycle${C.flow.sync && S.synced ? ' · ' + C.flow.sync + ' beats' : ''} · morph ${mor} · music ${C.modsOn === false ? 'off' : 'on'}`
      : `position ${Math.round(C.shift * 100)}% · morph ${mor} · music ${C.modsOn === false ? 'off' : 'on'}`, 24, 146);
    c.font = '17px system-ui'; c.fillStyle = '#a49db8';
    ['R stick: ↔ hue   ↕ saturation', `L stick: flick ↔ mapping   ↕ ${C.flow.on ? 'flow speed' : 'slide the colors'}`, 'R trigger: palette (hold: back) · L trigger: new palette', 'A: morph · X: music · B: flow (hold: reset) · Y: leave']
      .forEach((t, i) => c.fillText(t, 24, 176 + i * 22));
  }
  const MAT_NAMES = ['Clear water', 'Mercury', 'Iridescent', 'Bioluminescent', 'Liquid gold', 'Emissive geometry', 'Translucent crystal', 'Luminous particles', 'Scientific', 'Plate', 'Chromatic paint'];
  const VIS_NAMES = { particles: 'Luminous particles', iso: 'Translucent isosurfaces', fog: 'Volumetric glow', wire: 'Wireframe slices' };

  // ---------- meditation ----------
  function startMeditation() {
    live.medOn = true; live.medStart = performance.now(); live.ended = false; live.paused = false; live.sweepPitch = 0;
    live.medHide = true;
    const st = $('#cyStage'); st.classList.add('full');
    try { st.requestFullscreen?.().catch(() => {}); } catch {}
    toast('Tap twice, or press Esc, to come back.');
  }
  function endMeditation(done) {
    live.medOn = false; live.medHide = false; live.sweepPitch = 0;
    if (!done) { live.ended = false; } else toast('Session complete.');
    $('#cyStage').classList.remove('full'); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    syncAudio(); CymAudio.retuneGen();
  }

  // ---------- lifecycle ----------
  async function open() {
    if (!initGL()) { $('#cyErr').textContent = err; $('#cyErr').hidden = false; return; }
    running = true; ensureSim(); syncAudio(); buildPresetCards(); render();
    lastNow = 0; raf = requestAnimationFrame(flatFrame);
    try { await CymAudio.resume(); await applySource(); } catch {}
    $('#cyStart').hidden = !!CymAudio.ctx && CymAudio.ctx.state === 'running';
  }
  function close() {
    running = false; cancelAnimationFrame(raf); try { xr?.end(); } catch {}
    CymAudio.stopAll();
    if (live.medOn) endMeditation(false);
    store.set('gf-cym-last', L);
  }
  // Settings changed: rebuild what depends on them.
  function changed(path) {
    if (!gl) return;
    if (path === 'preset' || path.startsWith('env') || path.startsWith('perf.res') || path.includes('shape') || path.includes('sides') || path.startsWith('volume.count') || path.startsWith('plate.grains')) {
      ensureSim(); if (path === 'preset' || path.startsWith('env')) { grid?.reset(); sand?.scatter(); live.gain = 1; }
    }
    if (path === 'liquid.fluid') setFluid(L.liquid.fluid, true);
    if (path.startsWith('audio') || path.startsWith('couple') || path === 'preset' || path.startsWith('env') || path.endsWith('.scale')) {
      syncAudio();
      if (path === 'audio.source' || path === 'preset') applySource();
      else if (L.audio.source === 'gen') { live.sweepPitch = 0; syncAudio(); CymAudio.retuneGen(); }
    }
    if (path === 'flick.on' && L.flick.on) live.flickStopped = false;
    if (path === 'chroma.flow.on' && L.chroma.flow.on && !L.chroma.on) L.chroma.on = true;
    if (path === 'chroma.gen.evolve' && L.chroma.gen.evolve > 0 && L.chroma.pal !== 'custom') { CymChroma.fork(L.chroma); CymChroma.ui.renderLibrary(); CymChroma.ui.refreshEditor(true); }
    if (path === 'audio.bridgeVol' || path === 'audio.bridgeVisOnly') CymAudio.setExtVolume(L.audio.bridgeVol, L.audio.bridgeVisOnly);
    if ((path === 'audio.bridgeRoute' || path === 'audio.bridgeTransport') && L.audio.source === 'bridge' && L.audio.bridgeAddr) bridgeConnect();
    if (path === 'audio.bridgeLatency' && CymBridge.S.node) CymBridge.S.node.port.postMessage({ target: Math.round(48000 * L.audio.bridgeLatency / 1000) });
    clearTimeout(changed._t); changed._t = setTimeout(() => { store.set('gf-cym-last', L); store.set('gf-bridge', brKeep()); }, 400);
    render();
  }

  // ---------- controls (built from a small spec) ----------
  const get = p => p.split('.').reduce((o, k) => o?.[k], L);
  const set = (p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], L)[last] = v; };
  const FMT = {
    hz: v => (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' Hz', mm: v => v + ' mm', g: v => v.toFixed(2) + ' g', pct: v => Math.round(v * 100) + '%',
    x: v => '×' + v, cpm: v => v + '/min', cyc: v => v >= 0.1 ? (1 / v).toFixed(1) + ' s per cycle' : (1 / v / 60).toFixed(1) + ' min per cycle', hz2: v => v.toFixed(v < 0.1 ? 3 : 2) + ' Hz', ms: v => v + ' ms', db: v => v + ' dB', deg: v => v + '°', s: v => v + ' s', m: v => v + ' m', ms2: v => v.toFixed(2) + ' m/s²', cst: v => v + ' mm²/s', mnm: v => v + ' mN/m', n: v => String(v), min: v => v + ' min', dps: v => v + '°/s'
  };
  // [section, [rows]] rows: {s: slider path, l, min, max, step, f, note, when} | {c: chips path, l, o: [[value,label]], when} | {t: toggle path, l, when}
  const optUI = {};
  const CHON = () => L.chroma.on, FLOW = () => L.chroma.on && L.chroma.flow.on;
  const SPEC = [
    ['Simulation', [
      { c: 'env', l: 'Cymatics', o: [['liquid', 'Liquid'], ['volume', 'Volumetric'], ['plate', 'Chladni plate']] },
      { html: '<span class="lbl">Music visuals</span><div class="presets" id="cyMusVis"></div>', init: el => {
        const VIS = [['rd', 'Living Geometry'], ['fluid', 'Liquid Light'], ['kal', 'Kaleidoscope'], ['scope', 'Oscilloscope'], ['swarm', 'Particles'], ['attr', 'Strange Attractors'], ['vector', 'Vector Dreamscape'], ['odyssey', 'Particle Odyssey'], ['plasma', 'Plasma Ball'], ['opart', 'Op-Art Pulse']];
        el.querySelector('#cyMusVis').innerHTML = VIS.map(([v, n]) => `<button class="chip" type="button" data-env="${v}">${n}</button>`).join('') + CymOptDefs.ORDER.map(e => `<button class="chip" type="button" data-eng="${e}">${CymOptDefs.ENGINES[e].name}</button>`).join('');
        el.querySelectorAll('[data-env]').forEach(b => b.addEventListener('click', () => { L.env = b.dataset.env; changed('env'); }));
        el.querySelectorAll('[data-eng]').forEach(b => b.addEventListener('click', () => setEngine(b.dataset.eng))); },
        refresh: el => { el.querySelectorAll('[data-env]').forEach(b => b.setAttribute('aria-pressed', String(L.env === b.dataset.env)));
          el.querySelectorAll('[data-eng]').forEach(b => b.setAttribute('aria-pressed', String(L.env === 'optic' && L.optic.engine === b.dataset.eng))); } },
      { html: '<p class="note">Liquid: Faraday waves in a shaken dish. Volumetric: standing sound waves inside a space. Chladni: sand on a vibrating plate. Patterns come out of the physics; none are drawn from templates.</p>' }
    ]],
    ['Liquid', [
      { c: 'liquid.fluid', l: 'Liquid', o: [['water', 'Water'], ['oil', 'Oil'], ['glycerin', 'Glycerin mix'], ['mercury', 'Mercury'], ['ferro', 'Light oil']] },
      { s: 'liquid.accel', l: 'Vibration amplitude', min: 0, max: 4, step: 0.05, f: 'g', note: 'Shaking acceleration of the dish. Patterns appear above the Faraday threshold shown under the picture.' },
      { s: 'liquid.scale', l: 'Frequency scale', min: 0.05, max: 1, step: 0.01, f: 'x', note: 'Dish drive = sound frequency × this. Ratios between notes are kept exactly.' },
      { s: 'liquid.nu', l: 'Viscosity', min: 0.1, max: 500, step: 0.1, f: 'cst', log: true },
      { s: 'liquid.sigma', l: 'Surface tension', min: 5, max: 500, step: 1, f: 'mnm', log: true },
      { s: 'liquid.depth', l: 'Depth', min: 1, max: 50, step: 0.5, f: 'mm' },
      { s: 'liquid.gravity', l: 'Gravity', min: 0.5, max: 30, step: 0.01, f: 'ms2', note: 'Earth 9.81 · Moon 1.62 · Mars 3.71 · Jupiter 24.8' },
      { s: 'liquid.diss', l: 'Energy dissipation', min: 0, max: 5, step: 0.05, f: 'n', note: 'Extra losses (wall friction, contact line), per second.' },
      { s: 'liquid.wall', l: 'Meniscus waves', min: 0, max: 0.5, step: 0.005, f: 'pct', note: 'Waves the moving wall sends inward. More of them pulls the pattern into rings that follow the container.' },
      { s: 'liquid.nl', l: 'Nonlinearity', min: 0, max: 1.5, step: 0.05, f: 'x', note: 'How strongly waves interact. Higher: sharper crests and locked squares or hexagons. Zero: free stripes.' },
      { s: 'liquid.size', l: 'Container size', min: 20, max: 300, step: 1, f: 'mm' },
      { c: 'liquid.shape', l: 'Container shape', o: [['circle', 'Circle'], ['square', 'Square'], ['triangle', 'Triangle'], ['hexagon', 'Hexagon'], ['polygon', 'Polygon']] },
      { s: 'liquid.sides', l: 'Polygon sides', min: 3, max: 12, step: 1, f: 'n', when: () => L.liquid.shape === 'polygon' }
    ], () => L.env === 'liquid'],
    ['Volume', [
      { c: 'volume.shape', l: 'Space', o: [['sphere', 'Sphere'], ['cube', 'Cube'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['torus', 'Torus'], ['tetra', 'Tetrahedron'], ['octa', 'Octahedron'], ['dodeca', 'Dodecahedron'], ['icosa', 'Icosahedron'], ['free', 'Open space']], note: 'The four pointed solids and the cone have no exact textbook modes: their patterns are standing waves between the faces, keeping each solid\'s symmetry.' },
      { c: 'volume.vis', l: 'Show as', o: [['particles', 'Luminous particles'], ['iso', 'Isosurfaces'], ['fog', 'Volumetric glow'], ['wire', 'Wireframe slices']] },
      { s: 'volume.size', l: 'Size (radius or half-side)', min: 0.05, max: 5, step: 0.01, f: 'm', log: true },
      { c: 'volume.sound', l: 'Medium', o: [[343, 'Air'], [1007, 'Helium'], [1480, 'Water'], [5960, 'Steel']] },
      { s: 'volume.q', l: 'Resonance sharpness (Q)', min: 3, max: 200, step: 1, f: 'n', log: true },
      { c: 'volume.srcAt', l: 'Sound source', o: [['off', 'Off-center'], ['center', 'Center']], note: 'A centered source can only excite symmetric modes.' },
      { c: 'volume.qty', l: 'Showing', o: [['intensity', 'Sound intensity'], ['moving', 'Moving pressure']], when: () => L.volume.vis === 'iso' || L.volume.vis === 'fog',
        note: 'Intensity: where the sound is strongest on average, a steady shape that changes with the sound. Moving pressure: the wave itself, slowed to watch it swing between high (first color) and low (second color); two tones keep their real frequency ratio, so they visibly beat.' },
      { s: 'volume.iso', l: 'Isosurface level', min: 0.05, max: 0.9, step: 0.01, f: 'pct', when: () => L.volume.vis === 'iso' },
      { s: 'volume.pull', l: 'Pull toward the still places', min: 0.2, max: 6, step: 0.1, f: 'x', when: () => L.volume.vis === 'particles' },
      { s: 'volume.jit', l: 'Particle drift', min: 0, max: 0.6, step: 0.01, f: 'n', when: () => L.volume.vis === 'particles' },
      { s: 'volume.count', l: 'Particles', min: 2048, max: 65536, step: 1024, f: 'n', when: () => L.volume.vis === 'particles' },
      { s: 'volume.scale', l: 'Frequency scale', min: 0.05, max: 4, step: 0.01, f: 'x' }
    ], () => L.env === 'volume'],
    ['Plate', [
      { c: 'plate.material', l: 'Material', o: [['steel', 'Steel'], ['aluminum', 'Aluminum'], ['brass', 'Brass'], ['glass', 'Glass'], ['wood', 'Wood']] },
      { c: 'plate.shape', l: 'Shape', o: [['square', 'Square'], ['circle', 'Circle'], ['triangle', 'Triangle'], ['hexagon', 'Hexagon'], ['polygon', 'Polygon']] },
      { s: 'plate.sides', l: 'Polygon sides', min: 3, max: 12, step: 1, f: 'n', when: () => L.plate.shape === 'polygon' },
      { s: 'plate.size', l: 'Plate size', min: 80, max: 600, step: 5, f: 'mm' },
      { s: 'plate.thick', l: 'Thickness', min: 0.3, max: 6, step: 0.1, f: 'mm' },
      { s: 'plate.q', l: 'Resonance sharpness (Q)', min: 5, max: 300, step: 1, f: 'n', log: true },
      { s: 'plate.grains', l: 'Sand grains', min: 2048, max: 65536, step: 1024, f: 'n' },
      { s: 'plate.scale', l: 'Frequency scale', min: 0.1, max: 8, step: 0.05, f: 'x' },
      { s: 'plate.beatKick', l: 'Sand jumps on beats', min: 0, max: 4, step: 0.1, f: 'x' },
      { btn: 'Scatter the sand again', act: () => sand?.scatter() }
    ], () => L.env === 'plate'],
    ['Living Geometry', [
      { html: '<p class="note">Reaction-diffusion: two chemicals that feed, react and spread grow living cell patterns. Bass feeds growth, highs dissolve, mids speed it up, beats plant new seeds.</p>' },
      { c: 'rd.pattern', l: 'Species', o: [['coral', 'Coral'], ['mitosis', 'Mitosis'], ['worms', 'Worms'], ['spots', 'Spots'], ['maze', 'Maze'], ['waves', 'Waves']] },
      { s: 'rd.speed', l: 'Growth speed', min: 2, max: 30, step: 1, f: 'n' },
      { s: 'rd.mod', l: 'How much the music changes it', min: 0, max: 2, step: 0.05, f: 'x' },
      { t: 'rd.seeds', l: 'Beats plant new seeds' },
      { btn: 'Start a new culture', act: () => { visObjs.rd?.dispose(); delete visObjs.rd; } }
    ], () => L.env === 'rd' || (L.env === 'kal' && L.kal.src === 'rd')],
    ['Liquid Light', [
      { html: '<p class="note">After the 1960s liquid light shows: each band pours its own colored ink from its own side (bass from below, highs from above), and the currents swirl it together. Beats drop new ink.</p>' },
      { c: 'fluid.palette', l: 'Inks', o: Object.keys(CymVis.PALETTES).map(k => [k, k[0].toUpperCase() + k.slice(1)]), when: () => !L.chroma.on },
      { s: 'fluid.force', l: 'Current strength', min: 0.1, max: 3, step: 0.05, f: 'x' },
      { s: 'fluid.ink', l: 'Ink amount', min: 0.1, max: 3, step: 0.05, f: 'x' },
      { s: 'fluid.swirl', l: 'Swirl', min: 0, max: 3, step: 0.05, f: 'x' },
      { s: 'fluid.fade', l: 'Ink fades', min: 0, max: 2, step: 0.05, f: 'n' }
    ], () => L.env === 'fluid' || (L.env === 'kal' && L.kal.src === 'fluid')],
    ['Kaleidoscope', [
      { c: 'kal.src', l: 'Looking at', o: [['fluid', 'Liquid Light'], ['rd', 'Living Geometry'], ['scope', 'Oscilloscope trace']] },
      { s: 'kal.n', l: 'Mirror segments', min: 3, max: 16, step: 1, f: 'n' },
      { t: 'kal.mirror', l: 'Mirror each segment' },
      { t: 'kal.rec', l: 'Nested copies (recursive mirrors)' },
      { s: 'kal.zoom', l: 'Zoom into the nest (motion, off at 0)', min: -0.4, max: 0.4, step: 0.01, f: 'n', when: () => L.kal.rec },
      { s: 'kal.rot', l: 'Turn the mirrors', min: 0, max: 359, step: 1, f: 'deg' }
    ], () => L.env === 'kal'],
    ['Oscilloscope', [
      { html: '<p class="note">The sound wave itself in three dimensions: left channel, right channel (or the wave a moment earlier), and the wave twice that delay earlier. A pure tone draws a ring, two tones a knot, a voice or a chord a sculpture.</p>' },
      { s: 'scope.delay', l: 'Delay between axes', min: 0.2, max: 12, step: 0.1, f: 'ms' },
      { s: 'scope.trail', l: 'Trail length', min: 4, max: 64, step: 1, f: 'n' },
      { s: 'scope.gain', l: 'Size', min: 0.3, max: 3, step: 0.05, f: 'x' },
      { s: 'scope.width', l: 'Line width', min: 1, max: 6, step: 0.1, f: 'n' },
      { t: 'scope.stereo', l: 'Use the right channel when the sound is stereo' }
    ], () => L.env === 'scope' || (L.env === 'kal' && L.kal.src === 'scope')],
    ['Particles', [
      { c: 'swarm.mode', l: 'Behavior', o: [['field', 'Magnetic Universe'], ['flock', 'Swarm']] },
      { html: '<p class="note">Magnetic Universe: bass pulls, low mids and mids spin opposite vortices, highs push and stir. Swarm: a flock that aligns and gathers; bass draws it together, highs scatter it, mids turn it, beats burst it.</p>' },
      { s: 'swarm.count', l: 'Particles', min: 4096, max: 65536, step: 1024, f: 'n' },
      { s: 'swarm.speed', l: 'Speed', min: 0.2, max: 3, step: 0.05, f: 'x' },
      { s: 'swarm.k1', l: 'Pull together (bass)', min: 0, max: 3, step: 0.05, f: 'x' },
      { s: 'swarm.k2', l: 'Turning (mids)', min: 0, max: 3, step: 0.05, f: 'x' },
      { s: 'swarm.k3', l: 'Push apart (highs)', min: 0, max: 3, step: 0.05, f: 'x' }
    ], () => L.env === 'swarm'],
    ['Strange Attractors', [
      { c: 'attr.system', l: 'Attractor', o: [['lorenz', 'Lorenz'], ['rossler', 'Rössler'], ['aizawa', 'Aizawa'], ['thomas', 'Thomas'], ['halvorsen', 'Halvorsen']] },
      { html: '<p class="note">Thousands of particles follow chaotic equations. The bass moves one parameter across the edge between order and chaos, so the shape tightens into loops and breaks into chaos with the music. Mids speed the flow; beats knock particles loose.</p>' },
      { s: 'attr.count', l: 'Particles', min: 4096, max: 65536, step: 1024, f: 'n' },
      { s: 'attr.speed', l: 'Flow speed', min: 0.2, max: 3, step: 0.05, f: 'x' },
      { s: 'attr.mod', l: 'How much the music changes it', min: 0, max: 1, step: 0.05, f: 'pct' }
    ], () => L.env === 'attr'],
    ['Op-Art Pulse', [
      { html: '<p class="note">A starburst of thin rays, each split into colored fringes. Bass sends pulses rippling outward, beats flare the colors apart, mids twist the rays and treble sharpens them. High-contrast stripes are the patterns most likely to bother people sensitive to them; lower the contrast if it feels like too much.</p>' },
      { c: 'opart.style', l: 'Style', o: [['rays', 'Bending rays'], ['mitosis', 'Mitosis (straight lines that fork)'], ['nerve', 'Nervous System']] },
      { c: 'opart.mode', l: 'Look', o: [['day', 'Daylight (pale ground)'], ['night', 'Night (glowing on black)']] },
      { html: '<p class="note">Nervous System: each musical element drives one response, and each can be switched off or tuned. Brightness changes stay gentle; the flicker is separate.</p>', when: () => L.opart.style === 'nerve' },
      { t: 'opart.nerve.kick.on', l: 'Kick: waves of energy out along the branches', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.kick.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.kick.on },
      { s: 'opart.nerve.kick.spd', l: 'Speed of the waves', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.kick.on },
      { t: 'opart.nerve.sub.on', l: 'Sub-bass: bends the lines like a spring', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.sub.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.sub.on },
      { s: 'opart.nerve.sub.spd', l: 'Springiness', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.sub.on },
      { t: 'opart.nerve.snare.on', l: 'Snare: ripples that push the branches aside', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.snare.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.snare.on },
      { s: 'opart.nerve.snare.spd', l: 'Speed of the ripples', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.snare.on },
      { t: 'opart.nerve.hats.on', l: 'Hi-hats: fine shimmer along the lines', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.hats.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.hats.on },
      { s: 'opart.nerve.hats.spd', l: 'Length of the shimmer', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.hats.on },
      { t: 'opart.nerve.melody.on', l: 'Melody: the color gradient glides with the pitch', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.melody.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.melody.on },
      { s: 'opart.nerve.melody.spd', l: 'Glide speed', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.melody.on },
      { t: 'opart.nerve.currents.on', l: 'Instruments: colored currents travelling the branches', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.currents.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.currents.on },
      { s: 'opart.nerve.currents.spd', l: 'Current speed', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.currents.on },
      { t: 'opart.nerve.spokes.on', l: 'Frequency spokes: each direction lights with its own frequency, left and right channels on their own halves', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.spokes.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.spokes.on },
      { s: 'opart.nerve.spokes.spd', l: 'Fade speed', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.spokes.on },
      { t: 'opart.nerve.breath.on', l: 'Breathing: the center expands and contracts', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.breath.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.breath.on },
      { c: 'opart.nerve.breathBeats', l: 'Breath length', o: [[4, '4 beats'], [8, '8 beats'], [16, '16 beats']], when: () => L.opart.style === 'nerve' && L.opart.nerve.breath.on },
      { t: 'opart.nerve.phrase.on', l: 'Phrases: more branching in intense sections', when: () => L.opart.style === 'nerve' },
      { s: 'opart.nerve.phrase.amt', l: 'Amount', min: 0, max: 2.5, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.phrase.on },
      { s: 'opart.nerve.phrase.spd', l: 'How quickly it follows', min: 0.25, max: 3, step: 0.01, f: 'x', when: () => L.opart.style === 'nerve' && L.opart.nerve.phrase.on },
      { s: 'opart.spokes', l: 'Rays', min: 24, max: 200, step: 1, f: 'n', when: () => L.opart.style === 'rays' },
      { s: 'opart.spokes', l: 'Line density', min: 4, max: 40, step: 1, f: 'n', when: () => L.opart.style !== 'rays', note: 'How closely the lines sit; they fork whenever the gap between them would double.' },
      { s: 'opart.grow', l: 'Growth speed', min: 0, max: 1.5, step: 0.01, f: 'x', when: () => L.opart.style === 'mitosis' && L.opart.cycle, note: 'How fast the lines grow outward and split. Louder music grows faster.' },
      { s: 'opart.fork', l: 'Fork length', min: 0.08, max: 0.8, step: 0.01, f: 'x', when: () => L.opart.style !== 'rays' },
      { t: 'opart.cycle', l: 'Grow, hold, fade and grow again', when: () => L.opart.style === 'mitosis', note: 'Off: the full pattern stays, pulsing with the music.' },
      { s: 'opart.hold', l: 'Hold when fully grown', min: 0, max: 30, step: 0.5, f: 's', when: () => L.opart.style === 'mitosis' && L.opart.cycle },
      { s: 'opart.thin', l: 'Line thinness', min: 0, max: 1, step: 0.01, f: 'pct' },
      { s: 'opart.split', l: 'Color split', min: 0, max: 2.5, step: 0.01, f: 'x' },
      { s: 'opart.contrast', l: 'Contrast', min: 0.2, max: 1, step: 0.01, f: 'pct' },
      { s: 'opart.warp', l: 'Bending', min: 0, max: 3, step: 0.01, f: 'x' , when: () => L.opart.style === 'rays' },
      { s: 'opart.twist', l: 'Spiral twist', min: -1.5, max: 1.5, step: 0.01, f: 'x' , when: () => L.opart.style === 'rays' },
      { s: 'opart.pulse', l: 'Pulse ripples', min: 0, max: 2, step: 0.01, f: 'x' , when: () => L.opart.style === 'rays' },
      { s: 'opart.speed', l: 'Ripple speed', min: 0, max: 1.5, step: 0.01, f: 'x' , when: () => L.opart.style === 'rays' },
      { s: 'opart.react', l: 'Reaction to the music', min: 0, max: 2, step: 0.01, f: 'x' }
    ], () => L.env === 'opart'],
    ['Luminous Currents', [
      { html: '<p class="note">Sunlight through a dark room, made visible by smoke. A real three-dimensional fluid (Navier–Stokes) is lit by shafts and sheets of light. The music never draws anything: it changes the air (currents, heat, shear, turbulence) and the smoke does the rest.</p>' },
      { c: 'smoke.adv', l: 'Controls', o: [[false, 'Basic'], [true, 'Advanced']] },
      { html: '<p class="lbl cygroup">Presentation</p>' },
      { c: 'smoke.present', l: 'Where it is', o: [['sculpture', 'Floating sculpture'], ['room', 'A room you stand in'], ['immersive', 'All around you']], note: 'In the headset, grab with both hands to move, turn or resize it; zoom right into the smoke.' },
      { s: 'smoke.scale', l: 'Size', min: 0.5, max: 4, step: 0.05, f: 'x' },
      { t: 'smoke.freeze', l: 'Freeze the smoke', note: 'The fluid stops; the light, the colors and your view still move.' },
      { html: '<p class="lbl cygroup">Smoke and air</p>' },
      { s: 'smoke.dens', l: 'Smoke density', min: 0.1, max: 3, step: 0.05, f: 'x' },
      { s: 'smoke.speed', l: 'Fluid speed', min: 0.1, max: 2, step: 0.05, f: 'x' },
      { s: 'smoke.turb', l: 'Turbulence', min: 0, max: 1.2, step: 0.01, f: 'pct' },
      { s: 'smoke.buoy', l: 'Buoyancy (warm smoke rises)', min: 0, max: 2, step: 0.05, f: 'x' },
      { html: '<p class="lbl cygroup">Light</p>' },
      { c: 'smoke.lights.0.type', l: 'Light shape', o: [['shaft', 'Window shaft'], ['spot', 'Spotlight'], ['cone', 'Cone'], ['broad', 'Broad light'], ['parallel', 'Parallel shafts'], ['sheet', 'Thin sheet']], when: () => !L.smoke.mem.on },
      { t: 'smoke.mem.on', l: 'Light Membrane (a sheet of light sweeps through the smoke)' },
      { s: 'smoke.lights.0.inten', l: 'Light intensity', min: 0, max: 3, step: 0.05, f: 'x', when: () => !L.smoke.mem.on },
      { s: 'smoke.mem.inten', l: 'Membrane intensity', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.mem.on },
      { t: 'smoke.col.pal', l: 'Color the light with the palette', note: 'Uses the Chromatic Engine palette when it is on; otherwise each light keeps its own color.' },
      { html: '<div class="presets"><button class="chip" type="button" id="cySmPal">Next palette</button></div>', init: el => el.querySelector('#cySmPal').addEventListener('click', () => { const C = L.chroma, ids = CymChroma.allIds(); C.pal = ids[(ids.indexOf(C.pal) + 1) % ids.length]; C.on = true; changed('chroma.pal'); toast(CymChroma.nameOf(C.pal, C)); }) },
      { html: '<p class="lbl cygroup">Music</p>' },
      { s: 'smoke.mus.resp', l: 'Music responsiveness', min: 0, max: 2, step: 0.05, f: 'pct' },
      { html: '<p class="lbl cygroup">Performance</p>' },
      { c: 'smoke.quality', l: 'Quality', o: [['auto', 'Automatic'], ['low', 'Low (32³)'], ['medium', 'Medium (48³)'], ['high', 'High (64³)'], ['ultra', 'Ultra (96³)']] },
      { html: '<p class="note" id="cySmPerf"></p><div class="presets"><button class="chip" type="button" id="cySmBench">Measure performance</button> <button class="chip" type="button" id="cySmReset">Clear the air</button></div>', init: el => {
        el.querySelector('#cySmBench').addEventListener('click', () => smokeBench());
        el.querySelector('#cySmReset').addEventListener('click', () => { visObjs.smoke?.reset(); toast('Fresh air'); }); } },
      { html: '<p class="lbl cygroup">Fluid physics</p>', when: () => L.smoke.adv },
      { s: 'smoke.vort', l: 'Vorticity (keeps small eddies alive)', min: 0, max: 1.5, step: 0.01, f: 'x', when: () => L.smoke.adv },
      { s: 'smoke.visc', l: 'Viscosity', min: 0, max: 1, step: 0.01, f: 'n', when: () => L.smoke.adv, note: 'Above 0.3 the air behaves like a thick, syrupy fluid (experimental).' },
      { s: 'smoke.diff', l: 'Smoke diffusion', min: 0, max: 0.5, step: 0.005, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.cool', l: 'Thermal diffusion (warm air cools)', min: 0, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.drag', l: 'Air drag', min: 0, max: 1, step: 0.01, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.persist', l: 'Smoke persistence', min: 2, max: 120, step: 1, f: 's', when: () => L.smoke.adv },
      { s: 'smoke.detail', l: 'Fine detail (wisps finer than the grid)', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv, note: 'Shapes only smoke that is already there; it never adds or moves any.' },
      { s: 'smoke.turbScale', l: 'Turbulence scale', min: 0.3, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { t: 'smoke.mac', l: 'Sharper smoke (MacCormack advection)', when: () => L.smoke.adv, note: 'Keeps fine detail longer; costs a little more.' },
      { c: 'smoke.open', l: 'Walls', o: [[false, 'Enclosed room'], [true, 'Open (smoke can drift away)']], when: () => L.smoke.adv },
      { html: '<p class="lbl cygroup">Environment</p>', when: () => L.smoke.adv },
      { s: 'smoke.grav', l: 'Gravity', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv, note: 'Below ×0.3 or above ×2: an experimental atmosphere.' },
      { c: 'smoke.gdir', l: 'Gravity points', o: [['down', 'Down'], ['up', 'Up'], ['side', 'Sideways']], when: () => L.smoke.adv },
      { s: 'smoke.weight', l: 'Smoke weight', min: 0, max: 1.5, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { s: 'smoke.ambT', l: 'Ambient temperature', min: -1, max: 1, step: 0.05, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.smokeT', l: 'Smoke temperature', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { s: 'smoke.convection', l: 'Convection (warm floor)', min: 0, max: 2, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { s: 'smoke.wind', l: 'Wind speed', min: 0, max: 0.15, step: 0.002, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.windDir', l: 'Wind direction', min: -180, max: 180, step: 1, f: 'deg', when: () => L.smoke.adv },
      { s: 'smoke.currents', l: 'Air currents', min: 0, max: 6, step: 1, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.curStr', l: 'Current strength', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { s: 'smoke.ambient', l: 'Ambient haze (smoke throughout the room)', min: 0, max: 1.5, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { html: '<p class="lbl cygroup">Smoke emitters</p>', when: () => L.smoke.adv },
      { c: 'smoke.editE', l: 'Edit', o: [[0, 'Emitter 1'], [1, 'Emitter 2']], when: () => L.smoke.adv },
      { t: 'smoke.em.0.on', l: 'Emitter 1 on', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { c: 'smoke.em.0.type', l: 'Shape', o: [['point', 'Point'], ['line', 'Line'], ['plane', 'Plane'], ['sphere', 'Sphere'], ['ring', 'Ring'], ['ambient', 'Ambient (warmth only)']], when: () => L.smoke.adv && L.smoke.editE === 0 },
      { c: 'smoke.em.0.dir', l: 'Pushes', o: [['up', 'Up'], ['down', 'Down'], ['side', 'Sideways'], ['forward', 'Forward'], ['center', 'Toward the middle']], when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.x', l: 'Position across', min: 0.05, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.y', l: 'Height', min: 0.03, max: 0.97, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.z', l: 'Position deep', min: 0.05, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.rate', l: 'Emission rate', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.heat', l: 'Heat', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.speed', l: 'Push', min: 0, max: 0.6, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.size', l: 'Size', min: 0.015, max: 0.2, step: 0.005, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.len', l: 'Length / radius', min: 0.05, max: 0.45, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { s: 'smoke.em.0.move', l: 'Wandering', min: 0, max: 1, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.editE === 0 },
      { t: 'smoke.em.1.on', l: 'Emitter 2 on', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { c: 'smoke.em.1.type', l: 'Shape', o: [['point', 'Point'], ['line', 'Line'], ['plane', 'Plane'], ['sphere', 'Sphere'], ['ring', 'Ring'], ['ambient', 'Ambient (warmth only)']], when: () => L.smoke.adv && L.smoke.editE === 1 },
      { c: 'smoke.em.1.dir', l: 'Pushes', o: [['up', 'Up'], ['down', 'Down'], ['side', 'Sideways'], ['forward', 'Forward'], ['center', 'Toward the middle']], when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.x', l: 'Position across', min: 0.05, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.y', l: 'Height', min: 0.03, max: 0.97, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.z', l: 'Position deep', min: 0.05, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.rate', l: 'Emission rate', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.heat', l: 'Heat', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.speed', l: 'Push', min: 0, max: 0.6, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.size', l: 'Size', min: 0.015, max: 0.2, step: 0.005, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.len', l: 'Length / radius', min: 0.05, max: 0.45, step: 0.01, f: 'n', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { s: 'smoke.em.1.move', l: 'Wandering', min: 0, max: 1, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.editE === 1 },
      { html: '<p class="lbl cygroup">Lighting</p>', when: () => L.smoke.adv },
      { c: 'smoke.edit', l: 'Edit', o: [[0, 'Light 1'], [1, 'Light 2'], [2, 'Light 3'], [3, 'Light 4']], when: () => L.smoke.adv && !L.smoke.mem.on },
      { t: 'smoke.lights.0.on', l: 'Light 1 on', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { c: 'smoke.lights.0.type', l: 'Shape', o: [['shaft', 'Window shaft'], ['spot', 'Spotlight'], ['cone', 'Cone'], ['broad', 'Broad'], ['parallel', 'Parallel shafts'], ['sheet', 'Thin sheet']], when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.x', l: 'Position across', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.y', l: 'Height', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.z', l: 'Position deep', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { t: 'smoke.lights.0.aim', l: 'Aim at the middle', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.yaw', l: 'Direction', min: -180, max: 180, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 && !L.smoke.lights[0].aim },
      { s: 'smoke.lights.0.pitch', l: 'Tilt', min: -90, max: 90, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 && !L.smoke.lights[0].aim },
      { s: 'smoke.lights.0.w', l: 'Width', min: 0.05, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.h', l: 'Height of the beam (sheet: thickness)', min: 0.01, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.angle', l: 'Beam angle', min: 3, max: 45, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 && L.smoke.lights[0].type === 'cone' },
      { s: 'smoke.lights.0.period', l: 'Shaft spacing', min: 0.08, max: 0.8, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 && L.smoke.lights[0].type === 'parallel' },
      { s: 'smoke.lights.0.len', l: 'Beam length', min: 0.5, max: 5, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.inten', l: 'Intensity', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.hue', l: 'Color (hue)', min: 0, max: 360, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.0.sat', l: 'Color strength', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.0.soft', l: 'Edge softness', min: 0.005, max: 0.3, step: 0.005, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0 },
      { s: 'smoke.lights.0.aniso', l: 'Forward scattering', min: -0.5, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 0, note: 'Higher: the beam glows brightest when you look toward its light.' },
      { t: 'smoke.lights.1.on', l: 'Light 2 on', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { c: 'smoke.lights.1.type', l: 'Shape', o: [['shaft', 'Window shaft'], ['spot', 'Spotlight'], ['cone', 'Cone'], ['broad', 'Broad'], ['parallel', 'Parallel shafts'], ['sheet', 'Thin sheet']], when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.x', l: 'Position across', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.y', l: 'Height', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.z', l: 'Position deep', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { t: 'smoke.lights.1.aim', l: 'Aim at the middle', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.yaw', l: 'Direction', min: -180, max: 180, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 && !L.smoke.lights[1].aim },
      { s: 'smoke.lights.1.pitch', l: 'Tilt', min: -90, max: 90, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 && !L.smoke.lights[1].aim },
      { s: 'smoke.lights.1.w', l: 'Width', min: 0.05, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.h', l: 'Height of the beam (sheet: thickness)', min: 0.01, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.angle', l: 'Beam angle', min: 3, max: 45, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 && L.smoke.lights[1].type === 'cone' },
      { s: 'smoke.lights.1.period', l: 'Shaft spacing', min: 0.08, max: 0.8, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 && L.smoke.lights[1].type === 'parallel' },
      { s: 'smoke.lights.1.len', l: 'Beam length', min: 0.5, max: 5, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.inten', l: 'Intensity', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.hue', l: 'Color (hue)', min: 0, max: 360, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.1.sat', l: 'Color strength', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.1.soft', l: 'Edge softness', min: 0.005, max: 0.3, step: 0.005, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1 },
      { s: 'smoke.lights.1.aniso', l: 'Forward scattering', min: -0.5, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 1, note: 'Higher: the beam glows brightest when you look toward its light.' },
      { t: 'smoke.lights.2.on', l: 'Light 3 on', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { c: 'smoke.lights.2.type', l: 'Shape', o: [['shaft', 'Window shaft'], ['spot', 'Spotlight'], ['cone', 'Cone'], ['broad', 'Broad'], ['parallel', 'Parallel shafts'], ['sheet', 'Thin sheet']], when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.x', l: 'Position across', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.y', l: 'Height', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.z', l: 'Position deep', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { t: 'smoke.lights.2.aim', l: 'Aim at the middle', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.yaw', l: 'Direction', min: -180, max: 180, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 && !L.smoke.lights[2].aim },
      { s: 'smoke.lights.2.pitch', l: 'Tilt', min: -90, max: 90, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 && !L.smoke.lights[2].aim },
      { s: 'smoke.lights.2.w', l: 'Width', min: 0.05, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.h', l: 'Height of the beam (sheet: thickness)', min: 0.01, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.angle', l: 'Beam angle', min: 3, max: 45, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 && L.smoke.lights[2].type === 'cone' },
      { s: 'smoke.lights.2.period', l: 'Shaft spacing', min: 0.08, max: 0.8, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 && L.smoke.lights[2].type === 'parallel' },
      { s: 'smoke.lights.2.len', l: 'Beam length', min: 0.5, max: 5, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.inten', l: 'Intensity', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.hue', l: 'Color (hue)', min: 0, max: 360, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.2.sat', l: 'Color strength', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.2.soft', l: 'Edge softness', min: 0.005, max: 0.3, step: 0.005, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2 },
      { s: 'smoke.lights.2.aniso', l: 'Forward scattering', min: -0.5, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 2, note: 'Higher: the beam glows brightest when you look toward its light.' },
      { t: 'smoke.lights.3.on', l: 'Light 4 on', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { c: 'smoke.lights.3.type', l: 'Shape', o: [['shaft', 'Window shaft'], ['spot', 'Spotlight'], ['cone', 'Cone'], ['broad', 'Broad'], ['parallel', 'Parallel shafts'], ['sheet', 'Thin sheet']], when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.x', l: 'Position across', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.y', l: 'Height', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.z', l: 'Position deep', min: -2.2, max: 2.2, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { t: 'smoke.lights.3.aim', l: 'Aim at the middle', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.yaw', l: 'Direction', min: -180, max: 180, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 && !L.smoke.lights[3].aim },
      { s: 'smoke.lights.3.pitch', l: 'Tilt', min: -90, max: 90, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 && !L.smoke.lights[3].aim },
      { s: 'smoke.lights.3.w', l: 'Width', min: 0.05, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.h', l: 'Height of the beam (sheet: thickness)', min: 0.01, max: 2, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.angle', l: 'Beam angle', min: 3, max: 45, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 && L.smoke.lights[3].type === 'cone' },
      { s: 'smoke.lights.3.period', l: 'Shaft spacing', min: 0.08, max: 0.8, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 && L.smoke.lights[3].type === 'parallel' },
      { s: 'smoke.lights.3.len', l: 'Beam length', min: 0.5, max: 5, step: 0.05, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.inten', l: 'Intensity', min: 0, max: 3, step: 0.05, f: 'x', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.hue', l: 'Color (hue)', min: 0, max: 360, step: 1, f: 'deg', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.3.sat', l: 'Color strength', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.lights.3.soft', l: 'Edge softness', min: 0.005, max: 0.3, step: 0.005, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3 },
      { s: 'smoke.lights.3.aniso', l: 'Forward scattering', min: -0.5, max: 0.95, step: 0.01, f: 'n', when: () => L.smoke.adv && !L.smoke.mem.on && L.smoke.edit === 3, note: 'Higher: the beam glows brightest when you look toward its light.' },
      { c: 'smoke.mem.planes', l: 'Membrane planes', o: [[1, 'One'], [2, 'Two'], [3, 'Three']], when: () => L.smoke.adv && L.smoke.mem.on },
      { c: 'smoke.mem.orient', l: 'Orientation', o: [['vertical', 'Upright'], ['horizontal', 'Level'], ['tilted', 'Tilted'], ['cross', 'Intersecting']], when: () => L.smoke.adv && L.smoke.mem.on },
      { s: 'smoke.mem.thick', l: 'Sheet thickness', min: 0.008, max: 0.15, step: 0.002, f: 'n', when: () => L.smoke.adv && L.smoke.mem.on },
      { s: 'smoke.mem.rot', l: 'Slow rotation', min: 0, max: 0.1, step: 0.002, f: 'n', when: () => L.smoke.adv && L.smoke.mem.on },
      { s: 'smoke.mem.sweep', l: 'Travel through the volume', min: 0, max: 0.95, step: 0.01, f: 'pct', when: () => L.smoke.adv && L.smoke.mem.on },
      { c: 'smoke.mem.sync', l: 'Travels with', o: [['phrase', 'The phrase (8 bars)'], ['bars', 'Two bars'], ['free', 'Its own time']], when: () => L.smoke.adv && L.smoke.mem.on },
      { s: 'smoke.mem.audio', l: 'Melody moves it', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv && L.smoke.mem.on },
      { s: 'smoke.mem.hue', l: 'Sheet color (hue)', min: 0, max: 360, step: 1, f: 'deg', when: () => L.smoke.adv && L.smoke.mem.on && !(L.chroma.on && L.smoke.col.pal) },
      { s: 'smoke.scat', l: 'Scattering', min: 0.5, max: 20, step: 0.1, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.abs', l: 'Absorption', min: 0, max: 10, step: 0.1, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.shadow', l: 'Shadows in the smoke', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv },
      { s: 'smoke.amb', l: 'Ambient light', min: 0, max: 0.3, step: 0.005, f: 'n', when: () => L.smoke.adv },
      { s: 'smoke.expo', l: 'Exposure', min: 0.2, max: 4, step: 0.05, f: 'x', when: () => L.smoke.adv },
      { html: '<p class="lbl cygroup">Color</p>', when: () => L.smoke.adv },
      { s: 'smoke.col.sep', l: 'Color separation between lights', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv },
      { s: 'smoke.col.spread', l: 'Gradient along each beam', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv },
      { s: 'smoke.col.flow', l: 'Gradient travels', min: 0, max: 0.2, step: 0.002, f: 'n', when: () => L.smoke.adv },
      { t: 'smoke.col.sync', l: 'Travel in time with the beat', when: () => L.smoke.adv },
      { s: 'smoke.col.harmony', l: 'Harmony leans the colors', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.smoke.adv },
      { html: '<p class="lbl cygroup">Music reactivity</p>', when: () => L.smoke.adv },
      { t: 'smoke.mus.on', l: 'Music moves the air', when: () => L.smoke.adv },
      { s: 'smoke.mus.sub', l: 'Sub-bass → strength of the great currents', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.bassline', l: 'Bassline → speed of the sustained currents', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.kick', l: 'Kick → a brief acceleration of the moving air', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.snare', l: 'Snare → a shear in the air', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.mid', l: 'Midrange → the secondary currents', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.melody', l: 'Melody → slowly turns the air', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.treble', l: 'Treble → fine turbulence', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.harmony', l: 'Harmony → warmth and convection', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.energy', l: 'Energy → how lively the air is', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.stereo', l: 'Stereo → left and right currents', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { s: 'smoke.mus.structure', l: 'Song structure → the room slowly changes', min: 0, max: 2, step: 0.05, f: 'pct', when: () => L.smoke.adv && L.smoke.mus.on },
      { html: '<p class="lbl cygroup">Modulation matrix</p><div id="cySmMods"></div>', when: () => L.smoke.adv, init: el => CymOptUI.mountMods(el.querySelector('#cySmMods'), { O: () => ({ engine: 'smoke', mods: smokeModsBox }), changed: () => changed('smoke.mods') }) },
      { html: '<p class="lbl cygroup">Experiment</p><div class="presets"><button class="chip" type="button" id="cySmRand">Randomize (keeps it believable)</button><button class="chip" type="button" id="cySmReset2">Back to the preset</button></div><p class="note">Keep these as they are:</p>', when: () => L.smoke.adv, init: el => {
        el.querySelector('#cySmRand').addEventListener('click', () => { smokeRandom(); toast('A new atmosphere'); });
        el.querySelector('#cySmReset2').addEventListener('click', () => { const p = PRESETS.find(x => x.name === L.preset); if (p) applyPreset(p); }); } },
      { t: 'smoke.locks.physics', l: 'Physics', when: () => L.smoke.adv }, { t: 'smoke.locks.light', l: 'Lighting', when: () => L.smoke.adv }, { t: 'smoke.locks.color', l: 'Color', when: () => L.smoke.adv }, { t: 'smoke.locks.emit', l: 'Emitters', when: () => L.smoke.adv },
    ], () => L.env === 'smoke'],
    ['Plasma Ball', [
      { html: '<p class="note">Lightning in glass. Each filament listens to its own slice of the spectrum, low on one side and high on the other; the bass thickens them and swells the core, beats fork fresh lightning and treble makes them crackle. In VR, bring a controller close to the glass and the nearest filaments reach for it.</p>' },
      { c: 'plasma.palette', l: 'Colors', o: [['classic', 'Classic'], ['neon', 'Neon'], ['fire', 'Fire'], ['ice', 'Ice'], ['aurora', 'Aurora']], when: () => !L.chroma.on },
      { s: 'plasma.count', l: 'Filaments', min: 6, max: 40, step: 1, f: 'n', note: 'The most there can be; quiet music shows fewer.' },
      { t: 'plasma.branches', l: 'Branching filaments' },
      { s: 'plasma.wander', l: 'Wandering', min: 0, max: 2.5, step: 0.01, f: 'x' },
      { s: 'plasma.crackle', l: 'Crackle', min: 0, max: 3, step: 0.01, f: 'x' },
      { s: 'plasma.thick', l: 'Thickness', min: 0.3, max: 3, step: 0.01, f: 'x' },
      { s: 'plasma.beat', l: 'Beat lightning', min: 0, max: 2, step: 0.01, f: 'x' },
      { s: 'plasma.glass', l: 'Glass', min: 0, max: 2, step: 0.01, f: 'x' }
    ], () => L.env === 'plasma'],
    ['Particle Odyssey', [
      { html: '<p class="note">Structures built from particles by the music. Loudness and bass hold them together, beats send shockwaves through them, the melody bends the particles\' paths, and when the music changes the structure scatters and the next one gathers from the debris. Every structure gets new random proportions, so no two journeys are the same.</p>' },
      { btn: 'Next structure', act: () => { const n = nextVariation(); if (n) toast(n); } },
      { c: 'odyssey.change', l: 'Structures change', o: [['music', 'With the music'], ['timer', 'On a timer'], ['manual', 'Only when I ask']], note: 'With the music: on a surge of energy after a while, or every 64 beats or so. In VR the right trigger also moves on.' },
      { s: 'odyssey.every', l: 'Timer', min: 10, max: 180, step: 5, f: 's', when: () => L.odyssey.change === 'timer' },
      { t: 'odyssey.kinds.temple', l: 'Particle temples' }, { t: 'odyssey.kinds.garden', l: 'Celestial gardens' }, { t: 'odyssey.kinds.leviathan', l: 'Cosmic leviathans' },
      { t: 'odyssey.kinds.arch', l: 'Impossible architecture' }, { t: 'odyssey.kinds.well', l: 'Gravity wells' }, { t: 'odyssey.kinds.forest', l: 'Crystal forests' },
      { s: 'odyssey.travel', l: 'Flying speed (off at 0)', min: 0, max: 2.5, step: 0.01, f: 'n', note: 'Moving through space, in meters a second. Off, the structures come to you. In VR the left stick sets this; pull it all the way back to stop.' },
      { t: 'odyssey.musicTravel', l: 'Music sets the flying speed (loud = faster)', when: () => L.odyssey.travel > 0 },
      { s: 'odyssey.scale', l: 'Size of the structures', min: 0.5, max: 2, step: 0.01, f: 'x' },
      { s: 'odyssey.cohesion', l: 'How firmly they hold together', min: 0, max: 2, step: 0.01, f: 'x' },
      { s: 'odyssey.turb', l: 'Swirl', min: 0, max: 2.5, step: 0.01, f: 'x' },
      { s: 'odyssey.shock', l: 'Beat shockwaves', min: 0, max: 2, step: 0.01, f: 'x' },
      { s: 'odyssey.orbit', l: 'Gravity well streams', min: 0, max: 1.5, step: 0.01, f: 'x', note: 'How fast particles stream inward along the well\'s spiral arms. The arms themselves never turn.' },
      { t: 'odyssey.dust', l: 'Drifting dust (shows your motion when flying)' },
      { s: 'odyssey.size', l: 'Particle size', min: 0.4, max: 2.5, step: 0.01, f: 'x' },
      { c: 'odyssey.palette', l: 'Colors', o: Object.keys(CymVis.PALETTES).map(k => [k, k[0].toUpperCase() + k.slice(1)]), when: () => !L.chroma.on },
      { s: 'odyssey.count', l: 'Particles (most)', min: 4096, max: 32768, step: 4096, f: 'n', note: 'The lab lowers this by itself if the headset starts to struggle.' }
    ], () => L.env === 'odyssey'],
    ['Vector Dreamscape', [
      { c: 'vector.palette', l: 'Colors', o: Object.keys(CymVis.PALETTES).map(k => [k, k[0].toUpperCase() + k.slice(1)]), when: () => !L.chroma.on },
      { s: 'vector.travel', l: 'Travel into the tunnel (off at 0)', min: 0, max: 3, step: 0.01, f: 'n', note: 'Moving through space. In VR the left stick sets this speed; pull it all the way back to stop.' },
      { t: 'vector.musicTravel', l: 'Music sets the travel speed (loud = faster)', when: () => L.vector.travel > 0 },
      { t: 'vector.grid', l: 'Floor grid' }, { t: 'vector.wall', l: 'Spectrum wall' }, { t: 'vector.ribbons', l: 'Ribbons' }, { t: 'vector.shapes', l: 'Wire shapes' }, { t: 'vector.tunnel', l: 'Tunnel' },
      { s: 'vector.spin', l: 'Wire shapes turn (off at 0)', min: 0, max: 1.5, step: 0.01, f: 'n' }
    ], () => L.env === 'vector'],
    ['Sound source', [
      { c: 'audio.source', l: 'Source', o: [['gen', 'Tone generator'], ['mic', 'Microphone'], ['file', 'Audio file'], ['bridge', 'PC audio (Bridge)']] },
      { html: `<div class="cybridge">
        <p class="note">Plays and visualizes whatever your Windows PC is playing, through the Flicker Audio Bridge app on the same Wi-Fi. The address and code are remembered, and if the PC's address changes it is found again on its own. <a href="https://github.com/kactus528/flickerapp/releases/tag/bridge-test" target="_blank" rel="noopener">Get the PC app</a>.</p>
        <div class="cysave"><input id="cyBrAddr" placeholder="PC address (or press Find my PC)" inputmode="decimal" autocomplete="off"><input id="cyBrCode" placeholder="Code" maxlength="6" inputmode="numeric" autocomplete="off" style="max-width:6.5em"></div>
        <div class="presets" style="margin-top:8px"><button class="chip" type="button" id="cyBrFind">Find my PC</button><button class="chip" type="button" id="cyBrTest">Test connection</button><button class="chip" type="button" id="cyBrGo">Connect</button><button class="chip" type="button" id="cyBrStop">Disconnect</button></div>
        <div id="cyBrRes" class="cybrres"></div><p class="note" id="cyBrState"></p>
        <p class="note">If the secure address is blocked, open <a id="cyBrCert" target="_blank" rel="noopener">the PC's secure page</a> once, accept the warning, and test again.</p></div>`, when: () => L.audio.source === 'bridge' },
      { c: 'audio.bridgeRoute', l: 'Reach the PC by', o: [['auto', 'Best available'], ['secure', 'Secure address'], ['plain', 'Plain address']], when: () => L.audio.source === 'bridge' },
      { c: 'audio.bridgeTransport', l: 'Send audio as', o: [['stream', 'Stream (48 kHz)'], ['webrtc', 'WebRTC (Opus)']], when: () => L.audio.source === 'bridge' },
      { s: 'audio.bridgeLatency', l: 'Buffer (stream)', min: 30, max: 400, step: 5, f: 'ms', when: () => L.audio.source === 'bridge' && L.audio.bridgeTransport === 'stream', note: 'Smaller reacts sooner; larger rides out Wi-Fi hiccups.' },
      { t: 'audio.bridgeVisOnly', l: 'Visualize only (don\'t play it in the headset)', when: () => L.audio.source === 'bridge' },
      { s: 'audio.bridgeVol', l: 'Headset volume', min: 0, max: 1.5, step: 0.01, f: 'pct', when: () => L.audio.source === 'bridge' && !L.audio.bridgeVisOnly },
      { t: 'sync.on', l: 'Precise timing (lookahead)', when: SYNCABLE, note: 'The music is analyzed before you hear it, and every hit is shown on the frame where its sound reaches you. Works with the PC stream and loaded songs.' },
      { s: 'sync.offset', l: 'Fine-tune timing', min: -150, max: 150, step: 1, f: 'ms', when: () => SYNCABLE() && L.sync.on, note: 'Higher shows the visuals later. Use the timing test: line the brightening up with the ticks.' },
      { btn: 'Timing test (ticks)', act: () => { CymSync.test(!CymSync.testing); toast(CymSync.testing ? 'Ticks twice a second: the picture brightens with each one. Adjust the fine-tuning until they line up, then press again.' : 'Timing test off'); }, when: () => SYNCABLE() && L.sync.on },
      { html: '<p class="note" id="cySyncInfo"></p>', when: () => SYNCABLE() && L.sync.on },
      { html: '<p class="note" id="cyMicNote"></p>' },
      { s: 'audio.pitch', l: 'Tone', min: 30, max: 2000, step: 0.1, f: 'hz', log: true, when: () => L.audio.source === 'gen' },
      { c: 'audio.gmode', l: 'Second tone', o: [['single', 'None'], ['mono', 'Both ears'], ['bin', 'Binaural'], ['iso', 'Isochronic']], when: () => L.audio.source === 'gen', note: 'The app\'s own tone engine. Binaural puts the second tone in the other ear.' },
      { s: 'audio.beat', l: 'Second tone offset', min: 0, max: 600, step: 0.5, f: 'hz', when: () => L.audio.source === 'gen' && L.audio.gmode !== 'single' && L.audio.gmode !== 'iso' },
      { c: 'audio.wave', l: 'Waveform', o: [['sine', 'Sine'], ['triangle', 'Triangle'], ['square', 'Square'], ['sawtooth', 'Saw']], when: () => L.audio.source === 'gen' },
      { s: 'audio.vol', l: 'Volume', min: 0, max: 100, step: 1, f: 'n', when: () => L.audio.source === 'gen' },
      { html: '<div class="cyfile"><label class="chip" for="cyFile">Choose audio file</label><input type="file" id="cyFile" accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a" hidden><span id="cyFileName" class="note">MP3, WAV, OGG or FLAC, played from this device only.</span></div><div id="cyFileCtl" class="cyfilectl" hidden><button class="chip" type="button" id="cyPlay">Play</button><label class="toggle"><input type="checkbox" id="cyLoop" checked> Loop</label><input type="range" id="cySeek" min="0" max="1000" value="0" aria-label="Position"><span class="note" id="cyTime"></span><label class="lblv">Volume <input type="range" id="cyFVol" min="0" max="100" value="80"></label></div>', when: () => L.audio.source === 'file' },
      { s: 'audio.sens', l: 'Input sensitivity', min: 0.1, max: 8, step: 0.1, f: 'x', when: () => L.audio.source !== 'gen' },
      { s: 'audio.gateDb', l: 'Noise gate', min: -100, max: -20, step: 1, f: 'db', when: () => L.audio.source !== 'gen' },
      { s: 'audio.lo', l: 'Listen from', min: 20, max: 1000, step: 1, f: 'hz', log: true },
      { s: 'audio.hi', l: 'Listen up to', min: 200, max: 12000, step: 10, f: 'hz', log: true },
      { s: 'audio.smooth', l: 'Smoothing', min: 0, max: 0.98, step: 0.01, f: 'pct' },
      { t: 'audio.taps', l: 'Beats ripple the dish', when: () => L.audio.source !== 'gen' },
      { s: 'audio.tapStrength', l: 'Beat ripples', min: 0, max: 5, step: 0.1, f: 'x', when: () => L.audio.source !== 'gen' && L.audio.taps }
    ]],
    ['Musical intelligence', [
      { html: '<p class="note">Listens for what the music is doing, not only how loud it is: drums apart from chords and melody, how each sound rises and fades, echoes and space, melody rising or falling, tension and release, silence, two voices answering each other, and phrases that come back. Works with loaded songs and the PC stream (precise timing on).</p>', when: () => SYNCABLE() },
      { t: 'mind.on', l: 'Musical intelligence', when: () => SYNCABLE() && L.sync.on },
      { s: 'mind.expr', l: 'Expressiveness', min: 0.05, max: 1, step: 0.01, f: 'pct', when: MIND, note: 'Lower is more selective: only the sounds that stand out from their surroundings get a reaction.' },
      { s: 'mind.restraint', l: 'Restraint during build-ups', min: 0, max: 1, step: 0.01, f: 'pct', when: MIND, note: 'Holds still and saves its reactions while the music builds, then lets go on the drop.' },
      { s: 'mind.ahead', l: 'Anticipation', min: 0, max: 250, step: 5, f: 'ms', when: MIND, note: 'How early a visual starts gathering itself before a hit it knows is coming. A larger PC-stream buffer gives it more room.' },
      { html: '<p class="lbl cygroup">Interpretations</p>', when: MIND },
      { s: 'mind.maps.envelopes', l: 'Sound shapes (hits rise and fade as the sound does)', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.echo', l: 'Echoes → fading copies', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.tension', l: 'Tension → distortion, resolution → symmetry', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.contour', l: 'Melody rising → expansion, falling → contraction', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.pads', l: 'Pads and chords → slow color fields', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.still', l: 'Silence → stillness', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.call', l: 'Call and response → parts take turns', min: 0, max: 1, step: 0.05, f: 'pct', when: MIND },
      { s: 'mind.maps.motif', l: 'Recurring motifs bring back their colors (experimental)', min: 0, max: 1, step: 1, f: 'pct', when: MIND, note: 'Needs the Chromatic Engine on.' },
      { t: 'mind.learn', l: 'Use what training has learned', when: MIND, note: 'Off: your sliders exactly as set. The lessons are kept either way.' },
      { s: 'mind.maps.scene', l: 'Scene changes (how readily structures change)', min: 0.25, max: 2, step: 0.05, f: 'x', when: MIND },
      { html: '<p class="lbl cygroup">Training</p><p class="note">Rate what the engine does while the music plays: each rating nudges one of its settings for music like this. Every so often it plays two versions of something for a few seconds each and asks which was better. In the headset: A is 👍, B is 👎, and the left-hand panel has the rest.</p><div id="cyTrain"></div>', when: MIND, init: () => paintTrain() },
      { html: '<div class="note" id="cyMindInfo"></div>', when: MIND },
      { html: '<p class="note">Every artwork and the color engine also get these as modulation sources (Kick, its real envelope; Echoes; Tension; Melody rising or falling; Call; Response…).</p>', when: MIND },
    ]],
    ['Coupling', [
      { c: 'couple.mode', l: 'How sound drives it', o: [['direct', 'Direct'], ['dominant', 'Strongest frequency'], ['polyphonic', 'Several frequencies'], ['bands', 'Bands (bass to treble)'], ['map', 'Frequency mapping']] },
      { t: 'couple.squeeze', l: 'Squeeze the music\'s range into the medium\'s best range (artistic)', when: () => L.couple.mode === 'bands' },
      { html: '<p class="note" id="cyCoupleNote"></p>' },
      { s: 'couple.strength', l: 'Coupling strength', min: 0, max: 3, step: 0.05, f: 'x' },
      { s: 'couple.maxN', l: 'Frequencies used', min: 2, max: 8, step: 1, f: 'n', when: () => L.couple.mode === 'polyphonic' },
      { s: 'couple.mapLo', l: 'Audio range from', min: 20, max: 2000, step: 1, f: 'hz', log: true, when: () => L.couple.mode === 'map' || (L.couple.mode === 'bands' && L.couple.squeeze) },
      { s: 'couple.mapHi', l: 'Audio range to', min: 100, max: 12000, step: 10, f: 'hz', log: true, when: () => L.couple.mode === 'map' || (L.couple.mode === 'bands' && L.couple.squeeze) },
      { s: 'couple.simLo', l: 'Simulation range from', min: 2, max: 500, step: 0.5, f: 'hz', log: true, when: () => L.couple.mode === 'map' || (L.couple.mode === 'bands' && L.couple.squeeze) },
      { s: 'couple.simHi', l: 'Simulation range to', min: 5, max: 2000, step: 1, f: 'hz', log: true, when: () => L.couple.mode === 'map' }
    ], () => !isVis()],
    ['View', [
      { s: 'view.mag', l: 'Magnification', min: 0.5, max: 400, step: 0.1, f: 'x', log: true, note: 'Only the view changes; the physics stays the same.' },
      { s: 'view.spin', l: 'Slow orbit (flat screen only, never in VR)', min: 0, max: 0.4, step: 0.01, f: 'n' },
      { s: 'view.speed', l: 'Speed', min: 0.02, max: 1, step: 0.01, f: 'x', log: true },
      { btn: 'Pause / resume', act: () => { live.paused = !live.paused; render(); } },
      { btn: 'Reset view', act: () => { L.view.mag = 1; L.view.yaw = 0.7; L.view.pitch = 0.62; cam.tx = cam.ty = cam.tz = 0; render(); } },
      { html: '<p class="note">Drag to turn, scroll or pinch to magnify, right-drag or two fingers to move around. In VR: grip to grab, both grips to scale, right stick to zoom where you look, A pause, B reset view, X speed, Y panel (hold Y for color mode), left trigger preset, right trigger variation. Click a thumbstick to stop any flicker.</p>' }
    ]],
    ['Material and light', [
      { c: 'look.mat', l: 'Material', o: LIQ_MATS.map(i => [i, MAT_NAMES[i]]), when: () => L.env === 'liquid' },
      { c: 'look.mat', l: 'Look', o: [[9, 'Plate and sand'], [8, 'Scientific'], [3, 'Glowing sand']], when: () => L.env === 'plate' },
      { c: 'look.qty', l: 'Scientific view shows', o: [[0, 'Wave height'], [1, 'Velocity (pressure)'], [2, 'Displacement amplitude']], when: () => L.look.mat === 8 && L.env !== 'volume' },
      { t: 'look.contours', l: 'Contour lines', when: () => L.look.mat === 8 },
      { color: 'look.tint', l: 'Color', when: () => !L.chroma.on }, { color: 'look.tint2', l: 'Second color', when: () => L.env !== 'liquid' && L.env !== 'plate' && !L.chroma.on },
      { color: 'look.sand', l: 'Sand color', when: () => L.env === 'plate' && !L.chroma.on },
      { html: '<p class="note">Colors come from the Chromatic Engine below.</p>', when: () => L.chroma.on },
      { s: 'look.alpha', l: 'Opacity', min: 0.1, max: 1, step: 0.01, f: 'pct', when: () => !isVis() },
      { s: 'look.refl', l: 'Reflectivity', min: 0, max: 1.5, step: 0.01, f: 'pct', when: () => !isVis() },
      { s: 'look.emis', l: 'Emissivity', min: 0, max: 3, step: 0.05, f: 'x', when: () => !isVis() },
      { s: 'look.glow', l: 'Bloom', min: 0, max: 2, step: 0.05, f: 'x' },
      { t: 'look.react', l: 'Color and glow follow the music (artistic, not physics)' },
      { s: 'look.dyn', l: 'Show loudness', min: 0, max: 1, step: 0.05, f: 'pct', note: 'At 0 the picture is always scaled to look its best. Higher keeps loud and quiet passages looking loud and quiet.', when: () => L.env !== 'volume' },
      { s: 'look.height', l: 'Wave height (visual)', min: 0.2, max: 4, step: 0.05, f: 'x', when: () => L.env === 'liquid' || L.env === 'plate' },
      { s: 'look.lightAz', l: 'Light direction', min: -180, max: 180, step: 1, f: 'deg' },
      { s: 'look.lightEl', l: 'Light height', min: 5, max: 90, step: 1, f: 'deg' },
      { c: 'look.bg', l: 'Background', o: [['night', 'Night'], ['void', 'Void'], ['deep', 'Deep water'], ['dawn', 'Dawn'], ['lab', 'Laboratory']] }
    ]],
    ['Artwork', [
      { html: '<p class="note warnc">Optical art can produce strong perceptual effects (apparent motion, shimmer, afterimages) even with no flashing, and some people are sensitive to striped or high-contrast patterns. Use the comfort settings below; they reduce the effects but cannot guarantee safety. Pause or look away at once if anything feels wrong. Flicker stays off here unless you turn it on.</p>' },
      { html: '<span class="lbl">Variation</span><div class="presets" id="cyOptVar"></div>', init: el => { el._var = true; }, refresh: el => {
        const O = L.optic, d = CymOptDefs.ENGINES[O.engine], box = el.querySelector('#cyOptVar'), key = O.engine + d.variants.length;
        if (box.dataset.k !== key) { box.dataset.k = key; box.innerHTML = d.variants.map((n, i) => `<button class="chip" type="button" data-vi="${i}">${n}</button>`).join(''); box.querySelectorAll('[data-vi]').forEach(b => b.addEventListener('click', () => { optPush(); setVariant(+b.dataset.vi); })); }
        box.querySelectorAll('[data-vi]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.vi === (O.v[O.engine] | 0)))); } },
      { c: 'optic.present', l: 'Presentation', o: [['flat', 'Floating artwork'], ['curved', 'Curved panorama'], ['cylinder', 'Cylinder around you'], ['sphere', 'Sphere around you'], ['dome', 'Dome overhead'], ['cone', 'Tunnel cone']], when: () => L.optic.engine !== 'forest', note: 'Every pattern works flat or around you. The surroundings never move you; you stay where you are.' },
      { t: 'optic.spatialLayers', l: 'Hang the layers in space, one behind another (move your head to change the interference)', when: () => L.optic.engine === 'moire' && L.optic.present === 'flat' },
      { html: '<span class="lbl">Solo a layer</span><div class="presets" id="cyOptSolo"></div>', when: () => L.optic.engine === 'moire', refresh: el => {
        const box = el.querySelector('#cyOptSolo'), n = Math.round(L.optic.p.moire.layers); if (box.dataset.n !== String(n)) { box.dataset.n = n;
          box.innerHTML = ['All', 'A', 'B', 'C', 'D', 'E', 'F'].slice(0, n + 1).map((t, i) => `<button class="chip" type="button" data-solo="${i - 1}">${t}</button>`).join('');
          box.querySelectorAll('[data-solo]').forEach(b => b.addEventListener('click', () => { L.optic.solo = +b.dataset.solo; changed('optic.solo'); })); }
        box.querySelectorAll('[data-solo]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.solo === (L.optic.solo ?? -1)))); } },
      { html: `<div class="opbtns"><button class="go" type="button" id="cyOptDisc">Discover</button><button class="chip" type="button" id="cyOptMut">Mutate</button><button class="chip" type="button" id="cyOptUndo">Undo</button><button class="chip" type="button" id="cyOptRedo">Redo</button><button class="chip" type="button" id="cyOptCmp">Compare</button></div>
        <div class="cysave"><input type="number" id="cyOptSeed" placeholder="Seed" min="1"><button class="chip" type="button" id="cyOptRepro">Reproduce seed</button></div>
        <div class="cysave"><input type="text" id="cyOptName" placeholder="Name this discovery" maxlength="40"><button class="chip" type="button" id="cyOptSave">Save</button><button class="chip" type="button" id="cyOptFav">★ Favorite</button></div>`, init: el => {
        const q = s => el.querySelector(s);
        q('#cyOptDisc').addEventListener('click', () => toast(opticDiscover())); q('#cyOptMut').addEventListener('click', () => toast(opticMutate()));
        q('#cyOptUndo').addEventListener('click', optUndo); q('#cyOptRedo').addEventListener('click', optRedo); q('#cyOptCmp').addEventListener('click', optCompare);
        q('#cyOptRepro').addEventListener('click', () => { const v = parseInt(q('#cyOptSeed').value); if (v > 0) toast(opticDiscover(v)); });
        const save = fav => { const name = (fav ? '★ ' : '') + (q('#cyOptName').value.trim() || CymOptDefs.ENGINES[L.optic.engine].name + ' #' + (L.optic.seed || Date.now() % 100000));
          const mine = store.get('gf-cym-mine') || [], cfg = clone(L); delete cfg.perf; cfg.flick.on = false; mine.push({ name, cfg }); store.set('gf-cym-mine', mine); q('#cyOptName').value = ''; renderMine(); toast('Saved: ' + name); };
        q('#cyOptSave').addEventListener('click', () => save(false)); q('#cyOptFav').addEventListener('click', () => save(true)); },
        refresh: el => { const s = el.querySelector('#cyOptSeed'); if (document.activeElement !== s && L.optic.seed) s.value = L.optic.seed; } },
      { s: 'optic.mutation', l: 'Mutation strength', min: 0.05, max: 1, step: 0.01, f: 'pct', note: 'Mutate makes a variation of the current artwork; Discover makes a new one. Locked settings (and a locked palette) stay put. In VR: hold the left trigger to discover, the right to mutate.' },
      { t: 'optic.adv', l: 'Advanced: show every setting' },
      { t: 'optic.freeze', l: 'Freeze the animation' }, { t: 'optic.noAudio', l: 'Ignore the music' },
      { html: '<label class="toggle"><input type="checkbox" id="cyOptLockPal"> Keep the palette when randomizing</label> <label class="toggle"><input type="checkbox" id="cyOptLockVar"> Keep the variation</label>', init: el => {
        const lk = (id, k) => el.querySelector(id).addEventListener('change', e => { const O = L.optic; (O.locks[O.engine] = O.locks[O.engine] || {})[k] = e.target.checked; changed('optic.locks'); });
        lk('#cyOptLockPal', '_palette'); lk('#cyOptLockVar', '_variant'); },
        refresh: el => { const lk = L.optic.locks[L.optic.engine] || {}; el.querySelector('#cyOptLockPal').checked = !!lk._palette; el.querySelector('#cyOptLockVar').checked = !!lk._variant; } },
      { btn: 'Reset this artwork', act: () => { optPush(); const O = L.optic, e = O.engine; O.p[e] = CymOptDefs.defaults(e); O.v[e] = 0; O.mods[e] = CymOptDefs.ENGINES[e].mods(); setVariant(0); toast('Reset'); } }
    ], () => L.env === 'optic'],
    ['Artwork settings', [
      { html: '<p class="note">Double-check what a control does by moving it slowly: in optical art, small changes can transform the whole image. ↺ resets a setting; lock keeps it when randomizing.</p>' },
      { html: '<div></div>', init: el => { optUI.params = CymOptUI.mountParams(el.firstChild, { O: () => L.optic, changed }); } }
    ], () => L.env === 'optic'],
    ['Artwork modulation', [
      { html: '<p class="note">Any source can move any setting: frequency bands, onsets, energy over the last second or ten, stereo, beat-locked or free LFOs, slow randomness, your head, the right controller stick. Each adds to the setting\'s own value and stays inside its limits. Band-based kick, snare and hi-hat detection is approximate.</p>' },
      { html: '<div></div>', init: el => { optUI.mods = CymOptUI.mountMods(el.firstChild, { O: () => L.optic, changed }); } }
    ], () => L.env === 'optic'],
    ['Musical clock', [
      { c: 'clock.mode', l: 'Tempo', o: [['auto', 'Automatic'], ['manual', 'Manual'], ['free', 'Free-running']] },
      { s: 'clock.bpm', l: 'BPM', min: 40, max: 200, step: 0.1, f: 'n', when: () => L.clock.mode !== 'auto', note: 'Automatic uses this speed too, until it hears a steady beat.' },
      { c: 'clock.mult', l: 'Correction', o: [[0.5, 'Half time'], [1, 'As heard'], [2, 'Double time']] },
      { s: 'clock.nudge', l: 'Beat phase', min: -0.5, max: 0.5, step: 0.01, f: 'n' },
      { html: '<button class="chip" type="button" id="cyTap">Tap tempo</button> <span class="note" id="cyClk"></span>', init: el => { el.querySelector('#cyTap').addEventListener('click', () => { CymClock.tap(L.clock); changed('clock.bpm'); });
        setInterval(() => { if (!el.offsetParent) return; const C = CymClock.C, beat = Math.floor(C.ph) % 4;
          el.querySelector('#cyClk').textContent = `${C.bpm.toFixed(1)} BPM (${C.src}), confidence ${Math.round(C.conf * 100)}% ` + '●○○○'.split('').map((_, i) => i === beat ? '●' : '○').join(''); }, 120); } }
    ], () => L.env === 'optic'],
    ['Signals', [
      { html: '<p class="note">How the sound becomes the signals every modulation reads. Each band is measured against its own recent peak, with a floor so silence is never amplified into noise.</p>' },
      { s: 'sig.gain', l: 'Gain', min: -24, max: 24, step: 0.5, f: 'db' }, { s: 'sig.floor', l: 'Noise floor (−200 = off)', min: -200, max: -40, step: 1, f: 'db', note: 'Anything quieter than this counts as silence. Off by default: each band is measured against its own recent peak instead.' },
      { s: 'sig.range', l: 'Dynamic range', min: 12, max: 60, step: 1, f: 'db' }, { t: 'sig.norm', l: 'Dynamic normalization' },
      { s: 'sig.sens', l: 'Sensitivity', min: 0.3, max: 3, step: 0.01, f: 'x' }, { s: 'sig.curve', l: 'Response curve', min: 0.4, max: 2.5, step: 0.01, f: 'x' },
      { s: 'sig.att', l: 'Attack', min: 0, max: 300, step: 1, f: 'ms' }, { s: 'sig.rel', l: 'Release', min: 20, max: 2000, step: 5, f: 'ms' },
      { s: 'sig.min', l: 'Minimum output', min: 0, max: 0.5, step: 0.01, f: 'pct' }, { s: 'sig.max', l: 'Maximum output', min: 0.5, max: 1, step: 0.01, f: 'pct' },
      { html: '<div class="opsig" id="cySigView"></div>', init: el => setInterval(() => { if (!el.offsetParent) return; const S = CymSig.S;
        el.firstChild.innerHTML = ['sub', 'bass', 'lowmid', 'mid', 'upmid', 'treble', 'air', 'rms', 'centroid', 'flux', 'eShort', 'eLong', 'balance', 'width'].map(k => `<div><span>${(CymMod.SOURCES.find(x => x[0] === k) || [k, k])[1]}</span><i class="cyc-meter"><b style="width:${Math.round(Math.min(1, S[k] || 0) * 100)}%"></b></i></div>`).join(''); }, 150) }
    ], () => L.env === 'optic'],
    ['Comfort and performance', [
      { s: 'optic.bright', l: 'Brightness', min: 0.2, max: 1.3, step: 0.01, f: 'pct' }, { s: 'optic.contrast', l: 'Contrast', min: 0.1, max: 1, step: 0.01, f: 'pct' },
      { s: 'optic.densMax', l: 'Pattern density limit', min: 10, max: 200, step: 1, f: 'n' }, { s: 'optic.speedMax', l: 'Maximum animation speed', min: 0.05, max: 1, step: 0.01, f: 'pct' },
      { t: 'optic.reduced', l: 'Reduced motion (slower, gentler reactions)' }, { t: 'optic.lowContrast', l: 'Reduced contrast' }, { t: 'optic.still', l: 'Static pattern (nothing moves)' },
      { c: 'optic.quality', l: 'Quality', o: [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], note: 'Sets the most layers, recursion depth, elements and surface detail. Automatic follows the frame rate, with hysteresis.' },
      { btn: 'Measure every engine', act: () => opticBench() },
      { html: '<div id="cyOptBench"></div>', init: () => setTimeout(renderBench, 0) }
    ], () => L.env === 'optic'],
    ['Frequency lights', [
      { html: '<p class="note">Every particle answers to one frequency between 30 Hz and 16 kHz. It glows while that frequency sounds in the music and goes black when it doesn\'t. In VR the right trigger reaches this as a variation.</p>' },
      { t: 'spark.on', l: 'Frequency lights on' },
      { c: 'spark.assign', l: 'Which particle gets which frequency', o: [['random', 'Scattered'], ['ordered', 'Ordered']], when: () => L.spark.on, note: 'Ordered lays the spectrum across the shape: bass in the middle of the dish and the volume, at the bottom of the swarm and attractors, at the base of each odyssey structure; treble outward and upward.' },
      { s: 'spark.range', l: 'Range', min: 10, max: 60, step: 1, f: 'db', when: () => L.spark.on, note: 'How far below the loudest frequency a particle still glows. Smaller: only the strongest frequencies light up.' },
      { s: 'spark.gain', l: 'Brightness', min: 0.3, max: 3, step: 0.01, f: 'x', when: () => L.spark.on }
    ], sparkOK],
    ['Chromatic Engine', [
      { html: '<p class="note">One color system for every visual: curated or invented palettes that the music plays like an instrument. Color changes never touch brightness unless you allow it, the flicker stays separate, and every change is speed-limited.</p>' },
      { t: 'chroma.on', l: 'Chromatic Engine on' },
      { html: '<div></div>', init: el => CymChroma.ui.mountLibrary(el.firstChild, () => L.chroma, changed) },
      { html: '<div></div>', init: el => CymChroma.ui.mountEditor(el.firstChild, () => L.chroma, changed), when: CHON },
      { c: 'chroma.interp', l: 'Blending between stops', o: [['oklab', 'Perceptual'], ['smooth', 'Smooth'], ['rgb', 'RGB'], ['steps', 'Hard steps']], when: CHON },
      { c: 'chroma.map', l: 'Color mapping', o: CymChroma.MAPS, when: CHON },
      { html: '<p class="note" id="cyMapNote"></p>', when: CHON },
      { s: 'chroma.spread', l: 'Gradient spread', min: 0.25, max: 8, step: 0.05, f: 'x', log: true, when: CHON },
      { s: 'chroma.bands', l: 'Contour bands', min: 2, max: 24, step: 1, f: 'n', when: () => L.chroma.on && L.chroma.map === 'contour' },
      { s: 'chroma.dir', l: 'Gradient direction', min: 0, max: 359, step: 1, f: 'deg', when: () => L.chroma.on && L.chroma.map === 'directional' },
      { s: 'chroma.iri', l: 'Iridescence', min: 0, max: 2, step: 0.05, f: 'x', when: CHON },
      { s: 'chroma.shift', l: 'Gradient position', min: 0, max: 1, step: 0.01, f: 'pct', when: CHON },
      { s: 'chroma.hue', l: 'Hue rotation', min: -180, max: 180, step: 1, f: 'deg', when: CHON },
      { s: 'chroma.sat', l: 'Saturation', min: 0, max: 2, step: 0.01, f: 'pct', when: CHON },
      { s: 'chroma.cycle', l: 'Color cycling (off at 0)', min: -6, max: 6, step: 0.1, f: 'cpm', when: CHON },
      { c: 'chroma.morph', l: 'Palette morphing', o: [['off', 'Manual'], ['drift', 'Slow drift'], ['energy', 'With the music'], ['journey', 'Journey through every palette']], when: CHON },
      { s: 'chroma.blend', l: 'Blend toward the second palette', min: 0, max: 1, step: 0.01, f: 'pct', when: () => L.chroma.on && L.chroma.morph === 'off' },
      { s: 'chroma.morphMins', l: 'Morph cycle', min: 0.5, max: 20, step: 0.5, f: 'min', when: () => L.chroma.on && (L.chroma.morph === 'drift' || L.chroma.morph === 'journey') },
      { t: 'chroma.lumaLock', l: 'Accent flashes keep brightness steady', when: CHON },
      { t: 'chroma.evenL', l: 'Even brightness (every color equally bright)', when: CHON },
      { s: 'chroma.level', l: 'Brightness', min: 0.3, max: 0.95, step: 0.01, f: 'pct', when: () => L.chroma.on && L.chroma.evenL },
      { s: 'chroma.rate', l: 'Fastest color change', min: 0.2, max: 2.4, step: 0.05, f: 'n', note: 'How quickly any color may move. Even the top of the range keeps color swings under about three a second.', when: CHON },
      { html: '<p class="note">In VR: hold Y for color mode. The right stick turns hue (sideways) and saturation (up and down); flick the left stick sideways for the next mapping, up and down to slide the colors; right trigger next palette, left trigger a new one, A morphing, X music on or off, B flowing color on or off (hold B to reset). While the color flows, the left stick up and down sets its speed. Outside color mode, holding the right trigger also changes palette and holding the left invents one.</p>' }
    ]],
    ['Flowing color', [
      { html: '<p class="note">Colors travel through the structure itself: outward through the dish and the volume, along every trace and line, around an attractor\'s loops, through the cells of Living Geometry. Different parts show different colors at once, like the music moving through it.</p>' },
      { t: 'chroma.flow.on', l: 'Flowing color on' },
      { s: 'chroma.flow.speed', l: 'Flow speed', min: 0.002, max: 1.2, step: 0.001, f: 'cyc', log: true, when: FLOW, note: 'From a cycle every eight minutes to a quick ripple. Capped so colors never pass any point more than a couple of times a second.' },
      { c: 'chroma.flow.dir', l: 'Direction', o: [['fwd', 'Forward'], ['rev', 'Reverse'], ['bi', 'Both ways from the middle']], when: FLOW },
      { c: 'chroma.flow.mode', l: 'Flow', o: [['cont', 'Continuous'], ['osc', 'Oscillating'], ['radial', 'Outward / inward']], when: FLOW, note: 'Outward / inward ignores the structure and spreads from the center: forward is outward, reverse inward.' },
      { s: 'chroma.flow.reps', l: 'Gradient repetitions', min: 1, max: 16, step: 1, f: 'n', when: FLOW },
      { s: 'chroma.flow.shape', l: 'Gradient spread', min: 0.3, max: 3, step: 0.01, f: 'x', log: true, when: FLOW, note: 'Below 1 the colors blend in long soft passages; above 1 the palette\'s outer colors widen into bands with quicker changes between them.' },
      { c: 'chroma.flow.sync', l: 'Tempo sync (one full cycle every…)', o: [[0, 'Off'], [1, '1 beat'], [2, '2'], [4, '4'], [8, '8'], [16, '16'], [32, '32'], [64, '64 beats']], when: FLOW },
      { html: '<p class="note" id="cyBpm"></p>', when: () => L.chroma.on && L.chroma.flow.on && L.chroma.flow.sync > 0 },
      { s: 'chroma.flow.audio', l: 'Music drives the speed', min: 0, max: 2, step: 0.05, f: 'x', when: FLOW, note: 'Louder passages flow faster, quiet ones slow down. Off at 0.' },
      { s: 'chroma.flow.phase', l: 'Phase offset', min: 0, max: 1, step: 0.01, f: 'pct', when: FLOW },
      { t: 'chroma.flow.pause', l: 'Pause the flow (the visual keeps moving)', when: FLOW }
    ], CHON],
    ['Color modulation', [
      { html: '<p class="note">Any feature of the sound can move any color setting, each with its own depth (negative turns it around), attack, release and smoothing. The bar beside each slot shows it moving.</p>' },
      { t: 'chroma.modsOn', l: 'Music moves the colors' },
      { html: '<div></div>', init: el => CymChroma.ui.mountMods(el.firstChild, () => L.chroma, changed) },
      { s: 'chroma.lfo', l: 'LFO rate', min: 0.01, max: 2, step: 0.01, f: 'hz2', log: true },
      { s: 'chroma.rnd', l: 'Slow random rate', min: 0.005, max: 0.5, step: 0.005, f: 'hz2', log: true }
    ], CHON],
    ['Palette generator', [
      { c: 'chroma.gen.harmony', l: 'Harmony', o: [['analogous', 'Analogous'], ['complementary', 'Complementary'], ['triadic', 'Triadic'], ['split', 'Split-complementary'], ['tetradic', 'Tetradic'], ['mono', 'Monochrome']] },
      { c: 'chroma.gen.bias', l: 'Temperature', o: [['any', 'Any'], ['warm', 'Warm'], ['cool', 'Cool']] },
      { c: 'chroma.gen.style', l: 'Character', o: [['neon', 'Neon'], ['pastel', 'Pastel'], ['earthy', 'Earthy'], ['jewel', 'Jewel tones'], ['deep', 'Dark to light'], ['any', 'Surprise me']] },
      { c: 'chroma.gen.order', l: 'Order', o: [['ramp', 'Dark to light'], ['free', 'Free']] },
      { s: 'chroma.gen.n', l: 'Colors (complexity)', min: 2, max: 8, step: 1, f: 'n' },
      { btn: 'Randomize (locked colors stay)', cls: 'go', act: () => { CymChroma.randomize(L.chroma); L.chroma.on = true; changed('chroma.custom'); CymChroma.ui.renderLibrary(); CymChroma.ui.refreshEditor(true); } },
      { s: 'chroma.gen.evolve', l: 'Evolve (changes per minute, off at 0)', min: 0, max: 12, step: 0.5, f: 'n', note: 'Slowly turns one unlocked color of your working palette into a new one, over and over. Lock a stop in the editor to keep it.' },
      { html: '<div></div>', init: el => CymChroma.ui.mountLibTools(el.firstChild, () => L.chroma, changed) }
    ], CHON],
    ['Illumination and flicker', [
      { c: 'illum.mode', l: 'Illumination', o: [['continuous', 'Continuous'], ['local', 'Lit crests'], ['strobe', 'Strobe (phase-locked)'], ['drift', 'Drifting phase'], ['pattern', 'Light patterns']] },
      { html: '<p class="note" id="cyIllumNote"></p>' },
      { s: 'illum.phase', l: 'Strobe phase', min: 0, max: 360, step: 1, f: 'deg', when: () => L.illum.mode === 'strobe' || L.illum.mode === 'drift' },
      { s: 'illum.drift', l: 'Phase drift', min: -90, max: 90, step: 1, f: 'dps', when: () => L.illum.mode === 'drift', note: 'Positive: waves crawl forward. Negative: they seem to run backward.' },
      { c: 'illum.pat', l: 'Pattern', o: [[1, 'Ripples'], [2, 'Layered rings'], [3, 'Spiral']], when: () => L.illum.mode === 'pattern' },
      { s: 'illum.patAmt', l: 'Pattern strength', min: 0.05, max: 0.8, step: 0.01, f: 'pct', when: () => L.illum.mode === 'pattern' },
      { t: 'flick.on', l: 'Flashing light (off by default)' },
      { html: '<p class="note warnc" id="cyFlickWarn">Flashing light can trigger seizures in people with photosensitive epilepsy, including people who don\'t know they have it. Stop at once if you feel unwell. Press Esc, double-tap, or click a thumbstick in VR to stop it instantly. The strobe and drifting-phase modes above look stroboscopic without any flashing.</p>', when: () => L.flick.on },
      { s: 'flick.hz', l: 'Flicker rate', min: 3, max: 16, step: 0.5, f: 'hz', when: () => L.flick.on },
      { c: 'flick.hz', l: 'Gamma', o: [[40, '40 Hz'], [45, '45 Hz'], [60, '60 Hz']], when: () => L.flick.on },
      { s: 'flick.duty', l: 'Duty cycle', min: 0.1, max: 0.9, step: 0.05, f: 'pct', when: () => L.flick.on },
      { s: 'flick.intensity', l: 'Intensity', min: 0.05, max: 0.6, step: 0.01, f: 'pct', when: () => L.flick.on, note: 'How far the light dims between flashes. Capped at 60%.' },
      { s: 'flick.phase', l: 'Flicker phase', min: 0, max: 359, step: 1, f: 'deg', when: () => L.flick.on },
      { c: 'flick.target', l: 'Flashes', o: [['scene', 'Whole scene'], ['geometry', 'Lit crests only']], when: () => L.flick.on && L.illum.mode === 'local' }
    ]],
    ['Meditation', [
      { c: 'med.sweep', l: 'Frequency movement', o: [['off', 'Hold'], ['glide', 'Slow sweep'], ['harmonic', 'Harmonic steps']], note: 'Moves the tone generator.' },
      { s: 'med.lo', l: 'From', min: 30, max: 1000, step: 1, f: 'hz', log: true, when: () => L.med.sweep !== 'off' },
      { s: 'med.hi', l: 'To', min: 40, max: 2000, step: 1, f: 'hz', log: true, when: () => L.med.sweep === 'glide' },
      { s: 'med.period', l: 'Cycle length', min: 20, max: 600, step: 5, f: 's', when: () => L.med.sweep !== 'off' },
      { s: 'med.trans', l: 'Transition time', min: 0.5, max: 30, step: 0.5, f: 's', when: () => L.med.sweep !== 'off' },
      { t: 'med.breath', l: 'Breathe with it (your breath pattern from Basic settings shapes the drive and light)' },
      { s: 'med.mins', l: 'Session length', min: 1, max: 90, step: 1, f: 'min' },
      { btn: 'Begin meditation (hides the interface)', act: () => startMeditation(), cls: 'go' }
    ]],
    ['Presets', [
      { html: '<div id="cyLists" class="cylists"></div><div class="rsets" id="cyPresets"></div><div class="cysave"><input type="text" id="cyName" placeholder="Name this setup" maxlength="40"><button class="chip" id="cySave" type="button">Save</button></div><div id="cyMine" class="presets"></div>' }
    ]],
    ['Performance', [
      { c: 'perf.res', l: 'Simulation resolution', o: [[128, '128'], [192, '192'], [256, '256'], [384, '384']] },
      { c: 'perf.quality', l: 'Quality', o: [['auto', 'Adaptive'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] },
      { t: 'perf.diag', l: 'Show diagnostics' },
      { html: '<p class="note">Experimental full 3D fluid (droplets, splashing) isn\'t in this version. The height-field solver above is the core.</p>' }
    ]]
  ];
  let built = false;
  function build() {
    if (built) return; built = true;
    const root = $('#cyControls');
    SPEC.forEach(([title, rows, when], si) => {
      const d = document.createElement('details'); d.className = 'cysec'; d.dataset.si = si; if (si <= 1 || title === 'Sound source') d.open = true;
      d.innerHTML = `<summary>${title}</summary>`;
      const box = document.createElement('div'); box.className = 'controls'; d.append(box);
      rows.forEach((r, ri) => {
        const el = document.createElement('div'); el.className = 'row'; el.dataset.ri = ri;
        const id = 'cy_' + si + '_' + ri;
        if (r.s) el.innerHTML = `<label for="${id}">${r.l} <output id="${id}o"></output></label><input type="range" id="${id}" min="0" max="1000" step="1">${r.note ? `<p class="note">${r.note}</p>` : ''}`;
        else if (r.c) el.innerHTML = `<span class="lbl">${r.l}</span><div class="presets" role="group">${r.o.map(([v, n]) => `<button class="chip" type="button" data-cyv="${v}">${n}</button>`).join('')}</div>${r.note ? `<p class="note">${r.note}</p>` : ''}`;
        else if (r.t) el.innerHTML = `<label class="toggle"><input type="checkbox" id="${id}"> ${r.l}</label>`;
        else if (r.color) el.innerHTML = `<label for="${id}">${r.l}</label><input type="color" id="${id}">`;
        else if (r.btn) el.innerHTML = `<button class="${r.cls || 'chip'}" type="button" id="${id}">${r.btn}</button>`;
        else el.innerHTML = r.html;
        el._r = r; box.append(el);
        if (r.init) r.init(el);
        const inp = el.querySelector('input[type=range]');
        if (inp) inp.addEventListener('input', () => { set(r.s, fromSlider(r, +inp.value)); changed(r.s); });
        el.querySelectorAll('[data-cyv]').forEach(b => b.addEventListener('click', () => {
          let v = b.dataset.cyv; v = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
          if (r.c === 'flick.hz' && !flickerOK()) return;
          if (r.c === 'liquid.fluid') setFluid(v, true);
          set(r.c, v); changed(r.c);
        }));
        const cb = el.querySelector('input[type=checkbox]');
        if (cb) cb.addEventListener('change', () => { if (r.t === 'flick.on' && cb.checked && !flickerOK()) { cb.checked = false; return; } set(r.t, cb.checked); changed(r.t); });
        const col = el.querySelector('input[type=color]'); if (col) col.addEventListener('input', () => { set(r.color, col.value); changed(r.color); });
        if (r.btn) el.querySelector('button').addEventListener('click', r.act);
      });
      root.append(d);
    });
    $('#cyFile')?.addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const el = CymAudio.loadFile(f); $('#cyFileName').textContent = f.name; el.volume = $('#cyFVol').value / 100;
      applySource().then(() => el.play().catch(() => {})); renderFile();
    });
    $('#cySave').addEventListener('click', () => {
      const name = $('#cyName').value.trim() || 'My setup ' + new Date().toLocaleDateString();
      const mine = store.get('gf-cym-mine') || []; const c = clone(L); delete c.perf; c.flick.on = false;
      mine.push({ name, cfg: c }); store.set('gf-cym-mine', mine); $('#cyName').value = ''; renderMine(); toast('Saved: ' + name);
    });
    $('#cyEnterVR').addEventListener('click', enterVR);
    const addr = $('#cyBrAddr'), code = $('#cyBrCode');
    addr.value = L.audio.bridgeAddr || ''; code.value = L.audio.bridgeCode || '';
    // Editing the address or code updates any connection in progress, and a stalled one tries again with them.
    const brEdit = () => { CymBridge.update({ addr: L.audio.bridgeAddr, code: L.audio.bridgeCode }); clearTimeout(brEdit.t);
      if (L.audio.source === 'bridge' && CymBridge.S.state === 'error' && L.audio.bridgeAddr && L.audio.bridgeCode.length >= 4) brEdit.t = setTimeout(bridgeConnect, 800); };
    addr.addEventListener('input', () => { L.audio.bridgeAddr = addr.value.trim(); changed('audio.bridgeAddr'); brEdit(); });
    code.addEventListener('input', () => { L.audio.bridgeCode = code.value.trim(); changed('audio.bridgeCode'); brEdit(); });
    $('#cyBrTest').addEventListener('click', async () => {
      const res = $('#cyBrRes'); res.textContent = 'Testing…';
      const r = await CymBridge.test(L.audio.bridgeAddr, L.audio.bridgeCode);
      res.innerHTML = r.map(x => `<div><span class="${x.ok ? 'okc' : 'warnc'}">${x.ok ? '✓' : '✗'}</span> ${x.name}${x.ok ? '' : ' <span class="note">(' + String(x.why).replace(/</g, '&lt;') + ')</span>'}</div>`).join('');
      bridgeUI();
    });
    $('#cyBrGo').addEventListener('click', async () => { await CymAudio.resume(); if (L.audio.source !== 'bridge') { L.audio.source = 'bridge'; changed('audio.source'); } else bridgeConnect(); });
    $('#cyBrStop').addEventListener('click', () => CymBridge.disconnect());
    $('#cyBrFind').addEventListener('click', async () => { await CymAudio.resume(); if (L.audio.source !== 'bridge') { L.audio.source = 'bridge'; changed('audio.source'); } bridgeFind(); });
    CymBridge.on(bridgeUI);
    $('#cyStart').addEventListener('click', async () => { await CymAudio.resume(); await applySource(); $('#cyStart').hidden = true; });
    // orbit / zoom / pan on the canvas
    const cv = $('#cyCanvas'), pts = new Map();
    cv.addEventListener('pointerdown', e => { cam.dragging = true; cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey });
      const now = performance.now(); if (live.medOn && now - (cam.lastTap || 0) < 350) endMeditation(false); cam.lastTap = now; });
    cv.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], before = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY;
        const after = Math.hypot(a.x - b.x, a.y - b.y); if (before > 0) zoomFlat(after / before);
        pan(dx / 2, dy / 2); return;
      }
      p.x = e.clientX; p.y = e.clientY;
      if (p.b === 2 || p.sh) pan(dx, dy);
      else { L.view.yaw -= dx * 0.008; L.view.pitch = Math.max(-1.45, Math.min(1.5, L.view.pitch + dy * 0.008)); }
    });
    const up = e => { pts.delete(e.pointerId); cam.dragging = pts.size > 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomFlat(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    document.addEventListener('keydown', e => {
      if (!running) return;
      if (e.key === 'Escape') { if (L.flick.on) { L.flick.on = false; changed('flick.on'); toast('Flicker off'); } if (live.medOn) endMeditation(false); }
      if (e.key === ' ' && e.target === document.body) { e.preventDefault(); live.paused = !live.paused; }
    });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && live.medOn) endMeditation(false); });
  }
  function zoomFlat(k) { L.view.mag = Math.max(0.5, Math.min(400, L.view.mag * k)); renderVals(); }
  function pan(dx, dy) {
    const s = 3.1 / L.view.mag / 600, c = Math.cos(L.view.yaw), sn = Math.sin(L.view.yaw);
    cam.tx = Math.max(-1.2, Math.min(1.2, cam.tx - (dx * c - dy * sn * Math.sin(L.view.pitch)) * s));
    cam.tz = Math.max(-1.2, Math.min(1.2, cam.tz + (dx * sn + dy * c * Math.sin(L.view.pitch)) * s));
  }
  // flicker in the lab asks the same question as the rest of the app, once
  function flickerOK() {
    if (store.get('gf-cym-flick-ok')) return true;
    if (!confirm('Flashing light can trigger seizures in people with photosensitive epilepsy, including people who don\'t know they have it.\n\nUse it only if you have no history of seizures or epilepsy, and stop at once if you feel unwell.\n\nTurn on flashing light?')) return false;
    store.set('gf-cym-flick-ok', Date.now()); return true;
  }
  const toSlider = (r, v) => r.log ? Math.round(Math.log(v / r.min) / Math.log(r.max / r.min) * 1000) : Math.round((v - r.min) / (r.max - r.min) * 1000);
  const fromSlider = (r, x) => { let v = r.log ? r.min * Math.pow(r.max / r.min, x / 1000) : r.min + (r.max - r.min) * x / 1000; return Math.round(v / r.step) * r.step; };
  function renderVals() {
    $$('#cyControls .row').forEach(el => {
      const r = el._r; if (!r || !r.s) return;
      const inp = el.querySelector('input'), v = get(r.s);
      if (document.activeElement !== inp) inp.value = toSlider(r, v);
      el.querySelector('output').textContent = (FMT[r.f] || String)(+(+v).toFixed(4));
    });
  }
  function render() {
    if (!built) return;
    $$('#cyControls .cysec').forEach(d => { const sec = SPEC[+d.dataset.si]; d.hidden = !!(sec[2] && !sec[2]()); });
    $$('#cyControls .row').forEach(el => {
      const r = el._r; if (!r) return;
      el.hidden = !!(r.when && !r.when());
      if (r.c) el.querySelectorAll('[data-cyv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cyv) === String(get(r.c))));
      if (r.t) el.querySelector('input').checked = !!get(r.t);
      if (r.color) el.querySelector('input').value = get(r.color);
    });
    renderVals();
    $$('#cyControls .row').forEach(el => { const r = el._r; if (r && r.refresh && !el.hidden) r.refresh(el); });
    if (L.env === 'optic') { optUI.params?.refresh(); optUI.mods?.refresh(); }
    CymChroma.ui.refresh();
    const mn = $('#cyMapNote'); if (mn) mn.textContent = {
      natural: 'Each visual\'s own quantity picks the color: wave height, chemical concentration, trail age, particle speed.',
      height: 'Peaks and valleys get different colors.', energy: 'Color follows motion and intensity: still parts at one end of the palette, the busiest at the other.',
      contour: 'Bands of color with bright lines along the boundaries.', radial: 'Rings of color outward from the center.', spherical: 'Shells of color by distance from the center, in all three dimensions.',
      directional: 'A gradient across the scene in the direction you choose.', iridescent: 'Color shifts with the viewing angle, like oil on water. Move your head in VR.',
      diffraction: 'A holographic foil: narrow bright bands that sweep as the angle changes.' }[L.chroma.map] || '';
    const cn = $('#cyCoupleNote'); if (cn) cn.textContent = {
      direct: 'Physically modeled: the medium is shaken by the whole sound (its strongest 8 partials), every frequency scaled by the same factor so the waveform\'s shape is kept.',
      dominant: 'Physically modeled: the strongest frequency alone shakes the medium (scaled).', polyphonic: 'Physically modeled: several detected frequencies shake the medium at once and interfere.',
      map: 'Artistic mapping: the audio range is squeezed onto the simulation range on a log scale. Musical ratios survive only when both ranges span the same number of octaves.' }[L.couple.mode];
    const iN = $('#cyIllumNote'); if (iN) iN.textContent = {
      continuous: 'Steady light.', local: 'The highest crests light up from within.',
      strobe: 'The screen can\'t truly strobe at the wave\'s frequency, so the lab samples the simulation at one phase of every drive cycle instead. Moving waves appear to stand still. No flashing.',
      drift: 'Sampling phase moves slowly, so the frozen waves crawl forward or backward. No flashing.',
      pattern: 'The app\'s light patterns play on the space around the experiment.' }[L.illum.mode];
    $('#cyPause') && ($('#cyPause').textContent = live.paused ? 'Resume' : 'Pause');
    renderFile();
  }
  function renderFile() { const c = $('#cyFileCtl'); if (c) c.hidden = !(CymAudio.file && L.audio.source === 'file'); }
  // ---------- favorites and your own lists ----------
  // Lists hold preset names (built-in or your saved setups). Favorites always exists; you can add as many more as you like.
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const Lists = {
    get() { const d = store.get('gf-lists'); return d && Array.isArray(d.lists) && d.lists.length ? d : { lists: [{ id: 'fav', name: 'Favorites', items: [] }] }; },
    save(d) { store.set('gf-lists', d); paintLists(); },
    of(name) { return this.get().lists.filter(l => l.items.includes(name)); },
    toggle(id, name) { const d = this.get(), l = d.lists.find(x => x.id === id); if (!l) return false; const i = l.items.indexOf(name); if (i >= 0) l.items.splice(i, 1); else l.items.push(name); this.save(d); return i < 0; },
    create(name, first) { const d = this.get(), id = 'l' + Date.now().toString(36); d.lists.push({ id, name: name || 'List ' + (d.lists.length + 1), items: first ? [first] : [] }); this.save(d); return id; },
    rename(id, name) { const d = this.get(), l = d.lists.find(x => x.id === id); if (l && name) { l.name = name; this.save(d); } },
    remove(id) { const d = this.get(); d.lists = d.lists.filter(x => x.id !== id || x.id === 'fav'); this.save(d); },
  };
  const presetByName = n => PRESETS.find(p => p.name === n) || (store.get('gf-cym-mine') || []).find(m => m.name === n);
  function paintLists() {   // hearts on the cards, the lists section, and the VR panel
    document.querySelectorAll('.cyheart[data-n]').forEach(h => { const on = Lists.of(h.dataset.n).length > 0; h.classList.toggle('on', on); h.textContent = on ? '♥' : '♡'; });
    const box = $('#cyLists'); if (box) {
      const d = Lists.get();
      box.innerHTML = '<p class="lbl cygroup">Favorites and lists</p>' + d.lists.map(l => `<div class="cylist" data-id="${l.id}"><div class="cylisth"><strong>${esc(l.name)}</strong> <span class="note">${l.items.length}</span>
        <button class="chip sm" data-a="ren" type="button">Rename</button>${l.id === 'fav' ? '' : '<button class="chip sm" data-a="del" type="button">Delete list</button>'}</div>
        <div class="presets">${l.items.length ? l.items.map(n => `<span class="cymine"><button class="chip" type="button" data-a="go" data-n="${esc(n)}">${esc(n)}</button><button class="chip" type="button" data-a="out" data-n="${esc(n)}" aria-label="Remove from list">×</button></span>`).join('') : '<span class="note">Tap ♡ on any preset to keep it here.</span>'}</div></div>`).join('')
        + '<button class="chip" type="button" id="cyNewList">+ New list</button>';
      box.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => {
        const id = b.closest('.cylist').dataset.id, n = b.dataset.n, a = b.dataset.a;
        if (a === 'go') { const p = presetByName(n); if (p) { applyPreset(p); toast(n); } else toast('That preset no longer exists'); }
        else if (a === 'out') Lists.toggle(id, n);
        else if (a === 'ren') { const nm = prompt('Name this list', Lists.get().lists.find(x => x.id === id).name); if (nm) Lists.rename(id, nm.trim().slice(0, 40)); }
        else if (a === 'del' && confirm('Delete this list? The presets themselves stay.')) Lists.remove(id);
      }));
      $('#cyNewList').addEventListener('click', () => { const nm = prompt('Name the new list'); if (nm !== null) Lists.create(nm.trim().slice(0, 40)); });
    }
    if (xrMode) drawHud();
  }
  // the heart: tap it and choose which lists keep this preset
  function heartPop(anchor, name) {
    document.querySelector('.cylistpop')?.remove();
    const pop = document.createElement('div'); pop.className = 'cylistpop';
    const draw = () => { const d = Lists.get();
      pop.innerHTML = `<p class="lbl">Keep “${esc(name)}” in…</p>` + d.lists.map(l => `<label class="cyck"><input type="checkbox" data-id="${l.id}" ${l.items.includes(name) ? 'checked' : ''}> ${esc(l.name)}</label>`).join('')
        + `<div class="cysave"><input type="text" placeholder="New list name" maxlength="40"><button class="chip" type="button" data-a="new">Add</button></div><button class="chip" type="button" data-a="done">Done</button>`;
      pop.querySelectorAll('input[type=checkbox]').forEach(c => c.addEventListener('change', () => Lists.toggle(c.dataset.id, name)));
      const nm = pop.querySelector('input[type=text]'), add = () => { Lists.create(nm.value.trim().slice(0, 40), name); draw(); };
      pop.querySelector('[data-a=new]').addEventListener('click', add); nm.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
      pop.querySelector('[data-a=done]').addEventListener('click', () => pop.remove()); };
    draw(); anchor.closest('.rset, .cymine').after(pop);
    if (!Lists.of(name).length) { Lists.toggle('fav', name); draw(); toast('Added to Favorites: choose other lists too, or Done'); }   // one tap favorites it right away
  }
  const heartHTML = n => `<span class="cyheart" role="button" tabindex="0" data-n="${esc(n)}" aria-label="Keep in a list">♡</span>`;
  function wireHeart(h) { const go = e => { e.stopPropagation(); e.preventDefault(); heartPop(h, h.dataset.n); }; h.addEventListener('click', go); h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); }); }
  function buildPresetCards() {
    const box = $('#cyPresets'); if (!box || box.childElementCount) { renderMine(); paintLists(); return; }
    for (const [g, title] of [['music', 'For music'], ['explore', 'Explore']]) {
      const h = document.createElement('p'); h.className = 'lbl cygroup'; h.textContent = title; box.append(h);
      PRESETS.filter(p => p.group === g).forEach(p => { const b = document.createElement('button'); b.type = 'button'; b.className = 'rset'; b.innerHTML = `<strong>${p.name}</strong><span>${p.note}</span>${heartHTML(p.name)}`;
        b.addEventListener('click', () => { applyPreset(p); toast(p.name); }); wireHeart(b.querySelector('.cyheart')); box.append(b); });
    }
    renderMine(); paintLists();
  }
  function renderMine() {
    const box = $('#cyMine'); if (!box) return; box.innerHTML = '';
    (store.get('gf-cym-mine') || []).forEach((m, i) => {
      const w = document.createElement('span'); w.className = 'cymine';
      w.innerHTML = `<button class="chip" type="button">${m.name.replace(/</g, '&lt;')}</button>${heartHTML(m.name)}<button class="chip" type="button" aria-label="Delete ${m.name.replace(/"/g, '')}">×</button>`;
      wireHeart(w.querySelector('.cyheart'));
      w.children[0].addEventListener('click', () => applyPreset({ name: m.name, cfg: m.cfg }));
      w.children[2].addEventListener('click', () => { const mine = store.get('gf-cym-mine') || []; mine.splice(i, 1); store.set('gf-cym-mine', mine); renderMine(); });
      box.append(w);
    });
  }
  // file transport controls (play/pause, loop, seek, volume)
  function fileCtl() {
    const el = () => CymAudio.file;
    $('#cyPlay').addEventListener('click', () => { const f = el(); if (!f) return; f.paused ? f.play() : f.pause(); });
    $('#cyLoop').addEventListener('change', e => { const f = el(); if (f) f.loop = e.target.checked; });
    $('#cySeek').addEventListener('input', e => { const f = el(); if (f && f.duration) f.currentTime = f.duration * e.target.value / 1000; });
    $('#cyFVol').addEventListener('input', e => { const f = el(); if (f) f.volume = e.target.value / 100; });
    setInterval(() => { const f = el(); if (!f || !running) return; $('#cyPlay').textContent = f.paused ? 'Play' : 'Pause';
      if (f.duration && document.activeElement !== $('#cySeek')) $('#cySeek').value = f.currentTime / f.duration * 1000;
      $('#cyTime').textContent = f.duration ? `${fmtT(f.currentTime)} / ${fmtT(f.duration)}` : ''; }, 250);
  }
  const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  function setup() {
    build(); fileCtl();
    const scr = $('.screen[data-screen="lab"]');
    new MutationObserver(() => { if (scr.hidden && running) close(); else if (!scr.hidden && !running) open(); }).observe(scr, { attributes: true, attributeFilter: ['hidden'] });
    $('#cyPause')?.addEventListener('click', () => { live.paused = !live.paused; render(); });
    $('#cyMeditate')?.addEventListener('click', startMeditation);
  }
  return { setup, L, PRESETS, applyPreset, live, open, close, get gl() { return gl; }, enterVR, startMeditation, endMeditation, _test: { vr, xrFrame, nextVariation, colorInput, drawHud, visObjs, mockXR(sess, ref) { xr = sess; xrRef = ref; xrMode = true; cancelAnimationFrame(raf); vr.placed = false; vr.hudCv = document.createElement('canvas'); vr.hudCv.width = PW; vr.hudCv.height = PH; vr.hudTex = CymGL.tex(gl, PW, PH, 'rgba8', null, gl.LINEAR); }, simFrame, frameDesc, get R() { return R; }, get grid() { return grid; }, ensureSim, measure, QUAL, setQ: v => qi = v } };
})();
