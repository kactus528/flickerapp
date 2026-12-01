# Cymatic Laboratory sources

The app ships as one file (`index.html`). The lab is written here in separate files and inserted by the build:

    cp lab-src/base.html index.html && python3 lab-src/build.py index.html

`base.html` is the app without the lab. Edit the app itself in `base.html`, then rebuild.

- `audio.js`  microphone / file / tone sources, FFT analysis, coupling modes
- `gl.js`     WebGL2 helpers, matrices
- `sim.js`    liquid (Faraday) and plate solvers, sand, volumetric modal acoustics
- `render.js` scene, materials, ray-marched volumes
- `lab.js`    settings, presets, controls, flat and VR loops, flicker, meditation
