"use client";

import { BacktestPanel } from "@/components/engine/BacktestPanel";
import { EngineOrSample } from "@/components/engine/EngineOrSample";

import { Play, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BacktestCompare } from "@/components/backtests/BacktestCompare";
import { BacktestResults } from "@/components/backtests/BacktestResults";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Input, Select } from "@/components/ui/Form";
import { Badge, Button, Card, Delta, Notice, PageHeader, SectionTitle, StatusBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorPanel, PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { signedPct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { AS_OF, buildBacktest, markets, type Backtest } from "@/lib/mock";
import { computeStats } from "@/lib/stats";
import { useStore } from "@/lib/store";

type Config = { strategyId: string; market: string; timeframe: string; from: string; to: string; startingBalance: number; riskPct: number; maxConcurrent: number };
type Run = { status: "idle" | "running" | "complete" | "failed"; progress: number; elapsed: number; error: string };

const MIN_DAYS = 7;
const MAX_COMPARE = 3;

function validate(c: Config): Partial<Record<keyof Config, string>> {
  const e: Partial<Record<keyof Config, string>> = {};
  if (!c.strategyId) e.strategyId = "Choose a strategy.";
  if (!c.from) e.from = "Choose a start date.";
  if (!c.to) e.to = "Choose an end date.";
  else if (c.to > AS_OF) e.to = `End date cannot be after ${AS_OF}.`;
  if (c.from && c.to && c.from >= c.to) e.to = "End date must be after the start date.";
  if (!(c.startingBalance >= 100)) e.startingBalance = "Starting balance must be at least 100.";
  if (!(c.riskPct >= 0.1 && c.riskPct <= 5)) e.riskPct = "Risk must be between 0.1 and 5 percent.";
  if (!Number.isInteger(c.maxConcurrent) || c.maxConcurrent < 1 || c.maxConcurrent > 5) e.maxConcurrent = "Whole number from 1 to 5.";
  return e;
}

function BacktestingPageSample() {
  const loading = useMockLoading();
  const toast = useToast();
  const { strategies, backtests, addBacktest, preferences } = useStore();

  const [config, setConfig] = useState<Config>({ strategyId: strategies[0]?.id ?? "", market: "XAUUSD", timeframe: "15M", from: "2026-07-01", to: "2026-12-15", startingBalance: preferences.defaultBalance, riskPct: 1, maxConcurrent: 2 });
  const [run, setRun] = useState<Run>({ status: "idle", progress: 0, elapsed: 0, error: "" });
  const [selectedId, setSelectedId] = useState<string>(backtests[0]?.id ?? "");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const progress = useRef(0);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const errors = useMemo(() => validate(config), [config]);
  const valid = Object.keys(errors).length === 0;
  const strategy = strategies.find((s) => s.id === config.strategyId);
  const marketNotInStrategy = strategy && !strategy.markets.includes(config.market);
  const selectedRun = backtests.find((b) => b.id === selectedId) ?? backtests[0];
  const compareRuns = compareIds.map((id) => backtests.find((b) => b.id === id)).filter((b): b is Backtest => Boolean(b));
  const set = <K extends keyof Config>(key: K, value: Config[K]) => setConfig((c) => ({ ...c, [key]: value }));

  function stopTimer() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }

  function startRun() {
    if (!valid || !strategy) return;
    const snapshot = { ...config };
    const started = Date.now();
    progress.current = 0;
    setRun({ status: "running", progress: 0, elapsed: 0, error: "" });
    timer.current = setInterval(() => {
      progress.current = Math.min(100, progress.current + 5);
      if (progress.current < 100) {
        setRun({ status: "running", progress: progress.current, elapsed: Date.now() - started, error: "" });
        return;
      }
      stopTimer();
      const days = (Date.parse(snapshot.to) - Date.parse(snapshot.from)) / 86400000;
      if (days < MIN_DAYS) {
        setRun({ status: "failed", progress: 100, elapsed: Date.now() - started, error: `The date range is ${Math.round(days)} day(s). Multi-timeframe structure analysis needs at least ${MIN_DAYS} days. Your settings were kept, so widen the range and run again.` });
        return;
      }
      const result = buildBacktest({ id: `bt${started}`, strategy, config: { market: snapshot.market, timeframe: snapshot.timeframe, from: snapshot.from, to: snapshot.to, startingBalance: snapshot.startingBalance, riskPct: snapshot.riskPct, maxConcurrent: snapshot.maxConcurrent }, createdAt: AS_OF });
      addBacktest(result);
      setSelectedId(result.id);
      setRun({ status: "complete", progress: 100, elapsed: Date.now() - started, error: "" });
      toast("Backtest complete (sample results)");
    }, 140);
  }

  function cancelRun() {
    stopTimer();
    setRun({ status: "idle", progress: 0, elapsed: 0, error: "" });
    toast("Backtest cancelled", "info");
  }

  function toggleCompare(id: string) {
    setCompareIds((ids) => {
      if (ids.includes(id)) return ids.filter((i) => i !== id);
      if (ids.length >= MAX_COMPARE) { toast(`You can compare up to ${MAX_COMPARE} runs`, "error"); return ids; }
      return [...ids, id];
    });
  }

  if (loading) return (<><PageHeader title="Backtesting" description="Run and compare historical simulations." /><PageSkeleton cards={4} /></>);

  const runColumns: Column<Backtest>[] = [
    { key: "cmp", header: "Compare", cell: (b) => <input type="checkbox" aria-label={`Compare ${b.name}`} checked={compareIds.includes(b.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggleCompare(b.id)} className="h-4 w-4 cursor-pointer accent-[var(--info)]" /> },
    { key: "name", header: "Run", sortValue: (b) => b.name, cell: (b) => <span className="font-medium">{b.name}</span> },
    { key: "range", header: "Range", sortValue: (b) => b.from, cell: (b) => <span className="num text-xs text-ink-2">{b.from} → {b.to}</span> },
    { key: "trades", header: "Trades", align: "right", sortValue: (b) => b.trades.length, cell: (b) => <span className="num">{b.trades.length}</span> },
    { key: "ret", header: "Return", align: "right", sortValue: (b) => computeStats(b.trades, b.startingBalance).returnPct, cell: (b) => { const r = computeStats(b.trades, b.startingBalance).returnPct; return <Delta value={r} text={signedPct(r)} />; } },
    { key: "status", header: "", cell: (b) => (b.id === selectedRun?.id ? <Badge tone="info">Viewing</Badge> : <StatusBadge status="Complete" />) },
  ];

  return (
    <>
      <PageHeader title="Backtesting" description="Configure a run, review sample results and compare runs. The simulation here is a mock: the real engine arrives in Stage 7." />

      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <Card className="h-fit">
          <SectionTitle title="Configuration" />
          <div className="space-y-4">
            <Select label="Strategy" value={config.strategyId} onChange={(e) => set("strategyId", e.target.value)} error={errors.strategyId} options={strategies.length ? strategies.map((s) => ({ value: s.id, label: s.name })) : [{ value: "", label: "No strategies" }]} />
            <div className="grid grid-cols-2 gap-3">
              <Select label="Market" value={config.market} onChange={(e) => set("market", e.target.value)} options={markets.map((m) => ({ value: m.symbol, label: m.symbol }))} />
              <Select label="Timeframe" value={config.timeframe} onChange={(e) => set("timeframe", e.target.value)} options={[{ value: "5M", label: "5M" }, { value: "15M", label: "15M" }]} />
            </div>
            {marketNotInStrategy && <Notice tone="warn">{config.market} is not in this strategy’s market list. The run will still work.</Notice>}
            <div className="grid grid-cols-2 gap-3">
              <Input label="From" type="date" max={AS_OF} value={config.from} onChange={(e) => set("from", e.target.value)} error={errors.from} />
              <Input label="To" type="date" max={AS_OF} value={config.to} onChange={(e) => set("to", e.target.value)} error={errors.to} />
            </div>
            <Input label="Starting balance" type="number" value={config.startingBalance} onChange={(e) => set("startingBalance", Number(e.target.value))} error={errors.startingBalance} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Risk per trade %" type="number" step="0.05" value={config.riskPct} onChange={(e) => set("riskPct", Number(e.target.value))} error={errors.riskPct} />
              <Input label="Max concurrent" type="number" value={config.maxConcurrent} onChange={(e) => set("maxConcurrent", Number(e.target.value))} error={errors.maxConcurrent} />
            </div>

            {run.status === "running" ? (
              <div className="space-y-3">
                <div>
                  <div className="num mb-1.5 flex justify-between text-xs text-ink-2"><span>Running…</span><span>{run.progress}% · {(run.elapsed / 1000).toFixed(1)}s</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-glass-strong"><div className="h-full rounded-full bg-info transition-[width] duration-150" style={{ width: `${run.progress}%` }} /></div>
                </div>
                <Button variant="danger" className="w-full" onClick={cancelRun}><Square size={13} /> Cancel run</Button>
              </div>
            ) : (
              <Button variant="primary" className="w-full" disabled={!valid} onClick={startRun}><Play size={13} /> Run backtest</Button>
            )}
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          {run.status === "failed" && <ErrorPanel title="Backtest failed" message={run.error} action={<Button onClick={() => setRun({ status: "idle", progress: 0, elapsed: 0, error: "" })}>Dismiss</Button>} />}
          {run.status === "complete" && <Notice tone="gain">Run complete in {(run.elapsed / 1000).toFixed(1)}s. Results are shown below.</Notice>}
          {selectedRun ? <BacktestResults key={selectedRun.id} run={selectedRun} /> : <Card><EmptyState title="No backtests yet" hint="Configure a run on the left and press Run backtest." /></Card>}
        </div>
      </div>

      <Card className="mt-4">
        <SectionTitle title="All runs" right={<span className="text-xs text-ink-3">Tick up to {MAX_COMPARE} runs to compare · click a row to view</span>} />
        <DataTable columns={runColumns} rows={backtests} rowKey={(b) => b.id} onRowClick={(b) => setSelectedId(b.id)} pageSize={8} emptyTitle="No runs yet" />
      </Card>

      {compareRuns.length >= 2 ? (
        <div className="mt-4"><BacktestCompare runs={compareRuns} /></div>
      ) : compareRuns.length === 1 ? (
        <p className="mt-3 text-center text-xs text-ink-3">Tick one more run to start comparing.</p>
      ) : null}
    </>
  );
}

export default function BacktestingPage() {
  return <EngineOrSample title="Backtesting" description="Run the Python engine on your uploaded candles. Costs are assumptions until you enter your broker's figures." engine={<BacktestPanel />} sample={<BacktestingPageSample />} />;
}
