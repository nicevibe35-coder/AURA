"use client";

import { useMemo, useState } from "react";
import { BarsChart, ChartCard, DrawdownChart, EquityChart } from "@/components/charts/charts";
import { FilterSelect } from "@/components/ui/Form";
import { Card, PageHeader } from "@/components/ui/primitives";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { dateOnly, money, monthKey, num, pct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { SESSIONS } from "@/lib/mock";
import { computeStats } from "@/lib/stats";
import { useStore } from "@/lib/store";

const START = 10000;

export default function AnalyticsPage() {
  const loading = useMockLoading();
  const { allTrades, strategies } = useStore();
  const [strategy, setStrategy] = useState("all");
  const [market, setMarket] = useState("all");

  const markets = useMemo(() => Array.from(new Set(allTrades.map((t) => t.market))), [allTrades]);
  const trades = useMemo(() => allTrades.filter((t) => (strategy === "all" || t.strategyId === strategy) && (market === "all" || t.market === market)), [allTrades, strategy, market]);
  const stats = useMemo(() => computeStats(trades, START), [trades]);

  const data = useMemo(() => {
    const equity = stats.equity.map((e, i) => ({ x: i === 0 ? "Start" : dateOnly(trades[i - 1]?.closedAt ?? ""), equity: e }));
    const dd = stats.drawdown.map((d, i) => ({ x: i, dd: d }));
    const months = new Map<string, number>();
    for (const t of trades) months.set(monthKey(t.closedAt), (months.get(monthKey(t.closedAt)) ?? 0) + t.pnl);
    const monthly = [...months.entries()].sort().map(([label, pnl]) => ({ label, pnl: Math.round(pnl) }));

    const winLoss = [
      { label: "Wins", count: stats.wins },
      { label: "Losses", count: stats.losses },
      { label: "Breakeven", count: stats.trades - stats.wins - stats.losses },
    ];
    const buckets = ["≤ -1R", "-1 to 0R", "0 to 1R", "1 to 2R", "2 to 3R", "3R+"];
    const counts = [0, 0, 0, 0, 0, 0];
    for (const t of trades) counts[t.rMultiple <= -1 ? 0 : t.rMultiple < 0 ? 1 : t.rMultiple < 1 ? 2 : t.rMultiple < 2 ? 3 : t.rMultiple < 3 ? 4 : 5]++;
    const rDist = buckets.map((label, i) => ({ label, trades: counts[i] }));

    const byMarket = markets.map((m) => ({ label: m, pnl: Math.round(trades.filter((t) => t.market === m).reduce((s, t) => s + t.pnl, 0)) }));
    const bySession = SESSIONS.map((s) => {
      const sub = trades.filter((t) => t.session === s);
      return { label: s, pnl: Math.round(sub.reduce((a, t) => a + t.pnl, 0)), winRate: sub.length ? Math.round((sub.filter((t) => t.pnl > 0).length / sub.length) * 100) : 0 };
    });
    const byStrategy = strategies.map((s) => ({ label: s.name.length > 14 ? `${s.name.slice(0, 13)}…` : s.name, pnl: Math.round(trades.filter((t) => t.strategyId === s.id).reduce((a, t) => a + t.pnl, 0)) })).filter((r) => r.pnl !== 0);
    return { equity, dd, monthly, winLoss, rDist, byMarket, bySession, byStrategy };
  }, [trades, stats, markets, strategies]);

  if (loading) return (<><PageHeader title="Analytics" description="Performance analysis." /><PageSkeleton cards={4} /></>);

  const empty = trades.length === 0;
  const dollars = (v: number) => money(v, 0);

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Charts built from the sample trades. Filter by strategy or market. The real analytics come from the Python engine in Stage 7."
        actions={
          <>
            <FilterSelect label="Strategy" value={strategy} onChange={setStrategy} options={[{ value: "all", label: "All strategies" }, ...strategies.map((s) => ({ value: s.id, label: s.name }))]} />
            <FilterSelect label="Market" value={market} onChange={setMarket} options={[{ value: "all", label: "All markets" }, ...markets.map((m) => ({ value: m, label: m }))]} />
          </>
        }
      />

      {empty ? (
        <Card><EmptyState title="No trades for this filter" hint="Choose a different strategy or market." /></Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              ["Trades", String(stats.trades)],
              ["Win rate", pct(stats.winRate)],
              ["Profit factor", stats.profitFactor === null ? "n/a" : num(stats.profitFactor)],
              ["Expectancy", `${num(stats.expectancyR)}R`],
              ["Max drawdown", `-${pct(stats.maxDrawdownPct)}`],
            ].map(([label, value]) => (
              <Card key={label} className="py-4"><p className="text-xs text-ink-3">{label}</p><p className="num mt-2 text-xl font-semibold">{value}</p></Card>
            ))}
          </section>

          <section className="mt-4 grid gap-4 xl:grid-cols-2">
            <ChartCard title="Equity" subtitle="Cumulative, starting from $10,000">
              <EquityChart data={data.equity} series={[{ key: "equity", name: "Equity" }]} valueFormat={dollars} syncId="an" />
            </ChartCard>
            <ChartCard title="Drawdown" subtitle="Percent below the previous peak">
              <DrawdownChart data={data.dd} height={260} syncId="an" />
            </ChartCard>
            <ChartCard title="Monthly performance" subtitle="Net P&L by month">
              <BarsChart data={data.monthly} series={[{ key: "pnl", name: "P&L" }]} signColors valueFormat={dollars} />
            </ChartCard>
            <ChartCard title="Win / loss distribution" subtitle="Number of trades by result">
              <BarsChart data={data.winLoss} series={[{ key: "count", name: "Trades" }]} />
            </ChartCard>
            <ChartCard title="Risk / reward distribution" subtitle="Trades by realised R multiple">
              <BarsChart data={data.rDist} series={[{ key: "trades", name: "Trades" }]} />
            </ChartCard>
            <ChartCard title="Market performance" subtitle="Net P&L by market">
              <BarsChart data={data.byMarket} series={[{ key: "pnl", name: "P&L" }]} signColors valueFormat={dollars} />
            </ChartCard>
            <ChartCard title="Session analysis" subtitle="Net P&L by trading session (UTC hours)">
              <BarsChart data={data.bySession} series={[{ key: "pnl", name: "P&L" }]} signColors valueFormat={dollars} />
            </ChartCard>
            <ChartCard title="Strategy comparison" subtitle="Net P&L by strategy" empty={data.byStrategy.length === 0}>
              <BarsChart data={data.byStrategy} series={[{ key: "pnl", name: "P&L" }]} signColors valueFormat={dollars} />
            </ChartCard>
          </section>
        </>
      )}
    </>
  );
}
