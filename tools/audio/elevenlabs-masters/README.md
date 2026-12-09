# ElevenLabs gunshot masters (Dec 2026)

Raw ElevenLabs Sound Effects v3 renders (project owner's paid plan) for the four powder shots.
`process.py` turns them into the shipping `assets/audio/sfx/shoot-*.{ogg,m4a}`: trim, fade, low-end
boost on carbine/SMG, compression and limiting tuned so `nodspel/tests/gun-sfx-spectrum.test.mjs`
holds (louder than the pre-v2.28.76 baseline, low-band fraction 0.2-0.75). Run it from this folder
(it writes to `out/`), copy the results into `assets/audio/sfx/`, then rerun
`python3 tools/audio/measure-sfx.py > tools/audio/sfx-measure.json`.

## BIT voice lines (`bit/`, Dec 2026)

All in-game BIT VO now uses the voice chosen for BIT: ElevenLabs "Nathaniel C – Documentary Narrator"
(voice_id `z7i51AlFqQJ8JzM16o7e`), model `eleven_v4`, one take per line, prompts tagged `[calm, dry]`
(`youre-back`: `[softly, waking up]` … `[warmer]`). This replaces the earlier local Kokoro `am_fenrir`
lines from `tools/audio/gen-bit-voice.py`.

Filter, the one approved for BIT (light doubling, no ring-mod/bitcrush/robot): the dry voice plus two
copies at -9 dB, detuned +0.4 % (12 ms late) and -0.4 % (6 ms late); then leading silence trimmed,
`loudnorm=I=-16:TP=-1.5:LRA=11`, 32 kHz mono, encoded to Vorbis q3 (`.ogg`) and AAC 48 kbps (`.m4a`):

    ffmpeg -i bit/NAME.mp3 -filter_complex "[0:a]aresample=44100,asplit=3[a][b][c];[b]asetrate=44100*1.004,aresample=44100,adelay=12,volume=0.35[b2];[c]asetrate=44100*0.996,aresample=44100,adelay=6,volume=0.35[c2];[a][b2][c2]amix=inputs=3:normalize=0,silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=32000" -ac 1 NAME.wav
