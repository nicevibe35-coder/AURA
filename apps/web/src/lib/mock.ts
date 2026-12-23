// SAMPLE DATA ONLY.
// Everything in this file is generated for layout preview. It is not market data,
// not a real backtest and not trading performance. Stage 8 replaces it with API data.

export const AS_OF = "2026-12-19";

// ---------- deterministic random numbers (same output on server and browser) ----------
export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- markets ----------
export type MarketClass = "Metals" | "Forex" | "Indices" | "Crypto";

export type Market = {
  symbol: string;
  name: string;
  cls: MarketClass;
  session: string;
  last: number;
  changePct: number;
  decimals: number;
  contract: number; // units per 1.0 lot, used only for mock P&L
  status: "Open" | "Closed";
  series: number[];
};

function makeSeries(seed: number, last: number, volatility: number, n = 30) {
  const r = rng(seed);
  const raw = [100];
  for (let i = 1; i < n; i++) raw.push(raw[i - 1] * (1 + (r() - 0.5) * volatility));
  const scale = last / raw[raw.length - 1];
  return raw.map((v) => v * scale);
}

const marketSeeds: [string, string, MarketClass, string, number, number, number, number, "Open" | "Closed"][] = [
  // symbol, name, class, session, last, decimals, contract, volatility, status
  ["XAUUSD", "Gold / US Dollar", "Metals", "24h", 2652.4, 2, 100, 0.012, "Open"],
  ["XAGUSD", "Silver / US Dollar", "Metals", "24h", 31.18, 3, 5000, 0.02, "Open"],
  ["EURUSD", "Euro / US Dollar", "Forex", "24h", 1.0482, 5, 100000, 0.004, "Open"],
  ["GBPUSD", "Pound / US Dollar", "Forex", "24h", 1.2655, 5, 100000, 0.005, "Open"],
  ["AUDUSD", "Aussie / US Dollar", "Forex", "24h", 0.6341, 5, 100000, 0.005, "Open"],
  ["NAS100", "Nasdaq 100", "Indices", "Cash hours", 21480.5, 1, 1, 0.01, "Closed"],
  ["US30", "Dow Jones 30", "Indices", "Cash hours", 43620.0, 1, 1, 0.008, "Closed"],
  ["SPX500", "S&P 500", "Indices", "Cash hours", 5985.2, 1, 1, 0.008, "Closed"],
  ["BTCUSD", "Bitcoin / US Dollar", "Crypto", "24/7", 96850.0, 1, 1, 0.03, "Open"],
  ["ETHUSD", "Ether / US Dollar", "Crypto", "24/7", 3612.4, 2, 1, 0.035, "Open"],
];

export const markets: Market[] = marketSeeds.map(([symbol, name, cls, session, last, decimals, contract, vol, status], i) => {
  const series = makeSeries(100 + i, last, vol);
  const changePct = ((series[series.length - 1] - series[series.length - 2]) / series[series.length - 2]) * 100;
  return { symbol, name, cls, session, last, decimals, contract, status, series, changePct: Math.round(changePct * 100) / 100 };
});

export const marketBySymbol = (symbol: string) => markets.find((m) => m.symbol === symbol);

/** A stable pseudo price near the sample last price, used for mock exits. Not a real quote. */
export function samplePriceNear(symbol: string, key: string) {
  const m = marketBySymbol(symbol);
  if (!m) return 0;
  const drift = ((hashString(key) % 61) - 30) / 10000; // within +/-0.3%
  return Math.round(m.last * (1 + drift) * 10 ** m.decimals) / 10 ** m.decimals;
}

// ---------- strategies ----------
export const CONCEPTS = [
  { key: "structure", label: "Higher-timeframe market structure" },
  { key: "sweep", label: "Liquidity sweep" },
  { key: "choch", label: "Change of character (CHoCH)" },
  { key: "orderBlock", label: "Order block retest" },
  { key: "rejection", label: "Rejection confirmation" },
] as const;

export type ConceptKey = (typeof CONCEPTS)[number]["key"];

export type Strategy = {
  id: string;
  name: string;
  markets: string[];
  htf: "4H" | "1H";
  execTf: "5M" | "15M";
  concepts: Record<ConceptKey, boolean>;
  maxHoldHours: number;
  stopPoints: number;
  rewardRatio: number;
  riskPct: number;
  maxTradesPerDay: number;
  status: "Active" | "Draft";
  editedAt: string;
};

const allConcepts: Record<ConceptKey, boolean> = { structure: true, sweep: true, choch: true, orderBlock: true, rejection: true };

export const emptyStrategy = (): Omit<Strategy, "id" | "editedAt"> => ({
  name: "",
  markets: ["XAUUSD"],
  htf: "4H",
  execTf: "15M",
  concepts: { ...allConcepts },
  maxHoldHours: 8,
  stopPoints: 40,
  rewardRatio: 2,
  riskPct: 1,
  maxTradesPerDay: 2,
  status: "Draft",
});

export const seedStrategies: Strategy[] = [
  { id: "s1", name: "XAUUSD Structure Sweep", markets: ["XAUUSD"], htf: "4H", execTf: "15M", concepts: { ...allConcepts }, maxHoldHours: 8, stopPoints: 40, rewardRatio: 2, riskPct: 1, maxTradesPerDay: 2, status: "Active", editedAt: "2026-12-10" },
  { id: "s2", name: "FX Liquidity Retest", markets: ["EURUSD", "GBPUSD"], htf: "1H", execTf: "5M", concepts: { ...allConcepts, choch: false }, maxHoldHours: 6, stopPoints: 12, rewardRatio: 2.5, riskPct: 0.75, maxTradesPerDay: 2, status: "Active", editedAt: "2026-11-28" },
  { id: "s3", name: "Index CHoCH Pullback", markets: ["NAS100", "US30"], htf: "4H", execTf: "15M", concepts: { ...allConcepts, sweep: false }, maxHoldHours: 8, stopPoints: 60, rewardRatio: 2, riskPct: 0.5, maxTradesPerDay: 1, status: "Draft", editedAt: "2026-12-02" },
];

// ---------- trades and backtests ----------
export type Trade = {
  id: string;
  backtestId: string;
  strategyId: string;
  market: string;
  direction: "Long" | "Short";
  openedAt: string;
  closedAt: string;
  holdMin: number;
  session: "Asia" | "London" | "New York";
  plannedRR: number;
  rMultiple: number;
  pnl: number;
  result: "Win" | "Loss" | "Breakeven";
};

export type Backtest = {
  id: string;
  name: string;
  strategyId: string;
  market: string;
  timeframe: string;
  from: string;
  to: string;
  startingBalance: number;
  riskPct: number;
  maxConcurrent: number;
  createdAt: string;
  trades: Trade[];
};

export type BacktestConfig = Omit<Backtest, "id" | "name" | "createdAt" | "trades" | "strategyId">;

type GenOptions = BacktestConfig & { id: string; seed: number; count: number; winProb: number };

function generateTrades(o: GenOptions): Trade[] {
  const r = rng(o.seed);
  const start = Date.parse(`${o.from}T00:00:00Z`);
  const end = Date.parse(`${o.to}T00:00:00Z`);
  const offsets = Array.from({ length: o.count }, () => r()).sort((a, b) => a - b);
  const riskAmount = (o.startingBalance * o.riskPct) / 100;

  return offsets.map((offset, i) => {
    const day = new Date(start + offset * (end - start));
    if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() === 6) day.setUTCDate(day.getUTCDate() + 2);
    const sessionRoll = r();
    const session = sessionRoll < 0.2 ? "Asia" : sessionRoll < 0.6 ? "London" : "New York";
    const hour = session === "Asia" ? 2 + Math.floor(r() * 4) : session === "London" ? 8 + Math.floor(r() * 4) : 13 + Math.floor(r() * 5);
    day.setUTCHours(hour, Math.floor(r() * 60), 0, 0);
    const holdMin = 20 + Math.floor(r() * 440);
    const plannedRR = Math.round((2 + r() * 1.2) * 10) / 10;
    const win = r() < o.winProb;
    const rMultiple = Math.round((win ? plannedRR * (0.8 + r() * 0.2) : -(0.85 + r() * 0.15)) * 100) / 100;
    const closed = new Date(day.getTime() + holdMin * 60000);
    return {
      id: `${o.id}-t${i + 1}`,
      backtestId: o.id,
      strategyId: "",
      market: o.market,
      direction: r() < 0.5 ? "Long" : "Short",
      openedAt: day.toISOString(),
      closedAt: closed.toISOString(),
      holdMin,
      session,
      plannedRR,
      rMultiple,
      pnl: Math.round(rMultiple * riskAmount * 100) / 100,
      result: rMultiple > 0.05 ? "Win" : rMultiple < -0.05 ? "Loss" : "Breakeven",
    };
  });
}

export function buildBacktest(opts: {
  id: string;
  strategy: Strategy;
  config: BacktestConfig;
  createdAt: string;
  seed?: number;
  count?: number;
  winProb?: number;
}): Backtest {
  const { id, strategy, config, createdAt } = opts;
  const seed = opts.seed ?? hashString(JSON.stringify(config) + strategy.id);
  const days = Math.max(1, (Date.parse(config.to) - Date.parse(config.from)) / 86400000);
  const count = opts.count ?? Math.max(8, Math.min(120, Math.round(days / 4)));
  const trades = generateTrades({ ...config, id, seed, count, winProb: opts.winProb ?? 0.44 }).map((t) => ({ ...t, strategyId: strategy.id }));
  return { id, name: `${strategy.name} · ${config.market} ${config.timeframe}`, strategyId: strategy.id, market: config.market, timeframe: config.timeframe, from: config.from, to: config.to, startingBalance: config.startingBalance, riskPct: config.riskPct, maxConcurrent: config.maxConcurrent, createdAt, trades };
}

const byId = (id: string) => seedStrategies.find((s) => s.id === id)!;
const cfg = (market: string, timeframe: string, from: string, to: string, riskPct: number): BacktestConfig => ({ market, timeframe, from, to, startingBalance: 10000, riskPct, maxConcurrent: 2 });

export const seedBacktests: Backtest[] = [
  buildBacktest({ id: "bt1", strategy: byId("s1"), config: cfg("XAUUSD", "15M", "2026-01-05", "2026-06-30", 1), createdAt: "2026-07-02", seed: 11, count: 46, winProb: 0.47 }),
  buildBacktest({ id: "bt2", strategy: byId("s1"), config: cfg("XAUUSD", "5M", "2026-07-01", "2026-12-15", 1), createdAt: "2026-12-16", seed: 22, count: 52, winProb: 0.45 }),
  buildBacktest({ id: "bt3", strategy: byId("s2"), config: cfg("EURUSD", "5M", "2026-03-02", "2026-11-30", 0.75), createdAt: "2026-12-01", seed: 33, count: 44, winProb: 0.36 }),
  buildBacktest({ id: "bt4", strategy: byId("s3"), config: cfg("NAS100", "15M", "2026-04-01", "2026-12-04", 0.5), createdAt: "2026-12-05", seed: 44, count: 38, winProb: 0.5 }),
];

// ---------- paper trading ----------
export type Position = {
  id: string;
  symbol: string;
  side: "Buy" | "Sell";
  size: number;
  entry: number;
  stopLoss: number;
  takeProfit: number | null;
  openedAt: string;
  status: "Open" | "Closed";
  exit?: number;
  closedAt?: string;
  realisedPnl?: number;
};

export type Order = {
  id: string;
  symbol: string;
  side: "Buy" | "Sell";
  type: "Market" | "Limit";
  size: number;
  price: number;
  status: "Filled" | "Pending" | "Cancelled";
  createdAt: string;
};

export const PAPER_START_BALANCE = 10000;

export const seedPositions: Position[] = [
  { id: "p1", symbol: "XAUUSD", side: "Buy", size: 0.1, entry: 2641.2, stopLoss: 2625.0, takeProfit: 2675.0, openedAt: "2026-12-18T09:30:00.000Z", status: "Open" },
  { id: "p2", symbol: "EURUSD", side: "Sell", size: 0.2, entry: 1.0511, stopLoss: 1.0545, takeProfit: 1.0440, openedAt: "2026-12-18T14:05:00.000Z", status: "Open" },
  { id: "p3", symbol: "GBPUSD", side: "Buy", size: 0.1, entry: 1.2610, stopLoss: 1.2570, takeProfit: 1.2700, openedAt: "2026-12-16T08:10:00.000Z", status: "Closed", exit: 1.2662, closedAt: "2026-12-16T12:40:00.000Z", realisedPnl: 52 },
];

export const seedOrders: Order[] = [
  { id: "o1", symbol: "XAUUSD", side: "Buy", type: "Market", size: 0.1, price: 2641.2, status: "Filled", createdAt: "2026-12-18T09:30:00.000Z" },
  { id: "o2", symbol: "EURUSD", side: "Sell", type: "Market", size: 0.2, price: 1.0511, status: "Filled", createdAt: "2026-12-18T14:05:00.000Z" },
  { id: "o3", symbol: "NAS100", side: "Buy", type: "Limit", size: 1, price: 21300, status: "Pending", createdAt: "2026-12-19T07:45:00.000Z" },
];

// ---------- risk ----------
export type RiskLimits = { maxRiskPct: number; maxDailyLossPct: number; maxPositions: number; maxMarketRiskPct: number };
export const seedRiskLimits: RiskLimits = { maxRiskPct: 1, maxDailyLossPct: 3, maxPositions: 3, maxMarketRiskPct: 2 };
export const SAMPLE_DAILY_LOSS_PCT = 1.2;

// ---------- calendar, data sources, activity, notifications ----------
export type CalendarEvent = { id: string; date: string; time: string; currency: string; name: string; impact: "High" | "Medium" | "Low"; forecast: string; previous: string };

export const calendarEvents: CalendarEvent[] = [
  { id: "e1", date: "2026-12-21", time: "13:30", currency: "USD", name: "Sample inflation release", impact: "High", forecast: "0.3%", previous: "0.2%" },
  { id: "e2", date: "2026-12-21", time: "15:00", currency: "USD", name: "Sample housing data", impact: "Low", forecast: "4.1M", previous: "4.0M" },
  { id: "e3", date: "2026-12-22", time: "09:00", currency: "EUR", name: "Sample business survey", impact: "Medium", forecast: "94.2", previous: "93.8" },
  { id: "e4", date: "2026-12-22", time: "13:30", currency: "USD", name: "Sample growth estimate", impact: "High", forecast: "2.8%", previous: "2.8%" },
  { id: "e5", date: "2026-12-24", time: "08:30", currency: "GBP", name: "Sample retail figures", impact: "Medium", forecast: "0.4%", previous: "0.1%" },
  { id: "e6", date: "2026-12-24", time: "13:30", currency: "USD", name: "Sample jobless claims", impact: "Medium", forecast: "224K", previous: "220K" },
  { id: "e7", date: "2026-12-25", time: "00:00", currency: "ALL", name: "Sample market holiday", impact: "Low", forecast: "-", previous: "-" },
];

export type DataSource = { id: string; name: string; type: string; status: "Connected" | "Syncing" | "Error" | "Not connected"; lastSync: string; detail: string; coverage: string; timezone: string; note: string };

export const dataSources: DataSource[] = [
  { id: "d1", name: "CSV upload", type: "File", status: "Connected", lastSync: "2026-12-18 21:10", detail: "Your own exported candle files, validated on import.", coverage: "Sample: XAUUSD 5M, 2026-01 to 2026-12", timezone: "UTC", note: "Planned for Stage 5. Nothing is uploaded in this prototype." },
  { id: "d2", name: "Local Parquet store", type: "Local storage", status: "Syncing", lastSync: "2026-12-19 12:55", detail: "Historical candles stored locally and queried with DuckDB.", coverage: "Sample: 3 symbols, 2 timeframes", timezone: "UTC", note: "Planned for Stage 5. Candles will never be stored in Supabase." },
  { id: "d3", name: "Free public market API", type: "API", status: "Error", lastSync: "Never", detail: "A free provider adapter. Needs an API key set as an environment variable.", coverage: "Unknown until connected", timezone: "UTC", note: "Sample error: API key missing. Coverage differs by provider and symbol." },
  { id: "d4", name: "Broker data feed", type: "Broker", status: "Not connected", lastSync: "Never", detail: "Read-only market data from a broker, where the provider permits it.", coverage: "Not available", timezone: "Provider default", note: "Future work. No broker credentials are requested in this version." },
];

export const activityFeed = [
  { id: "a1", time: "12:40", text: "Sample: XAUUSD range expanded during the London session" },
  { id: "a2", time: "11:15", text: "Sample: EURUSD tested the previous day high" },
  { id: "a3", time: "09:05", text: "Sample: NAS100 limit order pending at 21,300" },
  { id: "a4", time: "08:00", text: "Sample: Backtest completed for XAUUSD 5M" },
];

export const notifications = [
  { id: "n1", text: "Sample: backtest XAUUSD 5M finished", time: "3d ago" },
  { id: "n2", text: "Sample: data source needs an API key", time: "5d ago" },
  { id: "n3", text: "Sample: daily loss at 40% of limit", time: "1h ago" },
];

export const SESSIONS = ["Asia", "London", "New York"] as const;
export const TIMEFRAMES = ["5M", "15M"] as const;
