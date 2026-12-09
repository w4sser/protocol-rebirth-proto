# ElevenLabs gunshot masters (Dec 2026)

Raw ElevenLabs Sound Effects v3 renders (project owner's paid plan) for the four powder shots.
`process.py` turns them into the shipping `assets/audio/sfx/shoot-*.{ogg,m4a}`: trim, fade, low-end
boost on carbine/SMG, compression and limiting tuned so `nodspel/tests/gun-sfx-spectrum.test.mjs`
holds (louder than the pre-v2.28.76 baseline, low-band fraction 0.2-0.75). Run it from this folder
(it writes to `out/`), copy the results into `assets/audio/sfx/`, then rerun
`python3 tools/audio/measure-sfx.py > tools/audio/sfx-measure.json`.
