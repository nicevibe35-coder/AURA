"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarsChart, ChartCard, EquityChart } from "@/components/charts/charts";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Segmented } from "@/components/ui/Form";
import { Card, Delta, LinkButton, MetricCard, PageHeader, SampleTag, SectionTitle, StatusBadge } from "@/components/ui/primitives";
import { PageSkeleton, EmptyState } from "@/components/ui/States";
import { Sparkline } from "@/components/ui/Sparkline";
import { dateOnly, money, num, pct, signedMoney, signedPct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { AS_OF, activityFeed, marketBySymbol, type Trade } from "@/lib/mock";
import { computeStats } from "@/lib/stats";
import { useStore } from "@/lib/store";

type Period = "1M" | "3M" | "6M" | "1Y" | "All";
const periodDays: Record<Period, number | null> = { "1M": 30, "3M": 91, "6M": 182, "1Y": 365, All: null };
const START_BALANCE = 10000;

export default function OverviewPage() {
  const loading = useMockLoading();
  const { allTrades, backtests, strategies, watchlist } = useStore();
  const [period, setPeriod] = useState<Period>("All");

  const view = useMemo(() => {
    const days = periodDays[period];
    const cutoff = days ? new Date(Date.parse(AS_OF) - days * 86400000).toISOString().slice(0, 10) : "0000-00-00";
    const before = allTrades.filter((t) => dateOnly(t.closedAt) < cutoff);
    const inPeriod = allTrades.filter((t) => dateOnly(t.closedAt) >= cutoff);
    const startEquity = START_BALANCE + before.reduce((s, t) => s + t.pnl, 0);
    const stats = computeStats(inPeriod, startEquity);
    const curve = stats.equity.map((equity, i) => ({ x: i === 0 ? "Start" : dateOnly(inPeriod[i - 1]?.closedAt ?? ""), equity }));
    return { inPeriod, stats, curve, startEquity };
  }, [allTrades, period]);

  const histogram = useMemo(() => {
    const labels = ["≤ -1R", "-1R to 0", "0 to 1R", "1R to 2R", "2R+"];
    const counts = [0, 0, 0, 0, 0];
    for (const t of view.inPeriod) {
      const r = t.rMultiple;
      counts[r <= -1 ? 0 : r < 0 ? 1 : r < 1 ? 2 : r < 2 ? 3 : 4]++;
    }
    return labels.map((label, i) => ({ label, trades: counts[i] }));
  }, [view.inPeriod]);

  const strategyRows = useMemo(
    () => strategies.map((s) => ({ strategy: s, stats: computeStats(view.inPeriod.filter((t) => t.strategyId === s.id), START_BALANCE) })).filter((r) => r.stats.trades > 0),
    [strategies, view.inPeriod],
  );

  if (loading) return (<><PageHeader title="Overview" description="Simulated account, research results and market activity." /><PageSkeleton cards={4} /></>);

  const { stats } = view;
  const equityNow = view.startEquity + stats.netPnl;

  const tradeColumns: Column<Trade>[] = [
    { key: "date", header: "Closed", sortValue: (t) => t.closedAt, cell: (t) => <span className="num text-ink-2">{dateOnly(t.closedAt)}</span> },
    { key: "market", header: "Market", sortValue: (t) => t.market, cell: (t) => <span className="font-medium">{t.market}</span> },
    { key: "r", header: "R", align: "right", sortValue: (t) => t.rMultiple, cell: (t) => <Delta value={t.rMultiple} text={`${num(Math.abs(t.rMultiple))}R`} /> },
    { key: "pnl", header: "P&L", align: "right", sortValue: (t) => t.pnl, cell: (t) => <Delta value={t.pnl} text={money(Math.abs(t.pnl))} /> },
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        description="Combined sample results across all backtest runs, plus your watchlist. Every figure is mock data."
        actions={<Segmented label="Period" value={period} onChange={setPeriod} options={(["1M", "3M", "6M", "1Y", "All"] as Period[]).map((p) => ({ value: p, label: p }))} />}
      />

      <section className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
        <MetricCard index={0} href="/paper" label="Simulated equity" value={money(equityNow, 0)} hint={`Start ${money(view.startEquity, 0)}`} />
        <MetricCard index={1} href="/analytics" label="Total return" value={signedPct(stats.returnPct)} tone={stats.returnPct >= 0 ? "gain" : "loss"} hint={signedMoney(stats.netPnl, 0)} />
        <MetricCard index={2} href="/analytics" label="Win rate" value={pct(stats.winRate)} hint={`${stats.wins}W / ${stats.losses}L`} />
        <MetricCard index={3} href="/analytics" label="Profit factor" value={stats.profitFactor === null ? "n/a" : num(stats.profitFactor)} hint="Gross win ÷ gross loss" />
        <MetricCard index={4} href="/risk" label="Max drawdown" value={`-${pct(stats.maxDrawdownPct)}`} tone="warn" hint="Peak to trough" />
        <MetricCard index={5} href="/trades" label="Total trades" value={String(stats.trades)} hint={`${backtests.length} runs combined`} />
      </section>

      {stats.trades === 0 ? (
        <Card className="mt-4"><EmptyState title="No trades in this period" hint="Pick a longer period or run a backtest." action={<LinkButton href="/backtesting" variant="primary">Open Backtesting</LinkButton>} /></Card>
      ) : (
        <>
          <section className="mt-4 grid gap-4 xl:grid-cols-3">
            <ChartCard className="xl:col-span-2" title="Equity curve" subtitle={`Period: ${period}`}>
              <EquityChart data={view.curve} series={[{ key: "equity", name: "Equity" }]} valueFormat={(v) => money(v, 0)} />
            </ChartCard>
            <ChartCard title="Performance distribution" subtitle="Trades by R multiple">
              <BarsChart data={histogram} series={[{ key: "trades", name: "Trades" }]} signColors={false} />
            </ChartCard>
          </section>

          <section className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card>
              <SectionTitle title="Recent trades" right={<><SampleTag /><Link href="/trades" className="text-xs text-info hover:underline">View all</Link></>} />
              <DataTable columns={tradeColumns} rows={[...view.inPeriod].reverse().slice(0, 25)} rowKey={(t) => t.id} pageSize={6} compact />
            </Card>

            <Card>
              <SectionTitle title="Strategy performance" right={<SampleTag />} />
              <div className="space-y-3">
                {strategyRows.map(({ strategy, stats: s }) => (
                  <div key={strategy.id} className="rounded-[12px] border border-line p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium">{strategy.name}</span>
                      <Delta value={s.netPnl} text={signedMoney(s.netPnl, 0)} />
                    </div>
                    <div className="num mt-1.5 flex gap-4 text-xs text-ink-3">
                      <span>{s.trades} trades</span><span>{pct(s.winRate, 0)} win</span><span>PF {s.profitFactor === null ? "n/a" : num(s.profitFactor)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <SectionTitle title="Watchlist" right={<Link href="/watchlist" className="text-xs text-info hover:underline">Manage</Link>} />
              {watchlist.length === 0 ? (
                <EmptyState title="Nothing watched yet" hint="Star an instrument on the Markets page." action={<LinkButton href="/markets">Open Markets</LinkButton>} />
              ) : (
                <ul className="divide-y divide-line">
                  {watchlist.map((symbol) => {
                    const m = marketBySymbol(symbol);
                    if (!m) return null;
                    return (
                      <li key={symbol} className="flex items-center justify-between gap-3 py-2.5">
                        <div><p className="text-[13px] font-medium">{m.symbol}</p><p className="num text-xs text-ink-3">{num(m.last, m.decimals)}</p></div>
                        <Sparkline values={m.series} width={72} height={24} />
                        <Delta value={m.changePct} text={signedPct(m.changePct)} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </section>

          <section className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <SectionTitle title="Recent backtests" right={<Link href="/backtesting" className="text-xs text-info hover:underline">Open Backtesting</Link>} />
              <ul className="divide-y divide-line">
                {backtests.slice(0, 4).map((b) => {
                  const s = computeStats(b.trades, b.startingBalance);
                  return (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-[13px] font-medium">{b.name}</p>
                        <p className="num text-xs text-ink-3">{b.from} → {b.to} · {s.trades} trades</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Delta value={s.returnPct} text={signedPct(s.returnPct)} />
                        <StatusBadge status="Complete" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <Card>
              <SectionTitle title="Market activity" right={<SampleTag />} />
              <ul className="space-y-3">
                {activityFeed.map((a) => (
                  <li key={a.id} className="flex gap-3 text-[13px]">
                    <span className="num w-11 shrink-0 text-ink-3">{a.time}</span>
                    <span className="text-ink-2">{a.text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        </>
      )}
    </>
  );
}
