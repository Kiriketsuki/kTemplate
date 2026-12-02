# Ledger FM

From the repository root, run `python -m http.server 8033 --bind 127.0.0.1 --directory showcase/audio`. Open http://localhost:8033 and press Play. You can also open index.html directly. The instrument works offline.

Each measure plays one first-parent commit, from 0c0249f through 5d30c84. The commit hash selects notes and shaker hits. The outer dial reads clockwise. Each colored ring shows the attacks for one instrument. Use the slider to audition a commit. Mute individual modules to hear their parts.

CI marks the pulse. steLint adds wire noise. Release strikes glass. Hierarchy supplies the bass. Branching plays a syncopated pluck. Harness sustains a chord. The two release tags close the piece with an eight-note bell cadence. Select **Simulate drift** to detune one choir voice and add shaker hits. This control simulates a check result.

[Listen to the stereo recording](media/ledger-fm.mp3) or [view the instrument](media/instrument.png). The recording plays all 26 commits. Measures 20 through 22 demonstrate drift. To render a fresh stereo WAV, run `node showcase/audio/render.mjs ledger.wav` from the repository root.

The score, oscillators, noise generator and artwork are original. The repository license applies. Playback uses the browser audio API and requires no samples or packages.
