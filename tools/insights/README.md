# Protocol Rebirth Insights

A local analytics dashboard for three questions: are we building an audience, are we building a great
game, and are we improving fast enough? It runs on your own machine, is separate from the game, and is
never deployed to GitHub Pages.

## Start

Requires Node 22.13 or newer (it uses the built-in `node:sqlite`; Node prints an "experimental" warning,
which is harmless).

```sh
cd tools/insights
npm install
cp .env.example .env      # optional: GITHUB_TOKEN, LINEAR_API_KEY
npm run dev               # UI on http://127.0.0.1:5174, API on 127.0.0.1:5175
```

Other commands:

| Command | What it does |
|---|---|
| `npm start` | Builds the UI and serves UI + API on http://127.0.0.1:5175 |
| `npm run dev -- --demo` | Synthetic fixtures in a separate `data/demo.db`, under a red DEMO DATA banner |
| `npm test` | Unit tests (vitest) |
| `npm run typecheck` | TypeScript strict check |

Then open **Data & imports**, press Refresh on GitHub, and import your files.

## Data sources

| Source | How it gets in | Status shown as |
|---|---|---|
| GitHub PRs | Server-side REST sync of `GITHUB_REPO` (default `w4sser/protocol-rebirth-proto`). Works without a token at 60 requests/hour. | Connected / Refresh failed |
| Linear | Server-side GraphQL with `LINEAR_API_KEY` and `LINEAR_TEAM`. Without a key: import a Linear CSV export or JSON snapshot. | Connected, or Imported (snapshot, not live) |
| Marketing | CSV or JSON upload. Templates: `/api/templates/observations.csv`, `/api/templates/snapshots.csv` (also linked in the app). | Imported |
| Raid telemetry | The game's `pr_runlog_v1` (COPY RUN LOG on the raid result screen). | Imported |
| Performance | Perf-log text (Paused / Settings, Performance log, Copy report) or profiler JSON from `tools/raid-performance.html`. | Imported |

Imports are validated, deduplicated and safe to repeat. Each raid and perf report keeps its original
record, which you can open from its table row. Blank values are "not measured", never zero.

### Marketing CSV in short

One row per video, platform and reading time. Dates without a zone are read as Stockholm time.
Required: `platform`, `observed_at`, plus `transmission` or `content_id`. Labels (`format`, `hook`,
`frame0_object`) arrive as *suggested* unless the row says `confirmed`; editing a label in the video
explorer confirms it, and edits survive later imports. Channel-level numbers (followers, rolling
7-day views) go in the snapshots CSV with a `window` column.

## How the numbers are defined

- **Extraction rate**: extracted / finished raids. Raids without an outcome are "unfinished" and are
  never counted as deaths.
- **FTUE funnel**: start, first move, first shot, first hit, first kill, first loot, extract. Steps after
  the 200-event cap are unknown, not "not reached".
- **Where raids stopped**: separates never moved / never fired (controls or clarity) from fought and lost
  (difficulty).
- **One More Raid Rate** (needs game 2.41.3+): finished raids whose result was seen and whose next raid
  on the same device started voluntarily within 10 minutes / finished raids whose result was seen and
  that have a next raid in the log. The device's latest raid is censored. FTUE auto-retries are not
  voluntary. **Next Raid Start Rate** counts any next start within 10 minutes. Full text in the Game
  view and `docs/run-log.md`.
- **Content comparisons** use one reading per post at an equal age (about 24 h, 48 h or 7 days),
  show medians with n, and mark groups with n < 3 inconclusive. TRANSMISSION 017 generated the frame-0
  hypothesis and is not counted as proof of it. Family accounts inflate likes, comments and follows.
- **Growth vs previous period** needs at least 5 measured posts in both periods; otherwise it says
  "Not comparable".
- **Performance**: perf logs carry average and worst frame only, so median and p95 are left empty for
  them; percentiles come only from profiler JSON. Versions are compared only with the same source type,
  device, area and quality.
- **PR categories** come from labels first; title-based categories are marked "guess".
- **Insights** are deterministic rules (no AI service). Each states the observation, comparison,
  sample, confidence, limits and a next step.

## Security and privacy

- The server binds to 127.0.0.1. It refuses a non-local `INSIGHTS_HOST` unless `INSIGHTS_AUTH_TOKEN` is
  set, then requires `Authorization: Bearer <token>`. Host headers are checked against DNS rebinding.
- API keys stay in `.env` on the server and never reach the browser.
- Imported data lives in `tools/insights/data/` (SQLite), which git ignores, as are `.env` and `dist/`.
  Do not commit marketing logs, playtest records or Linear exports.
- No paid services. The game's run log stays network-free; the dashboard only reads what you paste.
- Demo mode uses its own database, shows a DEMO DATA banner on every page, and disables GitHub and
  Linear refresh so real and synthetic data never mix.

## Layout

```
src/core/     pure TypeScript: parsing, statistics, metrics, insight rules (shared by UI, server, tests)
src/ui/       React views (Overview, Audience Growth, Game Analytics, Development & Quality, Data & imports)
server/       Node HTTP API, SQLite store, GitHub/Linear sync, demo fixtures
test/         vitest unit tests
```

## Design

Dark navy and charcoal surfaces with a cyan accent; amber marks an opportunity, coral a problem. Chart
series use a fixed, colorblind-checked categorical palette, so a platform or format keeps its color when
filters change. Every KPI names its source, sample size and last update, and says "Not measured" when the
data cannot support it. No emoji. Layout collapses to one column on phones.

## Known limits

- Raid, perf and marketing data are manual imports; there is no upload from the game.
- Linear history before the first snapshot or sync is not reconstructed.
- One More Raid Rate needs raid logs from 2.41.3 or later; older logs show "Not yet measured".
- Loot value extracted vs lost is not in the run log, so it shows "Not measured".
