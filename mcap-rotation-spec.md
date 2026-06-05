# txLabs S&P 500 Top-N Rotation — Технические Спецификации

**Проект**: `txlabs-mcap-rotation`
**Версия спека**: v1.0
**Тип**: Single-user, local-only macOS research tool
**Назначение**: Интерактивный инструмент для перебора сценариев "что было бы, если бы я держал только топ-N S&P 500 по market cap с плечом X на дистанции Y"

---

## 1. Цели и не-цели

### 1.1 Зачем это нужно

Не production backtest engine. Не торговый бот. Это **research dashboard** — инструмент для быстрой визуальной проверки гипотез о mcap-ротации. Главная ценность — скорость итерации параметров (двинул слайдер → перерисовалась equity curve и просадки за <1 сек) и возможность увидеть **где конкретно** в истории происходили ротации и сколько ты сидел в каждой просадке.

### 1.2 Что должен уметь

- Загрузить готовый исторический датасет (top-N S&P 500 по market cap + дневные цены) за период 2010-01-01 — текущий день.
- Симулировать стратегию "держим равновесно top-N, ребаланс при изменении состава".
- Параметризовать: N, плечо, стартовый капитал, период, борроу-кост, частота ребаланса, флаг ликвидации.
- Показать equity curve, underwater chart (просадки в моменте), временную шкалу холдингов (когда какой тикер был в портфеле), таблицу транзакций, сводную статистику.
- Параллельно запускать несколько сценариев и сравнивать на одном чарте.

### 1.3 Что НЕ должен (out of scope)

- Tax-aware симуляция (можно добавить простой % drag, но точные правила Belka tax — не наша задача).
- Точный slippage model (используем фиксированный % bps).
- Survivorship-bias-free историческая выборка по всему S&P 500 (мы работаем с ограниченным универсом ~30 названий, см. §5).
- Live data / real-time prices.
- Multi-user / auth / cloud deploy.
- Реальные ордеры или интеграция с брокером.
- Statistical significance тесты, walk-forward, Monte Carlo (можно добавить позже, но не в v1).

### 1.4 Декларация ограничений (показывать в UI)

В правом нижнем углу UI всегда видна плашка-сноска: "Research tool. Survivorship bias-prone universe. Не учитывает: налоги, точный slippage, dividend reinvestment, маржин-коллы в моменте дня. Цифры — оценочные, не торговая рекомендация."

---

## 2. Tech Stack

Подгоняю под существующий txlabs паттерн.

| Слой | Технология | Версия | Почему |
|---|---|---|---|
| Runtime | Node.js | 20+ | Соответствует txlabs |
| Язык | TypeScript | 5.4+ | Strict mode on |
| HTTP server | Fastify | 4.x | Соответствует txlabs |
| DB | SQLite (через Prisma) | latest | Single-user, read-heavy, не нужен Postgres |
| ORM | Prisma | 5.x | Соответствует txlabs |
| Logger | Pino | 9.x | Соответствует txlabs |
| Frontend | React | 18+ | Соответствует txlabs |
| Bundler | Vite | 5.x | Соответствует txlabs |
| Styling | Tailwind CSS | 3.4+ | Соответствует txlabs |
| State (FE) | Zustand | 4.x | Лёгкая альтернатива Redux |
| Charts | Lightweight Charts (TradingView) | 4.x | Высокая производительность на 5000+ точках, есть нужный crosshair sync между чартами |
| Data fetch (FE) | TanStack Query | 5.x | Кэш, refetch, optimistic UI |
| Process manager (dev) | tsx + concurrently | latest | |
| Тесты | Vitest | 1.x | |

**Почему SQLite вместо Postgres**: данные после first import читаются в read-only режиме. На 16 лет × 30 тикеров × 250 trading days = ~120 000 строк цен + ~6000 строк mcap snapshots. SQLite читает это всё в память мгновенно. Постгрес тут — оверкилл.

---

## 3. Структура проекта

```
~/Desktop/txlabs-mcap-rotation/
├── package.json
├── tsconfig.json
├── README.md
├── data/
│   ├── seed/
│   │   ├── instruments.csv        # тикеры + метаданные
│   │   ├── prices.csv             # дневные цены split-adjusted
│   │   └── mcap-snapshots.csv     # market cap на конец месяца
│   └── db.sqlite                  # генерируется
├── prisma/
│   └── schema.prisma
├── backend/
│   ├── src/
│   │   ├── index.ts               # entrypoint: Fastify + routes
│   │   ├── config.ts              # env + defaults
│   │   ├── logger.ts              # Pino instance
│   │   ├── db.ts                  # Prisma client singleton
│   │   ├── routes/
│   │   │   ├── instruments.ts
│   │   │   ├── snapshots.ts
│   │   │   ├── backtest.ts
│   │   │   └── runs.ts
│   │   ├── services/
│   │   │   ├── backtest-engine.ts # ядро симуляции
│   │   │   ├── metrics.ts         # CAGR, MaxDD, Sharpe и т.д.
│   │   │   ├── universe.ts        # построение top-N timeline из snapshots
│   │   │   └── data-loader.ts     # чтение из БД с кешем
│   │   ├── scripts/
│   │   │   ├── seed.ts            # импорт CSV → SQLite
│   │   │   └── fetch-prices.ts    # (Phase 5) обновление цен с Yahoo
│   │   └── types/
│   │       ├── backtest.ts        # input/output types
│   │       └── domain.ts          # Instrument, Price, Snapshot и т.д.
│   └── tests/
│       ├── backtest-engine.test.ts
│       └── metrics.test.ts
├── frontend/
│   ├── index.html
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── api/
│   │   │   └── client.ts          # fetch wrappers + TanStack Query hooks
│   │   ├── store/
│   │   │   └── backtest-store.ts  # Zustand: текущие параметры, активные раны
│   │   ├── components/
│   │   │   ├── ParamPanel.tsx     # форма ввода параметров
│   │   │   ├── EquityChart.tsx    # equity curve + benchmark overlay
│   │   │   ├── DrawdownChart.tsx  # underwater chart
│   │   │   ├── HoldingsTimeline.tsx # Gantt-style strip
│   │   │   ├── StatsPanel.tsx     # ключевые метрики
│   │   │   ├── TradesTable.tsx    # лог транзакций
│   │   │   ├── RunsList.tsx       # история запусков, multi-select для сравнения
│   │   │   └── DisclaimerStrip.tsx
│   │   └── styles/
│   │       └── globals.css
│   └── vite.config.ts
└── scripts/
    └── dev.sh                     # запуск backend + frontend параллельно
```

---

## 4. Data Model (Prisma schema)

```prisma
// prisma/schema.prisma

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL") // "file:./data/db.sqlite"
}

generator client {
  provider = "prisma-client-js"
}

model Instrument {
  id          Int       @id @default(autoincrement())
  ticker      String    @unique          // "AAPL", "MSFT"
  name        String                     // "Apple Inc."
  sector      String?                    // "Technology"
  isActive    Boolean   @default(true)   // снят с биржи?
  prices      Price[]
  mcaps       MarketCap[]
  snapshots   TopNSnapshot[]
  trades      Trade[]
}

model Price {
  id              Int        @id @default(autoincrement())
  instrumentId    Int
  date            DateTime                   // дата (UTC, без времени)
  close           Float                      // split-adjusted close
  closeUnadj      Float?                     // optional, для проверок
  instrument      Instrument @relation(fields: [instrumentId], references: [id])

  @@unique([instrumentId, date])
  @@index([date])
}

model MarketCap {
  id              Int        @id @default(autoincrement())
  instrumentId    Int
  date            DateTime                   // конец месяца (snapshot date)
  marketCap       Float                      // USD
  instrument      Instrument @relation(fields: [instrumentId], references: [id])

  @@unique([instrumentId, date])
  @@index([date])
}

// Денормализованная таблица — кто был в top-N на каждой snapshot date.
// Заполняется один раз при импорте после загрузки MarketCap.
model TopNSnapshot {
  id              Int        @id @default(autoincrement())
  date            DateTime                   // snapshot date
  rank            Int                        // 1, 2, 3, ...
  instrumentId    Int
  marketCap       Float                      // на этот момент
  instrument      Instrument @relation(fields: [instrumentId], references: [id])

  @@unique([date, rank])
  @@index([date])
}

model BacktestRun {
  id              String   @id @default(cuid())
  createdAt       DateTime @default(now())
  label           String?                    // user-given name, e.g. "Top-2 @ 2x"

  // INPUTS (frozen at run time)
  paramsJson      String                     // см. BacktestParams ниже
  
  // OUTPUTS — summary, для быстрого превью списка
  finalEquity     Float
  totalReturn     Float
  cagr            Float
  maxDrawdown     Float
  maxDdDays       Int
  sharpe          Float
  volatility      Float
  turnover        Float
  liquidated      Boolean  @default(false)
  liquidatedAt    DateTime?

  equityPoints    EquityPoint[]
  trades          Trade[]

  @@index([createdAt])
}

model EquityPoint {
  id              Int          @id @default(autoincrement())
  runId           String
  date            DateTime
  equity          Float                      // mark-to-market value, after borrow charge
  cash            Float                      // (отрицательный = долг)
  grossExposure   Float                      // sum of |position values|
  leverage        Float                      // grossExposure / equity
  drawdown        Float                      // (peak - equity) / peak, ≤ 0
  run             BacktestRun  @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@unique([runId, date])
  @@index([runId])
}

model Trade {
  id              Int          @id @default(autoincrement())
  runId           String
  date            DateTime
  instrumentId    Int
  action          String                     // "BUY" | "SELL" | "REBAL"
  shares          Float                      // допускаются дробные
  price           Float                      // execution price
  notional        Float                      // shares * price
  feeBps          Float                      // applied fee in bps
  reason          String                     // "TOPN_ENTRY" | "TOPN_EXIT" | "WEIGHT_REBAL" | "LIQUIDATION"
  
  run             BacktestRun  @relation(fields: [runId], references: [id], onDelete: Cascade)
  instrument      Instrument   @relation(fields: [instrumentId], references: [id])

  @@index([runId, date])
}
```

**Замечания по схеме**:
- `EquityPoint` хранит просадку прямо в БД, чтобы UI не пересчитывал её на клиенте.
- `Trade.action = "REBAL"` означает изменение веса без полного выхода (внутри top-N перевзвешивание).
- `feeBps` записывается в каждый трейд для прозрачности — если поменяешь параметр в UI, увидишь как поменялась цифра.
- Все деньги в USD, все даты в UTC midnight.

---

## 5. Data Sources & Preparation

### 5.1 Универсум (instruments.csv)

Список тикеров, которые когда-либо были в top-20 S&P 500 по market cap за период 2010-01-01 — текущий день. По моей оценке это ~30 названий:

```
AAPL, MSFT, GOOGL, GOOG, AMZN, META (FB), TSLA, NVDA, BRK.B, JPM,
JNJ, V, MA, UNH, XOM, WMT, PG, HD, BAC, CVX,
PFE, KO, PEP, DIS, T, VZ, ORCL, AVGO, NFLX, CSCO, ABBV, COST, LLY
```

Точный список — задача дата-инженера, см. §5.4. Если тикер сменил название (FB→META) — храним обе записи в `Instrument`, в БД они под разными `id`, но в UI отображаем «текущее» имя.

### 5.2 Цены (prices.csv)

Дневные **split-adjusted** close по всем тикерам из универса. Источник: Yahoo Finance через npm `yahoo-finance2` ИЛИ статический CSV-дамп через Python `yfinance` (одноразово, в `data/seed/`).

Формат:
```csv
ticker,date,close,close_unadjusted
AAPL,2010-01-04,6.539,30.572857
AAPL,2010-01-05,6.550,30.625714
...
```

Для split-adjustment используем коэффициенты от Yahoo (они учитывают все сплиты, AAPL 7-for-1 в 2014, 4-for-1 в 2020, NVDA 4-for-1 в 2021, 10-for-1 в 2024, и т.д.).

### 5.3 Market caps (mcap-snapshots.csv)

Месячные snapshots по top-20. Источник: `finhacker.cz/en/top-20-sp-500-companies-by-market-cap/` (год-end данные) + ручная сборка месячных через `shares_outstanding × close` для дополнительных точек.

Минимально нужно — год-end снапшоты (т.е. 16 точек за период). Этого хватит для воспроизведения логики из предыдущего бэктеста. Лучше — месячные (192 точки): тогда rotation видна с разрешением 1 месяц вместо 1 года.

Формат:
```csv
ticker,date,market_cap_usd
AAPL,2010-01-31,193500000000
MSFT,2010-01-31,255000000000
...
```

**Если нет месячных данных**: альтернатива — синтезировать market cap как `shares_outstanding × close` по дневным ценам. Shares outstanding можно достать с Yahoo (`yahoo-finance2.quoteSummary(ticker, { modules: ['defaultKeyStatistics'] })` даёт текущее значение), но историческое надо парсить из 10-Q/10-K. Это **существенная работа**, поэтому в v1 идём по пути готовых snapshots.

### 5.4 Seed скрипт

`backend/src/scripts/seed.ts`:

```ts
async function seed() {
  // 1. Drop & recreate tables (через Prisma migrate reset)
  // 2. Read instruments.csv → Instrument[]
  // 3. Read prices.csv → Price[] (bulk insert батчами по 1000)
  // 4. Read mcap-snapshots.csv → MarketCap[]
  // 5. Compute TopNSnapshot:
  //    for each unique date in MarketCap:
  //      sort by market_cap desc, take top 20
  //      write rows with rank 1..20
  // 6. Validate:
  //    - каждый тикер из TopNSnapshot имеет цены на следующий рабочий день
  //    - нет gap'ов > 7 дней в ценах
  //    - сумма топ-3 mcap на каждую дату > 0
}
```

Запуск: `npm run seed`.

---

## 6. Backtest Engine — Логика

### 6.1 Входные параметры

```ts
// backend/src/types/backtest.ts

export interface BacktestParams {
  // Универсум / стратегия
  topN: number;                    // 1..10
  weighting: 'EQUAL' | 'MCAP';     // default: 'EQUAL'
  
  // Период
  startDate: string;               // ISO date "YYYY-MM-DD"
  endDate: string;                 // ISO date
  
  // Капитал
  initialCapital: number;          // USD, e.g. 10000
  
  // Плечо
  leverage: number;                // 0.5..5.0 step 0.25
  borrowRateAnnualPct: number;     // e.g. 5.5 = 5.5% годовых на borrowed portion
  
  // Ребаланс
  rebalanceTrigger: 'ON_COMPOSITION_CHANGE' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  
  // Издержки
  feeBpsPerTrade: number;          // default: 5 (5 bps roundtrip ~ Interactive Brokers + slippage)
  
  // Risk
  liquidationEnabled: boolean;     // default: false (твоё "no liquidation")
  maintenanceMarginPct: number;    // default: 25 — нерелевантно если liquidationEnabled=false
  
  // Misc
  benchmarkTicker: string;         // default: "SPY" — но SPY НЕ должен быть в universe; см. §6.7
  label?: string;                  // user label
}
```

### 6.2 Выходные данные

```ts
export interface BacktestResult {
  runId: string;
  params: BacktestParams;
  
  // Дневная серия (для чартов)
  equityCurve: Array<{
    date: string;
    equity: number;
    cash: number;
    grossExposure: number;
    leverage: number;
    drawdown: number;             // ≤ 0
    holdings: Array<{
      ticker: string;
      shares: number;
      value: number;
      weight: number;             // value / grossExposure
    }>;
  }>;
  
  benchmarkCurve: Array<{ date: string; value: number }>; // normalized to start = initialCapital
  
  trades: Array<{
    date: string;
    ticker: string;
    action: 'BUY' | 'SELL' | 'REBAL';
    shares: number;
    price: number;
    notional: number;
    feeBps: number;
    reason: string;
  }>;
  
  stats: {
    finalEquity: number;
    totalReturn: number;          // (final - initial) / initial
    cagr: number;
    maxDrawdown: number;          // negative
    maxDdDays: number;            // longest underwater duration
    avgDdDays: number;
    sharpe: number;               // annualized, rf = 0 для простоты
    sortino: number;
    volatilityAnnual: number;
    bestMonth: number;
    worstMonth: number;
    pctPositiveMonths: number;
    turnoverAnnual: number;       // sum(|trades$|) / avg_equity per year
    numRebalances: number;
    liquidated: boolean;
    liquidatedAt: string | null;
  };
}
```

### 6.3 Алгоритм симуляции

```typescript
// backend/src/services/backtest-engine.ts (псевдокод)

async function runBacktest(params: BacktestParams): Promise<BacktestResult> {
  // 1. ЗАГРУЗИТЬ ДАННЫЕ
  const tradingDates = await getTradingDates(params.startDate, params.endDate);
  const rebalanceDates = computeRebalanceDates(tradingDates, params.rebalanceTrigger);
  const allTickers = await getRelevantTickers(params.startDate, params.endDate, params.topN);
  const priceMap = await loadPricesMatrix(allTickers, tradingDates); 
  //   priceMap[date][ticker] -> close
  const snapshotMap = await loadSnapshots(params.startDate, params.endDate, params.topN);
  //   snapshotMap[snapshotDate] -> [ticker_rank1, ticker_rank2, ...]

  // 2. ИНИЦИАЛИЗАЦИЯ
  const initialEquity = params.initialCapital;
  const initialGross = initialEquity * params.leverage;
  const debt = initialGross - initialEquity;  // borrowed amount
  
  // Первая дата — берём состав топ-N из ближайшего snapshot ≤ startDate
  const firstHoldings = getTopNAt(snapshotMap, tradingDates[0], params.topN);
  let positions: Map<ticker, shares> = openInitialPositions(
    firstHoldings, initialGross, priceMap[tradingDates[0]], params.weighting
  );
  let cash = -debt;  // отрицательный cash = долг
  
  const equityCurve = [];
  const trades = [];
  let peakEquity = initialEquity;
  let liquidated = false;
  
  // 3. ДНЕВНОЙ ЦИКЛ
  for (let i = 0; i < tradingDates.length; i++) {
    const date = tradingDates[i];
    const prices = priceMap[date];
    
    // 3a. Mark-to-market
    let grossExposure = 0;
    for (const [ticker, shares] of positions) {
      grossExposure += shares * prices[ticker];
    }
    let equity = grossExposure + cash;
    
    // 3b. Charge borrow на занятое (если есть debt)
    //     daily charge = (borrowRateAnnual / 365) * |negative cash|
    if (cash < 0) {
      const dailyRate = params.borrowRateAnnualPct / 100 / 365;
      const borrowFee = -cash * dailyRate;
      cash -= borrowFee;
      equity -= borrowFee;
    }
    
    // 3c. Проверка ликвидации
    if (params.liquidationEnabled) {
      const equityPctOfGross = equity / grossExposure;
      if (equityPctOfGross < params.maintenanceMarginPct / 100) {
        // Форсированная распродажа всего
        for (const [ticker, shares] of positions) {
          if (shares > 0) {
            trades.push(makeTrade(date, ticker, 'SELL', shares, prices[ticker], 'LIQUIDATION', params.feeBpsPerTrade));
          }
        }
        positions.clear();
        cash = equity;  // ну, минус издержки
        liquidated = true;
        // Записываем последнюю точку и выходим
        equityCurve.push(...);
        break;
      }
    }
    
    // 3d. Ребаланс, если это rebalance date
    if (rebalanceDates.has(date)) {
      const targetHoldings = getTopNAt(snapshotMap, date, params.topN);
      const targetSet = new Set(targetHoldings);
      const currentSet = new Set(positions.keys());
      
      const exiting = [...currentSet].filter(t => !targetSet.has(t));
      const entering = [...targetSet].filter(t => !currentSet.has(t));
      const staying = [...currentSet].filter(t => targetSet.has(t));
      
      // Если нет изменений в составе И тригер не периодический — пропускаем ребаланс
      if (exiting.length === 0 && entering.length === 0 && 
          params.rebalanceTrigger === 'ON_COMPOSITION_CHANGE') {
        // skip
      } else {
        // Подсчёт текущей стоимости + сумм от exit'ов
        let proceedsFromExits = 0;
        for (const ticker of exiting) {
          const shares = positions.get(ticker)!;
          const px = prices[ticker];
          const notional = shares * px;
          const fee = notional * (params.feeBpsPerTrade / 10000);
          proceedsFromExits += notional - fee;
          cash += notional - fee;
          positions.delete(ticker);
          trades.push(makeTrade(date, ticker, 'SELL', shares, px, 'TOPN_EXIT', params.feeBpsPerTrade));
        }
        
        // Перерасчёт целевого gross exposure
        grossExposure = 0;
        for (const [t, s] of positions) grossExposure += s * prices[t];
        const newEquity = grossExposure + cash;
        const targetGross = newEquity * params.leverage;
        const perPosition = targetGross / params.topN;  // EQUAL weighting (упрощение)
        
        // Покупка входящих
        for (const ticker of entering) {
          const px = prices[ticker];
          const targetNotional = perPosition;
          const sharesToBuy = targetNotional / px;
          const fee = targetNotional * (params.feeBpsPerTrade / 10000);
          positions.set(ticker, sharesToBuy);
          cash -= targetNotional + fee;
          trades.push(makeTrade(date, ticker, 'BUY', sharesToBuy, px, 'TOPN_ENTRY', params.feeBpsPerTrade));
        }
        
        // Перевзвешивание остающихся (если weighting=EQUAL, доводим каждого до perPosition)
        for (const ticker of staying) {
          const currentShares = positions.get(ticker)!;
          const px = prices[ticker];
          const currentNotional = currentShares * px;
          const delta = perPosition - currentNotional;
          if (Math.abs(delta) > 0.01) {
            const deltaShares = delta / px;
            const fee = Math.abs(delta) * (params.feeBpsPerTrade / 10000);
            positions.set(ticker, currentShares + deltaShares);
            cash -= delta + fee;
            trades.push(makeTrade(date, ticker, 'REBAL', deltaShares, px, 'WEIGHT_REBAL', params.feeBpsPerTrade));
          }
        }
        
        // Recompute equity post-rebalance
        grossExposure = 0;
        for (const [t, s] of positions) grossExposure += s * prices[t];
        equity = grossExposure + cash;
      }
    }
    
    // 3e. Обновляем peak и drawdown
    if (equity > peakEquity) peakEquity = equity;
    const drawdown = (equity - peakEquity) / peakEquity;
    
    // 3f. Запись точки
    equityCurve.push({
      date,
      equity,
      cash,
      grossExposure,
      leverage: grossExposure / equity,
      drawdown,
      holdings: snapshotHoldings(positions, prices)
    });
  }
  
  // 4. МЕТРИКИ
  const stats = computeMetrics(equityCurve, trades, params);
  
  // 5. БЕНЧМАРК (SPY normalized to initialCapital, без плеча для baseline)
  const benchmarkCurve = await loadBenchmark(params.benchmarkTicker, tradingDates, params.initialCapital);
  
  // 6. ПЕРСИСТЕНТНОСТЬ — записываем в БД
  const runId = await saveRun({ params, equityCurve, trades, stats, liquidated });
  
  return { runId, params, equityCurve, benchmarkCurve, trades, stats };
}
```

### 6.4 Computing rebalance dates

```ts
function computeRebalanceDates(
  tradingDates: string[], 
  trigger: RebalanceTrigger
): Set<string> {
  const dates = new Set<string>();
  
  if (trigger === 'ON_COMPOSITION_CHANGE') {
    // Все даты, где есть snapshot, считаются potential rebalance dates;
    // фактический skip-if-no-change решается внутри симуляции
    return new Set(getSnapshotDates());
  }
  
  if (trigger === 'MONTHLY') {
    // Первый trading day каждого месяца
    let lastMonth = -1;
    for (const d of tradingDates) {
      const m = new Date(d).getMonth();
      if (m !== lastMonth) { dates.add(d); lastMonth = m; }
    }
  }
  
  if (trigger === 'QUARTERLY') {
    // Первый trading day каждого квартала
    let lastQ = -1;
    for (const d of tradingDates) {
      const q = Math.floor(new Date(d).getMonth() / 3);
      if (q !== lastQ) { dates.add(d); lastQ = q; }
    }
  }
  
  if (trigger === 'YEARLY') {
    let lastY = -1;
    for (const d of tradingDates) {
      const y = new Date(d).getFullYear();
      if (y !== lastY) { dates.add(d); lastY = y; }
    }
  }
  
  return dates;
}
```

### 6.5 Метрики (`metrics.ts`)

```ts
function computeMetrics(curve: EquityPoint[], trades: Trade[], params: BacktestParams) {
  const n = curve.length;
  const equity = curve.map(p => p.equity);
  const dates = curve.map(p => new Date(p.date));
  
  // Daily returns
  const dailyReturns: number[] = [];
  for (let i = 1; i < n; i++) {
    dailyReturns.push((equity[i] - equity[i-1]) / equity[i-1]);
  }
  
  // Total return, CAGR
  const totalReturn = (equity[n-1] - equity[0]) / equity[0];
  const yearsElapsed = (dates[n-1].getTime() - dates[0].getTime()) / (365.25 * 86400 * 1000);
  const cagr = Math.pow(1 + totalReturn, 1 / yearsElapsed) - 1;
  
  // Max DD + duration
  let peak = equity[0];
  let maxDd = 0;
  let currentDdStart: number | null = null;
  let maxDdDays = 0;
  let ddDaysList: number[] = [];
  for (let i = 0; i < n; i++) {
    if (equity[i] >= peak) {
      peak = equity[i];
      if (currentDdStart !== null) {
        const days = i - currentDdStart;
        ddDaysList.push(days);
        if (days > maxDdDays) maxDdDays = days;
        currentDdStart = null;
      }
    } else {
      if (currentDdStart === null) currentDdStart = i;
      const dd = (equity[i] - peak) / peak;
      if (dd < maxDd) maxDd = dd;
    }
  }
  // Если в просадке на конце периода — учесть тоже
  if (currentDdStart !== null) {
    const days = n - 1 - currentDdStart;
    ddDaysList.push(days);
    if (days > maxDdDays) maxDdDays = days;
  }
  const avgDdDays = ddDaysList.length > 0 
    ? ddDaysList.reduce((a, b) => a + b, 0) / ddDaysList.length 
    : 0;
  
  // Sharpe / Sortino (annualized, rf=0)
  const meanRet = avg(dailyReturns);
  const stdRet = stdev(dailyReturns);
  const sharpe = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(252) : 0;
  const negRets = dailyReturns.filter(r => r < 0);
  const downsideStd = negRets.length > 0 ? stdev(negRets) : 0;
  const sortino = downsideStd > 0 ? (meanRet / downsideStd) * Math.sqrt(252) : 0;
  
  const volAnnual = stdRet * Math.sqrt(252);
  
  // Monthly stats
  const monthlyReturns = computeMonthlyReturns(curve);
  const bestMonth = Math.max(...monthlyReturns);
  const worstMonth = Math.min(...monthlyReturns);
  const pctPositive = monthlyReturns.filter(r => r > 0).length / monthlyReturns.length;
  
  // Turnover
  const totalTradeNotional = trades.reduce((s, t) => s + Math.abs(t.notional), 0);
  const avgEquity = avg(equity);
  const turnoverAnnual = (totalTradeNotional / avgEquity) / yearsElapsed;
  
  // Rebalance count
  const rebalDates = new Set(trades.map(t => t.date));
  
  return {
    finalEquity: equity[n-1],
    totalReturn,
    cagr,
    maxDrawdown: maxDd,
    maxDdDays,
    avgDdDays,
    sharpe,
    sortino,
    volatilityAnnual: volAnnual,
    bestMonth,
    worstMonth,
    pctPositiveMonths: pctPositive,
    turnoverAnnual,
    numRebalances: rebalDates.size,
  };
}
```

### 6.6 Допущения и aware-моменты

**Цены ребаланса**. Используем close той самой даты, на которую попадает rebalance. В реальности торговля исполнялась бы next-day-open, но close-on-close проще и достаточен для research tool. В UI это надо упомянуть.

**Сплиты**. Используются split-adjusted цены. То есть NVDA 10-for-1 split в июне 2024 — наша цена не "падает" в этот день, ретроактивно скейлим все предыдущие.

**Дивиденды**. v1 игнорирует. Можно добавить позже как "approximate dividend yield" параметр (постоянный annual yield, начисляемый daily). Для топ-3 mcap эффект мал (~1-2% годовых разница), но честно говорить в UI.

**Borrow rate**. v1 — константа от пользователя. В будущем — историческая Fed Funds + spread по датам.

**Дробные акции**. Разрешены. Это упрощает математику и в IBKR Pro фактически доступны fractional shares.

### 6.7 Benchmark

`SPY` — отдельный инструмент, лежит в `Instrument`. Не входит в universe для top-N. Загружаем дневные цены, нормализуем на старте к `initialCapital`, кривая bench показывается на equity chart полупрозрачной серой линией.

**Важно**: benchmark показывается БЕЗ плеча. Если хочешь сравнить с "SPY 2x", сделаешь отдельный бэктест с `topN=1` и фиктивным универсом, состоящим из одного SPY (или вообще параметр `mode: 'benchmark_only'`).

### 6.8 Performance

Один бэктест на 16 годах × ~4000 trading days = ~4000 итераций основного цикла. На M-чипе должно отрабатывать за <100ms если данные предзагружены в память. Целевая SLA: **<500ms от клика "Run" до отрисованного чарта** при тёплом кэше.

Если N запусков сравниваются — выполнять параллельно через `Promise.all` (Node однопоточен, но IO в Prisma даёт перекрытие).

---

## 7. API Endpoints

Все ручки под `/api`. JSON in/out. Никакой аутентификации (single-user local).

### 7.1 GET /api/instruments
Список доступных тикеров.

Response:
```ts
{ instruments: Array<{ ticker, name, sector, isActive }> }
```

### 7.2 GET /api/snapshots?from=YYYY-MM-DD&to=YYYY-MM-DD&topN=10
Top-N composition history. Используется в UI для timeline холдингов.

Response:
```ts
{
  snapshots: Array<{
    date: string;
    holdings: Array<{ rank, ticker, marketCap }>;
  }>;
}
```

### 7.3 POST /api/backtest
Запуск нового бэктеста.

Request body: `BacktestParams` (см. §6.1).
Response: `BacktestResult` (см. §6.2).

Status codes:
- 200: OK
- 400: invalid params (Zod валидация)
- 500: engine error

### 7.4 GET /api/runs
Список сохранённых раннов. Для левой панели "History".

Query params: `?limit=20&offset=0&sortBy=createdAt&order=desc`

Response:
```ts
{
  runs: Array<{
    runId, label, createdAt,
    params: BacktestParams,
    summary: { finalEquity, cagr, maxDrawdown, sharpe, liquidated }
  }>;
  total: number;
}
```

### 7.5 GET /api/runs/:runId
Полный результат сохранённого бэктеста.

Response: `BacktestResult`.

### 7.6 DELETE /api/runs/:runId
Удалить ран.

### 7.7 POST /api/runs/:runId/label
Обновить label.

### 7.8 GET /api/runs/:runId/export?format=csv
Экспорт equity curve + trades в CSV (zip с двумя файлами).

---

## 8. Frontend — UI/UX

### 8.1 Layout

Single-page app. Десктоп-only (минимальная ширина 1280px). Тёмная тема по умолчанию.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ txLabs Top-N Rotation                              [Compare mode toggle] │
├──────────────────┬──────────────────────────────────────────────────────┤
│                  │                                                       │
│  PARAM PANEL     │   EQUITY CURVE  (с overlay SPY benchmark)            │
│                  │   ┌────────────────────────────────────────────┐    │
│  Top N:    [3]   │   │                                            │    │
│  ────●───        │   │     ╱╲     ╭──────╮                       │    │
│                  │   │    ╱  ╲   ╱        ╲                      │    │
│  Leverage: [2x]  │   │ ──╱    ╲─╱          ╲──                   │    │
│  ──●─────        │   │                                            │    │
│                  │   └────────────────────────────────────────────┘    │
│  Capital:        │                                                       │
│  [ $10,000   ]   │   DRAWDOWN  (underwater chart, синхрон. crosshair)   │
│                  │   ┌────────────────────────────────────────────┐    │
│  Period:         │   │ ─────╲     ─────────                       │    │
│  [2010-01-01]    │   │       ╲   ╱                                │    │
│  [2026-05-25]    │   │        ╲ ╱                                 │    │
│                  │   └────────────────────────────────────────────┘    │
│  Rebalance:      │                                                       │
│  ( ) On change   │   HOLDINGS TIMELINE (Gantt strip)                    │
│  (•) Monthly     │   ┌────────────────────────────────────────────┐    │
│  ( ) Quarterly   │   │ AAPL ████████████████████░░░░░             │    │
│  ( ) Yearly      │   │ MSFT ████████████░░░░░░░░░░░░░░░░░         │    │
│                  │   │ NVDA              ░░░░████████████████     │    │
│  Borrow rate:    │   │ GOOG  ░░░░████████░░░░░░░░░░░░░░░░░░       │    │
│  [ 5.5% ]        │   └────────────────────────────────────────────┘    │
│                  │                                                       │
│  Fee bps: [5]    │   STATS PANEL                                        │
│                  │   ┌────────────────────────────────────────────┐    │
│  [x] Liquidation │   │ Final:        $42,318     CAGR:    14.2%   │    │
│  Maint: [25%]    │   │ Total return: +323%       MaxDD:   -47.8%  │    │
│                  │   │ Sharpe:       0.94        DD days: 412     │    │
│  Label:          │   │ Sortino:      1.31        Avg DD:  68 days │    │
│  [ Top-3 @ 2x ]  │   │ Vol:          24.8%       Turnover: 38%/y  │    │
│                  │   │ Best mo: +18.2  Worst mo: -21.4            │    │
│  [ Run Backtest] │   │ % positive months: 64%                     │    │
│                  │   └────────────────────────────────────────────┘    │
│  History:        │                                                       │
│  ─────────       │   TRADES TABLE                                        │
│  ☐ Top-1 @ 1x    │   ┌────┬──────┬──────┬─────────┬───────┬────────┐  │
│  ☐ Top-1 @ 2x    │   │Date│Ticker│Action│Shares   │Price  │Reason  │  │
│  ☑ Top-3 @ 2x    │   │... │ ...  │ ...  │   ...   │ ...   │  ...   │  │
│  ☐ Top-5 @ 1x    │   └────┴──────┴──────┴─────────┴───────┴────────┘  │
│                  │                                                       │
│                  │                          [Disclaimer strip footer]    │
└──────────────────┴──────────────────────────────────────────────────────┘
```

### 8.2 Component breakdown

**`<ParamPanel />`**
- Контролируемые инпуты, связаны с Zustand store.
- Слайдеры с числовым input справа (для точного ввода).
- Validation inline: красная подсветка если start > end и т.п.
- Кнопка "Run Backtest" — primary action. Дизейблится на время выполнения, показывает spinner.

**`<EquityChart />`**
- Lightweight Charts от TradingView.
- Основная линия — equity активного рана (или несколько линий в compare mode).
- Опциональный overlay — SPY benchmark.
- Y-axis: log scale toggle (для длинных периодов критично).
- Crosshair синхронизирован с DrawdownChart и HoldingsTimeline.
- Tooltip при ховере: дата, equity, текущие холдинги.

**`<DrawdownChart />`**
- Underwater chart: ось Y от 0 (вверху) до -100% (внизу).
- Площадь под нулём залита приглушённым красным.
- Подсвечена самая длинная просадка (overlay полосой с подписью "412 days").
- Crosshair синхронизирован с EquityChart.

**`<HoldingsTimeline />`**
- Gantt-style. По вертикали — все тикеры, которые когда-либо были в портфеле. По горизонтали — время.
- Залитая ячейка = тикер был в холдинге в эту дату. Цвет = пропорционально весу (для не-equal weighting).
- Тонкая вертикальная линия в момент каждого ребаланса.
- Hover на ячейке: дата, ticker, shares, weight.

**`<StatsPanel />`**
- Grid 2x4 или 2x6 с ключевыми метриками.
- Каждая метрика — крупное число + подпись + tooltip с определением.
- Цветовая маркировка:
  - CAGR ≥ SPY: зелёный, < SPY: жёлтый.
  - MaxDD < -50%: красный.
  - Sharpe < 0.3: жёлтый.

**`<TradesTable />`**
- Sortable, filterable.
- Колонки: Date, Ticker, Action, Shares, Price, Notional ($), Fee, Reason.
- Pagination 50 per page (один длинный бэктест может дать <100 трейдов с 'ON_COMPOSITION_CHANGE' тригером, до ~1000 с monthly + 'MCAP' weighting).
- Кнопка "Export CSV".

**`<RunsList />`** (левая нижняя панель)
- Список последних 20 раннов из БД.
- Checkbox для каждого — добавить/убрать из compare mode.
- Inline edit label (двойной клик).
- Delete button.
- Click → загрузить параметры в форму и выбрать как активный.

### 8.3 Compare mode

Если выбрано ≥2 рана в RunsList:
- EquityChart показывает несколько линий разных цветов.
- DrawdownChart — линии (не залитая площадь).
- StatsPanel становится таблицей: строки = раны, колонки = метрики.
- HoldingsTimeline скрывается (только для одного рана).
- TradesTable скрывается.

### 8.4 Сценарий пользователя (happy path)

1. Открываешь приложение → форма с дефолтами (Top-3, 1x, $10k, 2010-2026, monthly, no liquidation).
2. Жмёшь Run → через ~300ms видишь equity curve, drawdown, holdings timeline, stats.
3. Двигаешь слайдер leverage 1x → 2x. Делаешь Run.
4. Через 300ms новый ран добавился в RunsList. Видишь оба на чартах если в compare mode.
5. Жмёшь Compare toggle → видишь оба графика наложением. В таблице — сторонами сравнение.
6. Двойной клик на ячейке HoldingsTimeline → tooltip "AAPL 12 Mar 2018 — 31 Dec 2020, 23.4% weight peak".
7. Hover на самой глубокой части drawdown → видишь "Дно −47.8% на 2022-10-12, до восстановления ещё 312 дней".
8. Sat — закрыл, открыл через 3 дня — все ранее сохранённые раны на месте.

### 8.5 Цвета и стили (Tailwind)

```
Background:      slate-950
Card surface:    slate-900 / 80%
Border:          slate-800
Text primary:    slate-100
Text secondary:  slate-400
Accent (active): indigo-500
Positive:        emerald-500
Negative:        rose-500
Warning:         amber-500
Bench / muted:   slate-500
```

Шрифт: Inter для UI, JetBrains Mono для цифр в таблицах.

---

## 9. Validation & Edge cases

### 9.1 Параметры — Zod схема

```ts
const BacktestParamsSchema = z.object({
  topN: z.number().int().min(1).max(10),
  weighting: z.enum(['EQUAL', 'MCAP']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  initialCapital: z.number().positive().max(1e9),
  leverage: z.number().min(0.5).max(5.0),
  borrowRateAnnualPct: z.number().min(0).max(30),
  rebalanceTrigger: z.enum(['ON_COMPOSITION_CHANGE', 'MONTHLY', 'QUARTERLY', 'YEARLY']),
  feeBpsPerTrade: z.number().min(0).max(100),
  liquidationEnabled: z.boolean(),
  maintenanceMarginPct: z.number().min(5).max(50),
  benchmarkTicker: z.string().default('SPY'),
  label: z.string().max(100).optional(),
}).refine(
  data => new Date(data.endDate) > new Date(data.startDate),
  { message: 'endDate must be after startDate' }
).refine(
  data => {
    const minDate = new Date('2010-01-01');
    return new Date(data.startDate) >= minDate;
  },
  { message: 'startDate must be >= 2010-01-01 (data limit)' }
);
```

### 9.2 Edge cases (как обрабатывать)

| Случай | Поведение |
|---|---|
| startDate раньше доступных данных | 400 с сообщением "Data available from YYYY-MM-DD" |
| endDate в будущем | Обрезаем до последней доступной даты, возвращаем warning в response |
| Тикер из top-N не имеет цены на дату ребаланса | Используем последнюю known цену (forward-fill ≤ 7 дней; иначе ошибка) |
| leverage = 1.0 | borrowRateAnnualPct игнорируется (нет debt) |
| Все позиции уходят в нуль (банкрот без liquidation) | equity floor = 0.01 USD, далее симуляция работает но holdings empty |
| topN > 10 | блокируется на UI и на схеме |
| Liquidation сработала | Все дальнейшие точки equity = liquidatedAt equity (плоская линия). flag `liquidated=true` в stats. |
| Бэктест в зимний период когда snapshot отсутствует | Используем последний доступный snapshot (forward-fill) |
| Состав топ-N изменился, но новый тикер вне universe | Логируем warning, не делаем ротацию. В будущем — дополнить universe |

---

## 10. Acceptance Criteria

Чтобы v1 считалась завершённой:

1. **Data**: загружен seed dataset 2010-2026 включающий минимум 30 тикеров и SPY. Все цены split-adjusted. Месячные mcap snapshots по top-20 присутствуют.
2. **Engine sanity**:
   - Top-1, no leverage, 2021-05-17 → 2026-05-15 → результат в пределах ±2% от ручного расчёта (предыдущий бэктест дал +160% total).
   - Top-3, 1x, 2016 → 2026 → результат в пределах ±2% от +926% (мой расчёт).
   - Buy-and-hold SPY 2016 → 2026 → +260% ±1%.
3. **Liquidation logic**: top-3 @ 3x, liquidationEnabled=true, maintenanceMargin=25% → должно сработать в 2022, flag liquidated=true, equity flatlines после.
4. **Performance**: один backtest за 10 лет с monthly ребалансом — <500ms на M-chip.
5. **UI responsiveness**: изменение слайдера не лагает (debounce 200ms перед автозапуском, если включён auto-mode).
6. **Charts**: equity, drawdown, holdings timeline — все с синхронным crosshair.
7. **Persistence**: после restart приложения все раны на месте.
8. **Compare mode**: выбор 2-3 ранов → overlay на одном чарте, side-by-side stats table.
9. **Export**: CSV-экспорт работает, файл валиден в Excel.
10. **Disclaimer**: всегда виден внизу страницы.

---

## 11. Phasing — план реализации

### Phase 0 — Scaffolding (1-2 дня)
- Инициализация проекта по структуре §3.
- Prisma schema, миграции.
- Pino logger config.
- Fastify boilerplate с health check `/api/health`.
- Vite + React + Tailwind базовый layout.
- README.

### Phase 1 — Data layer (2-3 дня)
- Skрипт seed.ts: парсинг CSV → SQLite.
- Подготовка `data/seed/*.csv` (это **самая трудоёмкая часть**, может потребовать ручной валидации).
- Computation of TopNSnapshot table.
- Простой endpoint GET /api/instruments + GET /api/snapshots.
- Unit-тесты на data-loader.

### Phase 2 — Backtest engine (3-4 дня)
- Чистый TS-модуль `backtest-engine.ts` без UI.
- Реализация §6.3 алгоритма.
- Реализация §6.5 метрик.
- Unit-тесты на известных кейсах (top-1 AAPL 10y, buy-and-hold SPY, и т.д.).
- POST /api/backtest endpoint.

### Phase 3 — UI MVP (3-4 дня)
- ParamPanel со всеми контролами.
- EquityChart с одной линией (без бенчмарка пока).
- StatsPanel.
- Сохранение/загрузка рана.

### Phase 4 — Полировка визуала (2-3 дня)
- DrawdownChart с синхронным crosshair.
- HoldingsTimeline.
- TradesTable + export.
- Benchmark overlay.
- RunsList с истории.

### Phase 5 — Compare mode + Polish (2-3 дня)
- Multi-run overlay.
- Side-by-side stats.
- Цветовая маркировка.
- Disclaimer strip.
- Финальная отладка перформанса.

### Phase 6 (опционально) — Future
- Auto-refresh данных с Yahoo Finance.
- Dividend modelling.
- Historical borrow rates через FRED.
- Walk-forward / Monte Carlo.
- Top-N с фильтрами (исключить конкретные сектора, минимальный возраст компании, и т.п.).
- Поддержка других индексов (NASDAQ-100, FTSE-100).

**Суммарно v1**: ~13-19 рабочих дней одного engineer'а.

---

## 12. Что показать честно в UI / на что обратить внимание пользователю

Это research tool, но я не могу не сказать про мета-проблемы которые надо подсветить:

1. **Selection bias / survivorship**. Универс из 30 тикеров — это те, кто *стали* большими. Бэктест не отвечает на вопрос "что если бы я в 2010 не знал кто будет наверху?". Это вопрос задаёт **survivorship-free** бэктест, который требует исторических S&P 500 constituents — отдельная задача в Phase 6.

2. **In-sample bias**. Период 2010-2026 — это в основном bull market и AI-бум 2023-2025. Любая стратегия с long bias выглядит хорошо. Если хочется честную картину — нужны 2000-2010 (dot-com crash + 2008) — а у нас данных там нет.

3. **Leverage без ликвидации**. Если поставишь liquidationEnabled=false и 3x плечо в 2022 — получишь -90% и теоретически "восстановишься". В реальности тебя бы ликвидировали при -50% от gross. Поэтому я заложил обязательный toggle и в UI стоит показывать ярко-жёлтую плашку "Liquidation OFF — results are fantasy if equity drops below 25% of gross".

4. **Editorial рекомендация в About-секции**:
   > Этот инструмент полезен для понимания формы стратегии (как часто меняется состав, как глубокие просадки, как долго ты в них сидишь). Он плохо подходит для оценки **expected return** — для этого нужен правильный survivorship-free бэктест на нескольких рыночных режимах.

---

## 13. Open Questions для следующего ревью

1. Нужны ли в v1 фьючерсы или ETF (QQQ, IWM, sector SPDRs) как универс?
2. Хочешь ли inverse strategy (top-N по mcap **снизу** — мелкие компании в S&P 500)?
3. Стоит ли добавить parameter sweep mode (запустить 20 раннов разом с шагом по leverage и показать heatmap)?
4. Нужна ли поддержка позиций ниже whole share (fractional разрешены сейчас, но может быть параметр)?
5. Какой precision цен достаточен — 2 знака или 4 знака после запятой?
6. Один dataset на всё, или отдельный для S&P 100 / 500 / NASDAQ-100 в будущем?

---

**Конец спека v1.0.**
