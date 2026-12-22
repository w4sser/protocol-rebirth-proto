// Automatic playtest logs (docs/playtest-log.md). Empty ingestUrl = the logger is off and sends nothing.
// ingestUrl: the deployed Worker (tools/playtest-worker/).
// ingestKey: optional, same value as the Worker's INGEST_KEY. It ships in public JS, so it is a spam filter, not a secret.
var PLAYTEST_ROOT = typeof window !== 'undefined' ? window : globalThis;
PLAYTEST_ROOT.DATA = PLAYTEST_ROOT.DATA || {};
PLAYTEST_ROOT.DATA.playtest = Object.freeze({
  ingestUrl: 'https://protocol-rebirth-playtest.robert-e9b.workers.dev/ingest',
  ingestKey: '',
  // true: only visits through a ?tester=<nickname> link are logged. false: every visitor is.
  testersOnly: false,
});
