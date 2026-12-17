// DEAD AIR 2 (Dec 2026): the magnetic recording, played at home after it is brought back. Owner-editable
// copy: what is on the reel, BIT's reaction and the lead it leaves. Canon (owner, Dec 2026): no humans in
// the story, mysteries that never get a full answer -- the reel holds signals, not a voice.
// `at` is seconds from the start of playback; `morse` lines also beep (ui/dead-air-tape.js).
var DEAD_AIR_RECORDING_ROOT = typeof window !== 'undefined' ? window : globalThis;
DEAD_AIR_RECORDING_ROOT.DATA = DEAD_AIR_RECORDING_ROOT.DATA || {};
DEAD_AIR_RECORDING_ROOT.DATA.deadAirRecording = Object.freeze({
  id: 'dead_air_tape_played',
  title: 'MAGNETIC RECORDING',
  label: 'LISTENING STATION · REEL 1 OF 1',
  lines: Object.freeze([
    Object.freeze({at: .6, text: 'hiss · the reel comes up to speed'}),
    Object.freeze({at: 2.4, text: 'one carrier tone, steady'}),
    Object.freeze({at: 4.2, morse: '-... -.. --.', text: 'B · D · G'}),
    Object.freeze({at: 7.0, morse: '-... -.. --.', text: 'B · D · G · again'}),
    Object.freeze({at: 9.8, text: 'silence · the counter says forty-one seconds'}),
    Object.freeze({at: 11.8, text: 'a second carrier · weaker · not from this station'}),
    Object.freeze({at: 13.6, morse: '-... -.. --. .-.', text: 'B · D · G · R'}),
    Object.freeze({at: 17.0, text: 'end of reel'}),
  ]),
  endAt: 18.6,
  bit: "That's not a voice. It's a call sign. B-D-G. Badger. One of the old station names. Someone kept calling Badger. And the last thing on the reel is Badger answering. R. Received.",
  lead: Object.freeze({id: 'badger', label: 'LEAD', text: 'BADGER · a station that answered'}),
});
