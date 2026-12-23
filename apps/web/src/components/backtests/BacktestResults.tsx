"use client";

import { useMemo, useState } from "react";
import { ChartCard, DrawdownChart, EquityChart } from "@/components/charts/charts";
import { TradeDrawer } from "@/components/trades/TradeDrawer";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Card, Delta, MetricCard, Notice, SectionTitle, StatusBadge } from "@/components/ui/primitives";
import { dateTime, money, num, pct, signedMoney, signedPct } from "@/lib/format";
import type { Backtest, Trade } from "@/lib/mock";
import { computeStats } from "@/lib/stats";

export function BacktestResults({ run }: { run: Backtest }) {
  const [selected, setSelected] = useState<Trade | null>(null);
  const stats = useMemo(() => computeStats(run.trades, run.startingBalance), [run]);
  const curve = stats.equity.map((equity, i) => ({ x: i, equity }));
  const dd = stats.drawdown.map((d, i) => ({ x: i, dd: d }));

  const columns: Column<Trade>[] = [
    { key: "n", header: "#", sortValue: (t) => t.openedAt, cell: (t) => <span className="num text-ink-3">{t.id.split("-t")[1]}</span> },
    { key: "open", header: "Entry", sortValue: (t) => t.openedAt, cell: (t) => <span className="num">{dateTime(t.openedAt)}</span> },
    { key: "close", header: "Exit", sortValue: (t) => t.closedAt, cell: (t) => <span className="num text-ink-2">{dateTime(t.closedAt)}</span> },
    { key: "dir", header: "Direction", sortValue: (t) => t.direction, cell: (t) => t.direction },
    { key: "rr", header: "Planned R:R", align: "right", sortValue: (t) => t.plannedRR, cell: (t) => <span className="num">1 : {num(t.plannedRR, 1)}</span> },
    { key: "r", header: "Result (R)", align: "right", sortValue: (t) => t.rMultiple, cell: (t) => <Delta value={t.rMultiple} text={`${num(Math.abs(t.rMultiple))}R`} /> },
    { key: "pnl", header: "P&L", align: "right", sortValue: (t) => t.pnl, cell: (t) => <Delta value={t.pnl} text={money(Math.abs(t.pnl))} /> },
    { key: "res", header: "", cell: (t) => <StatusBadge status={t.result} /> },
  ];

  return (
    <div className="space-y-4">
      <Notice tone="warn">
        <strong>SAMPLE results.</strong> These trades are generated for layout preview and were not produced by a strategy or market data. They say nothing about future performance.
      </Notice>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard label="Net P&L" value={signedMoney(stats.netPnl, 0)} tone={stats.netPnl >= 0 ? "gain" : "loss"} hint={signedPct(stats.returnPct)} />
        <MetricCard label="Win rate" value={pct(stats.winRate)} hint={`${stats.wins}W / ${stats.losses}L of ${stats.trades}`} />
        <MetricCard label="Profit factor" value={stats.profitFactor === null ? "n/a" : num(stats.profitFactor)} hint={`Expectancy ${num(stats.expectancyR)}R`} />
        <MetricCard label="Max drawdown" value={`-${pct(stats.maxDrawdownPct)}`} tone="warn" hint={`Avg R:R 1 : ${num(stats.avgRealisedRR, 1)}`} />
      </section>

      <ChartCard title="Equity and drawdown" subtitle={`${run.name} · ${run.from} to ${run.to}`}>
        <EquityChart data={curve} series={[{ key: "equity", name: "Equity" }]} valueFormat={(v) => money(v, 0)} height={220} syncId="bt" />
        <DrawdownChart data={dd} height={120} syncId="bt" />
      </ChartCard>

      <Card>
        <SectionTitle title="Trades" right={<span className="text-xs text-ink-3">Click a row for details</span>} />
        <DataTable columns={columns} rows={run.trades} rowKey={(t) => t.id} onRowClick={setSelected} pageSize={10} compact />
      </Card>
      <TradeDrawer trade={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
