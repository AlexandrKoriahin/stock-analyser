# txLabs S&P 500 Top-N Rotation

Open-source local research dashboard for testing a simple question:

> What happens if you always hold the Top-N S&P 500 names by market cap, optionally with leverage, over a chosen time range?

The app lets you run and compare backtests, inspect the equity curve and drawdowns, review trades, and see how holdings changed through time. The design is tuned for research work, not marketing presentation.

Built with Codex.

> Research tool only. Not investment advice. The default dataset is survivorship-bias-prone and the engine intentionally simplifies several real-world effects.

![txLabs Top-N Rotation overview](./docs/overview.png)

## GitHub blurb

Interactive market-cap rotation backtester for exploring Top-N S&P 500 strategies with reproducible local data, charting, trade inspection, and run comparison.

## What this project is

This repository is a full-stack quantitative research app with three parts:

1. A **data pipeline** that fetches price history and prepares market-cap snapshots.
2. A **backtest engine** that simulates Top-N rotation strategies and computes portfolio metrics.
3. A **React dashboard** that makes those runs explorable in a fast local UI.

In practical terms, you choose parameters like:

- Top-N holdings count
- leverage
- rebalance schedule
- date range
- benchmark

Then the app recalculates the strategy, persists the run metadata, and shows the resulting portfolio behavior.

See the detailed product and logic spec in [mcap-rotation-spec.md](./mcap-rotation-spec.md).

## Core workflows

- Run a backtest from the left-side parameter panel
- Compare multiple saved runs
- Inspect CAGR, drawdown, and other summary stats
- Review holdings changes over time
- Export equity/trade data from the backend

## Stack

- **Frontend:** React, Vite, Tailwind, Zustand, TanStack Query
- **Charts:** TradingView Lightweight Charts
- **Backend:** Fastify, Prisma, SQLite, Pino
- **Tests:** Vitest

## Architecture

### Backend

The backend exposes `/api` routes for:

- `instruments`
- `snapshots`
- `backtest`
- `runs`

Key modules:

- [backend/src/services/backtest-engine.ts](./backend/src/services/backtest-engine.ts): strategy simulation core
- [backend/src/services/metrics.ts](./backend/src/services/metrics.ts): CAGR, drawdown, and summary metric calculations
- [backend/src/services/data-loader.ts](./backend/src/services/data-loader.ts): loading seeded data into runtime workflows
- [backend/src/services/universe.ts](./backend/src/services/universe.ts): universe and ranking logic

Runs store frozen parameters and summary data. Full curves and trade logs are re-derived deterministically when needed, which keeps the database small while preserving reproducibility.

### Frontend

The frontend is a compact research surface built around:

- parameter entry
- run history
- equity and drawdown visualization
- holdings timeline
- trade inspection

Charts share crosshair context so the equity curve and drawdown view stay synchronized during analysis.

## Quick start

```bash
npm install
cp .env.example .env
npm run setup
npm run dev
```

Open:

- frontend: `http://localhost:5173`
- backend health: `http://localhost:3001/api/health`

`npm run setup` does four things:

1. generates the Prisma client
2. pushes the SQLite schema
3. fetches historical prices and market-cap inputs
4. seeds the local database

It usually takes about 15-30 seconds and needs network access for Yahoo data.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Run backend and frontend in development |
| `npm run setup` | Generate Prisma client, push schema, fetch data, seed DB |
| `npm run fetch` | Refresh raw seed CSV files |
| `npm run seed` | Load CSV data into SQLite and compute snapshots |
| `npm test` | Run unit tests for engine and metrics |
| `npm run typecheck` | Typecheck backend and frontend |
| `npm run build` | Build production frontend assets |
| `npm start` | Start backend and serve built frontend if present |

## Data model and accuracy

Prices are real Yahoo split-adjusted closes.

Historical market caps in v1 are approximated as:

`split-adjusted close x current shares outstanding`

That means rankings are directionally useful, but not fully point-in-time accurate. This matters most for very concentrated strategies like Top-1, where a small ranking difference can change the chosen stock and the result materially.

If you have point-in-time market-cap data, place it in:

- `data/seed/mcap-snapshots.csv`

Format:

```csv
ticker,date,market_cap_usd
```

Then re-run:

```bash
npm run seed
```

## Known simplifications

- Rebalances execute at the same-day close
- Dividends are ignored in v1
- Taxes and exact slippage are not modeled
- Intraday margin calls are not modeled
- The default universe is biased toward names that became large

## Open-source readiness

This repository is prepared for open-source publication with:

- MIT license
- contributor guide
- issue templates
- PR template
- `.env.example`

Before publishing the repository publicly, you should still do two checks:

1. confirm the final repo name and ownership
2. confirm the license copyright holder line you want in `LICENSE`

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE)
