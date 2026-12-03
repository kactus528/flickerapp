# Cymatic Laboratory sources

The app ships as one file (`index.html`). The lab is written here in separate files and inserted by the build:

    cp lab-src/base.html index.html && python3 lab-src/build.py index.html

`base.html` is the app without the lab. Edit the app itself in `base.html`, then rebuild.

- `audio.js`  microphone / file / tone sources, FFT analysis, coupling modes
- `gl.js`     WebGL2 helpers, matrices
- `sim.js`    liquid (Faraday) and plate solvers, sand, volumetric modal acoustics
- `render.js` scene, materials, ray-marched volumes
- `lab.js`    settings, presets, controls, flat and VR loops, flicker, meditation

## Chromatic Engine (`chroma.js`)
One color system for every visual. Each frame the palette (or a blend of two) is turned into a 256-entry color
table in OKLab: hue rotation, saturation, accent and the modulation matrix are applied there, every entry is
speed-limited (OKLab distance per second, capped so swings stay under ~3/s), and the table is uploaded to texture
unit 7. Shaders include `CymChroma.glsl(frag)` and call `chroma(q, e, p, n, v)`; `CymChroma.bind(gl, u)` sets the
uniforms. Mapping modes: natural, height, energy, contour, radial, spherical, directional, iridescent, diffraction.
Palettes saved by the user live in `gf-cym-pals`; the working palette is `L.chroma.custom`.
VR: right trigger tap = next variation of the current visual, hold = next palette; left tap = preset, hold = new palette.

## Optical Laboratory (`optic.js`)
- `CymSig`: shared music signals (7 bands normalized against their own peaks, loudness, peak, centroid, flux, dominant
  pitch, onsets, bass onsets, stereo balance/width, energy over ~1 s and ~10 s). Settings in `L.sig`.
- `CymClock`: the musical clock (automatic with confidence, manual, tap, free; half/double; phase nudge). `L.clock`.
- `CymMod`: generic modulation matrix (sources incl. beat-locked and free LFOs, random, head, controller stick).
- `CymOptDefs`: the eight engines' settings (sections, basic/advanced, ranges, Discover ranges) and variants.
- `CymOptic`: one procedural shader (`COMMON`/`VS`/`FS`) for seven engines on six presentation surfaces, with real
  displacement for Liquid Interference and Dimensional Inflation; colors come from the Chromatic Engine (`palAt`).
- `CymOptLab`: runtime (`Optic`, instanced `Forest`), seeded `discover`/`mutate`, factory presets.
- `CymOptUI`: settings and modulation panels. Lab glue: `setEngine`, `setVariant`, undo/redo/compare, `opticBench`.
