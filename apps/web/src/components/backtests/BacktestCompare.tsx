"use client";

import { useMemo } from "react";
import { ChartCard, EquityChart, seriesColors } from "@/components/charts/charts";
import { Card, Delta, SectionTitle } from "@/components/ui/primitives";
import { num, pct, signedMoney, signedPct } from "@/lib/format";
import type { Backtest } from "@/lib/mock";
import { computeStats } from "@/lib/stats";

export function BacktestCompare({ runs }: { runs: Backtest[] }) {
  const stats = useMemo(() => runs.map((r) => computeStats(r.trades, r.startingBalance)), [runs]);

  // Overlay by trade number, as percentage return, so runs of different size line up.
  const longest = Math.max(...stats.map((s) => s.equity.length));
  const overlay = Array.from({ length: longest }, (_, i) => {
    const point: Record<string, number> = { x: i };
    runs.forEach((r, j) => {
      const e = stats[j].equity[i];
      if (e !== undefined) point[`r${j}`] = Math.round(((e - r.startingBalance) / r.startingBalance) * 10000) / 100;
    });
    return point;
  });

  const rows: { label: string; render: (i: number) => React.ReactNode }[] = [
    { label: "Market · timeframe", render: (i) => `${runs[i].market} · ${runs[i].timeframe}` },
    { label: "Date range", render: (i) => <span className="num text-xs">{runs[i].from} → {runs[i].to}</span> },
    { label: "Trades", render: (i) => <span className="num">{stats[i].trades}</span> },
    { label: "Win rate", render: (i) => <span className="num">{pct(stats[i].winRate)}</span> },
    { label: "Net P&L", render: (i) => <Delta value={stats[i].netPnl} text={signedMoney(stats[i].netPnl, 0)} /> },
    { label: "Return", render: (i) => <Delta value={stats[i].returnPct} text={signedPct(stats[i].returnPct)} /> },
    { label: "Profit factor", render: (i) => <span className="num">{stats[i].profitFactor === null ? "n/a" : num(stats[i].profitFactor!)}</span> },
    { label: "Max drawdown", render: (i) => <span className="num">-{pct(stats[i].maxDrawdownPct)}</span> },
    { label: "Expectancy", render: (i) => <span className="num">{num(stats[i].expectancyR)}R</span> },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title={`Comparing ${runs.length} runs`} />
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-max text-[13px]">
            <thead>
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-ink-3">Metric</th>
                {runs.map((r, i) => (
                  <th key={r.id} className="px-3 py-2 text-left text-xs font-semibold">
                    <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: seriesColors[i] }} />{r.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-line">
                  <td className="px-3 py-2.5 text-ink-3">{row.label}</td>
                  {runs.map((r, i) => <td key={r.id} className="px-3 py-2.5">{row.render(i)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <ChartCard title="Equity curves overlaid" subtitle="Return % by trade number">
        <EquityChart data={overlay} series={runs.map((r, i) => ({ key: `r${i}`, name: r.name }))} valueFormat={(v) => `${v}%`} />
      </ChartCard>
    </div>
  );
}
