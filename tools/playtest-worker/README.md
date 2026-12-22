# Playtest ingest Worker

Receives playtest sessions from the game and saves each one as JSON in a private GitHub repo.
It adds the sender's IP address and approximate place (city, region, country) to the file.
What is collected, and the JSON schema: [docs/playtest-log.md](../../docs/playtest-log.md).
It fits Cloudflare's free plan (100,000 requests a day). No dependencies.

## Setup (about 5 minutes)

1. **Create the private repo** `w4sser/protocol-rebirth-playtests` at <https://github.com/new>. Choose **Private** and tick
   **Add a README**, so the repo has a first commit.
2. **Create a token** at <https://github.com/settings/personal-access-tokens/new>: Repository access = *Only select
   repositories* = `protocol-rebirth-playtests`; Permissions = *Contents: Read and write*. Note the expiry date: when
   the token expires, sessions stop arriving.
3. **Deploy**, from this folder:
   ```
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put GITHUB_TOKEN
   ```
   Paste the token when asked. `deploy` prints the Worker's address.
   Check it: `curl https://protocol-rebirth-playtest.<account>.workers.dev/health` gives `{"ok":true}`.
4. **Turn the logger on**: set `ingestUrl` in `data/playtest.js` to that address plus `/ingest`, bump the version, and
   merge. To turn it off again, empty it.

Optional spam filter: set the same value as `INGEST_KEY` in `wrangler.toml` and `ingestKey` in `data/playtest.js`. It is
visible in the public game code, so it stops noise, not a determined person.

## Test locally, without Cloudflare or a token

```
node tools/playtest-worker/dev.mjs /tmp/playtests     # the real Worker code, saving to a folder
python3 -m http.server 8099 --bind 127.0.0.1          # the game, from the repo root
```

Open `http://127.0.0.1:8099/?tester=me&playtestIngest=http://127.0.0.1:8787/ingest`, play a raid, and look in
`/tmp/playtests/sessions/`. Then `node scripts/summarize-playtests.mjs /tmp/playtests`.
IP and place are `null` locally, since Cloudflare adds them.

To test the GitHub write as well: put `GITHUB_TOKEN=...` in `tools/playtest-worker/.dev.vars` (gitignored), run
`npx wrangler dev` here instead of `dev.mjs`, and use the same game address.

## Check a live session

Open <https://w4sser.github.io/protocol-rebirth-proto/?tester=robert>, start a raid and switch tab. Within a few seconds
`sessions/<today, UTC>/<sessionId>.json` is in the private repo. In the browser console,
`PR_PLAYTEST.snapshot().meta.sessionId` shows the id. `PR_PLAYTEST` is `null` when the logger is off.

## Endpoints

| Request | Answer |
|---|---|
| `GET /health` | `200 {"ok":true}` |
| `POST /ingest` | `200` saved, `400` bad JSON or session id, `403` wrong origin or key, `413` over 64 KB, `415` wrong type, `429` over 60 a minute, `502` GitHub refused it |

`429` and `502` are retried by the game on the next page load. The limit is shared by all players and keeps the Worker
under GitHub's limit for writes. If two writes collide twice, the session is saved as `<sessionId>-<timestamp>.json`; the
summary script counts it once. The Worker logs nothing, and Workers Logs is off in `wrangler.toml`.
