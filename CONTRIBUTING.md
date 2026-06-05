# Contributing

## Scope

This project is a local research dashboard for market-cap rotation backtests. Good contributions are:

- data quality improvements
- backtest-engine correctness fixes
- UX improvements for research workflows
- tests around metrics, fills, and rebalance behavior
- documentation that reduces setup or interpretation mistakes

## Local setup

```bash
npm install
cp .env.example .env
npm run setup
npm run dev
```

Frontend runs on `http://localhost:5173` and backend on `http://localhost:3001`.

## Before opening a PR

Run:

```bash
npm test
npm run typecheck
npm run build
```

## Engineering guidelines

- Keep changes narrow and consistent with the existing code style.
- Preserve deterministic backtest behavior.
- Add or update tests when changing shared simulation or metrics logic.
- Document material assumptions when touching data sourcing or ranking logic.

## Pull requests

Include:

- what changed
- why it changed
- any tradeoffs or known limitations
- screenshots for UI changes
