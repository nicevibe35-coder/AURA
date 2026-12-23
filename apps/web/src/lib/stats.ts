// PREVIEW MATHS for the mock data only.
// The Python engine (Stage 7) is the single source of truth for real results.
// Stage 8 deletes this file's use in the UI and reads the API's numbers instead.

export type TradeLike = { closedAt: string; pnl: number; rMultiple: number; plannedRR: number };

export type Stats = {
  trades: number;
  wins: number;
  losses: number;
  winRate: number; // percent
  netPnl: number;
  returnPct: number;
  profitFactor: number | null; // null when there are no losing trades
  avgWin: number;
  avgLoss: number;
  expectancyR: number;
  avgRealisedRR: number;
  maxDrawdownPct: number; // positive number, e.g. 6.1
  equity: number[]; // starts with the starting balance
  drawdown: number[]; // percent, 0 or negative, same length as equity
};

export function computeStats(trades: TradeLike[], startBalance: number): Stats {
  const sorted = [...trades].sort((a, b) => a.closedAt.localeCompare(b.closedAt));
  let equity = startBalance;
  let peak = startBalance;
  let maxDd = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  let rSum = 0;
  const equityCurve = [startBalance];
  const drawdown = [0];

  for (const t of sorted) {
    equity += t.pnl;
    peak = Math.max(peak, equity);
    const dd = peak > 0 ? ((equity - peak) / peak) * 100 : 0;
    maxDd = Math.min(maxDd, dd);
    equityCurve.push(Math.round(equity * 100) / 100);
    drawdown.push(Math.round(dd * 100) / 100);
    rSum += t.rMultiple;
    if (t.pnl > 0) {
      wins++;
      grossWin += t.pnl;
    } else if (t.pnl < 0) {
      losses++;
      grossLoss += -t.pnl;
    }
  }

  const n = sorted.length;
  const netPnl = equity - startBalance;
  return {
    trades: n,
    wins,
    losses,
    winRate: n ? (wins / n) * 100 : 0,
    netPnl,
    returnPct: startBalance ? (netPnl / startBalance) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    avgWin: wins ? grossWin / wins : 0,
    avgLoss: losses ? -grossLoss / losses : 0,
    expectancyR: n ? rSum / n : 0,
    avgRealisedRR: n ? sorted.reduce((s, t) => s + t.plannedRR, 0) / n : 0,
    maxDrawdownPct: Math.abs(maxDd),
    equity: equityCurve,
    drawdown,
  };
}
