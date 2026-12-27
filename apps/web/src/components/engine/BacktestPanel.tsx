"use client";

import { Play } from "lucide-react";
import { useMemo, useState } from "react";
import { AssistantChat } from "@/components/ai/AssistantChat";
import { ChartCard, EquityChart } from "@/components/charts/charts";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Form";
import { Button, Card, Delta, MetricCard, Notice, SectionTitle, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
import { dateTime, money, num, pct, signedMoney, signedPct } from "@/lib/format";
import { api, describeError, useApiList, type ApiBacktest, type ApiStrategy, type Dataset, type EngineTrade } from "@/lib/api";
import { DatasetSelect, datasetKey, parseDatasetKey } from "./common";
import { StrategyPicker } from "./StrategyPicker";

export function BacktestPanel() {
  const toast = useToast();
  const datasets = useApiList<Dataset>("/api/data/datasets");
  const strategies = useApiList<ApiStrategy>("/api/strategies");
  const history = useApiList<ApiBacktest>("/api/backtests");
  const [dsKey, setDsKey] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [balance, setBalance] = useState(10000);
  const [risk, setRisk] = useState(1);
  const [spread, setSpread] = useState<string>("");
  const [slippage, setSlippage] = useState<string>("");
  const [commission, setCommission] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ApiBacktest | null>(null);

  const dsList = datasets.data ?? [];
  const stList = strategies.data ?? [];
  const activeDs = dsKey || (dsList[0] ? datasetKey(dsList[0]) : "");
  const activeStrategy = strategyId || stList[0]?.id || "";
  const optional = (v: string) => (v.trim() === "" ? null : Number(v));

  async function run() {
    setBusy(true); setError("");
    try {
      const bt = await api<ApiBacktest>("/api/backtests", { method: "POST", json: { strategy_id: activeStrategy, dataset: parseDatasetKey(activeDs), start: start || null, end: end || null, settings: { initial_balance: balance, risk_pct: risk, spread: optional(spread), slippage: optional(slippage), commission_per_lot: optional(commission) } } });
      setResult(bt);
      if (bt.status === "failed") setError(bt.error ?? "The backtest failed."); else toast("Backtest complete");
      history.reload();
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  }

  async function open(id: string) {
    try { setResult(await api<ApiBacktest>(`/api/backtests/${id}`)); } catch (e) { setError(describeError(e)); }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <Card className="h-fit">
        <SectionTitle title="Real engine run" />
        <div className="space-y-4">
          <DatasetSelect datasets={dsList} value={activeDs} onChange={setDsKey} />
          <StrategyPicker strategies={stList} value={activeStrategy} onChange={setStrategyId} onCreated={strategies.reload} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="From (optional)" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input label="To (optional)" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Starting balance" type="number" value={balance} onChange={(e) => setBalance(Number(e.target.value))} />
            <Input label="Risk per trade %" type="number" step="0.1" value={risk} onChange={(e) => setRisk(Number(e.target.value))} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Spread" type="number" step="0.01" placeholder="default" value={spread} onChange={(e) => setSpread(e.target.value)} />
            <Input label="Slippage" type="number" step="0.01" placeholder="default" value={slippage} onChange={(e) => setSlippage(e.target.value)} />
            <Input label="Comm./lot" type="number" step="0.5" placeholder="default" value={commission} onChange={(e) => setCommission(e.target.value)} />
          </div>
          <p className="text-xs text-ink-3">Blank cost fields use ASSUMED defaults, not your broker&apos;s real costs. Max 2 trades/day, one position at a time, 8h max hold.</p>
          <Button variant="primary" className="w-full" disabled={busy || !activeDs || !activeStrategy} onClick={run}><Play size={13} /> {busy ? "Running…" : "Run backtest"}</Button>
          {datasets.error && <p role="alert" className="text-xs text-loss">{datasets.error}</p>}
        </div>
      </Card>

      <div className="min-w-0 space-y-4">
        {error && <Notice tone="loss"><span role="alert">{error}</span></Notice>}
        {result?.result ? <Results run={result} /> : <Card><p className="text-[13px] text-ink-3">Upload a candle CSV (Data Sources), create a strategy, then run. Results come from the Python engine, not sample data.</p></Card>}
        {history.data && history.data.length > 0 && (
          <Card>
            <SectionTitle title="Saved runs" />
            <ul className="divide-y divide-line text-[13px]">
              {history.data.slice(0, 8).map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                  <span>{b.strategy_name} <span className="num text-xs text-ink-3">· {dateTime(b.created_at)}</span></span>
                  <Button onClick={() => open(b.id)}>View</Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function Results({ run }: { run: ApiBacktest }) {
  const r = run.result!;
  const m = r.metrics;
  const curve = useMemo(() => r.equity_curve.map((p, i) => ({ x: i, equity: p.balance })), [r]);
  const columns: Column<EngineTrade>[] = [
    { key: "n", header: "#", sortValue: (t) => t.id, cell: (t) => <span className="num text-ink-3">{t.id}</span> },
    { key: "in", header: "Entry", sortValue: (t) => t.entry_time, cell: (t) => <span className="num">{dateTime(t.entry_time)}</span> },
    { key: "dir", header: "Side", sortValue: (t) => t.direction, cell: (t) => (t.direction === "long" ? "Long" : "Short") },
    { key: "px", header: "Entry → exit", align: "right", cell: (t) => <span className="num text-xs">{num(t.entry_price)} → {num(t.exit_price)}</span> },
    { key: "lots", header: "Lots", align: "right", sortValue: (t) => t.lots, cell: (t) => <span className="num">{t.lots.toFixed(2)}</span> },
    { key: "why", header: "Exit", sortValue: (t) => t.exit_reason, cell: (t) => t.exit_reason },
    { key: "r", header: "R", align: "right", sortValue: (t) => t.r_multiple, cell: (t) => <Delta value={t.r_multiple} text={`${num(Math.abs(t.r_multiple))}R`} /> },
    { key: "pnl", header: "P&L", align: "right", sortValue: (t) => t.pnl, cell: (t) => <Delta value={t.pnl} text={money(Math.abs(t.pnl))} /> },
    { key: "res", header: "", cell: (t) => <StatusBadge status={t.pnl > 0 ? "Win" : t.pnl < 0 ? "Loss" : "Breakeven"} /> },
  ];
  const skipped = Object.entries(m.skipped_reasons);
  return (
    <div className="space-y-4">
      <Notice tone="info"><strong>Engine result.</strong> {r.symbol} {r.exec_timeframe}, {r.candle_count.toLocaleString()} candles ({r.data_start.slice(0, 10)} → {r.data_end.slice(0, 10)}). Costs used: spread {r.costs.spread}, slippage {r.costs.slippage}, commission {r.costs.commission_per_lot}/lot.</Notice>
      <AssistantChat
        initialReportType="analysis"
        report={{
          strategy: { name: run.strategy_name, version: run.strategy_version },
          symbol: r.symbol,
          timeframe: r.exec_timeframe,
          data_start: r.data_start,
          data_end: r.data_end,
          candle_count: r.candle_count,
          costs: r.costs,
          metrics: m,
          limitations: r.limitations,
        }}
      />
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard real label="Net P&L" value={signedMoney(m.net_pnl, 0)} tone={m.net_pnl >= 0 ? "gain" : "loss"} hint={signedPct(m.return_pct)} />
        <MetricCard real label="Win rate" value={pct(m.win_rate_pct)} hint={`${m.wins}W / ${m.losses}L of ${m.total_trades}`} />
        <MetricCard real label="Profit factor" value={m.profit_factor === null ? "n/a" : num(m.profit_factor)} hint={`Expectancy ${num(m.expectancy_r)}R`} />
        <MetricCard real label="Max drawdown" value={`-${pct(m.max_drawdown_pct)}`} tone="warn" hint={`Max losing streak ${m.max_consecutive_losses}`} />
      </section>
      {m.total_trades < 30 && <Notice tone="warn">Only {m.total_trades} trades. That is too few to draw conclusions from.</Notice>}
      <ChartCard real title="Equity (closed-trade balance)" subtitle={`${run.strategy_name} v${run.strategy_version}`}>
        <EquityChart data={curve} series={[{ key: "equity", name: "Balance" }]} valueFormat={(v) => money(v, 0)} height={220} />
      </ChartCard>
      <Card>
        <SectionTitle title="Trades" />
        <DataTable columns={columns} rows={r.trades} rowKey={(t) => String(t.id)} pageSize={10} compact emptyTitle="No trades were taken" />
      </Card>
      {skipped.length > 0 && <Card><SectionTitle title="Signals not traded" /><ul className="text-[13px] text-ink-2">{skipped.map(([why, n]) => <li key={why}>{n} × {why}</li>)}</ul></Card>}
      <Card><SectionTitle title="Limitations of this result" /><ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{r.limitations.map((l) => <li key={l}>{l}</li>)}</ul></Card>
    </div>
  );
}
