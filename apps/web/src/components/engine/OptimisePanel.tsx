"use client";

import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { AssistantChat } from "@/components/ai/AssistantChat";
import { Input, Select } from "@/components/ui/Form";
import { Button, Card, Notice, SectionTitle } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
import { api, describeError, useApiList, type ApiOptimisation, type ApiStrategy, type Dataset } from "@/lib/api";
import { DatasetSelect, datasetKey, parseDatasetKey } from "./common";
import { StrategyPicker } from "./StrategyPicker";

const toList = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean).map(Number);
const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "n/a" : v.toFixed(d));

export function OptimisePanel() {
  const toast = useToast();
  const datasets = useApiList<Dataset>("/api/data/datasets");
  const strategies = useApiList<ApiStrategy>("/api/strategies");
  const [dsKey, setDsKey] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [rr, setRr] = useState("2, 2.5, 3");
  const [buffer, setBuffer] = useState("0.05, 0.1, 0.2");
  const [objective, setObjective] = useState("profit_factor");
  const [minTrades, setMinTrades] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [out, setOut] = useState<ApiOptimisation | null>(null);

  const dsList = datasets.data ?? [];
  const stList = strategies.data ?? [];
  const activeDs = dsKey || (dsList[0] ? datasetKey(dsList[0]) : "");
  const activeStrategy = strategyId || stList[0]?.id || "";

  async function run() {
    setBusy(true); setError("");
    try {
      const grid: Record<string, number[]> = {};
      if (rr.trim()) grid["setup.rr"] = toList(rr);
      if (buffer.trim()) grid["setup.stop_buffer_atr"] = toList(buffer);
      const res = await api<ApiOptimisation>("/api/optimisations", { method: "POST", json: { strategy_id: activeStrategy, dataset: parseDatasetKey(activeDs), grid, objective, min_trades: minTrades } });
      setOut(res); toast("Optimisation complete");
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  }

  const r = out?.result;
  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <Card className="h-fit">
        <SectionTitle title="Grid search" />
        <div className="space-y-4">
          <DatasetSelect datasets={dsList} value={activeDs} onChange={setDsKey} />
          <StrategyPicker strategies={stList} value={activeStrategy} onChange={setStrategyId} onCreated={strategies.reload} />
          <Input label="Reward : risk values" value={rr} onChange={(e) => setRr(e.target.value)} hint="Comma separated. Up to 10 values." />
          <Input label="Stop buffer (ATR) values" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
          <Select label="Rank by (training period)" value={objective} onChange={(e) => setObjective(e.target.value)} options={[{ value: "profit_factor", label: "Profit factor" }, { value: "net_pnl", label: "Net P&L" }, { value: "expectancy_r", label: "Expectancy (R)" }]} />
          <Input label="Minimum training trades" type="number" value={minTrades} onChange={(e) => setMinTrades(Number(e.target.value))} />
          <p className="text-xs text-ink-3">The first 70% of the data trains, the last 30% tests. Only the training period is used to rank.</p>
          <Button variant="primary" className="w-full" disabled={busy || !activeDs || !activeStrategy} onClick={run}><FlaskConical size={13} /> {busy ? "Searching…" : "Run optimisation"}</Button>
        </div>
      </Card>
      <div className="min-w-0 space-y-4">
        {error && <Notice tone="loss"><span role="alert">{error}</span></Notice>}
        {!r && !error && <Card><p className="text-[13px] text-ink-3">Choose values to try. Results show how each top set did on data it was NOT chosen on.</p></Card>}
        {r && (
          <>
            {r.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
            <AssistantChat initialReportType="optimisation" report={r} />
            <Card>
              <SectionTitle title={`Top parameter sets (${r.combinations_tried} tried)`} />
              <p className="num mb-3 text-xs text-ink-3">Train {r.train_period[0].slice(0, 10)} → {r.train_period[1].slice(0, 10)} · Test {r.test_period[0].slice(0, 10)} → {r.test_period[1].slice(0, 10)}</p>
              {r.top.length === 0 ? <p className="text-[13px] text-ink-3">No parameter set had enough training trades.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="text-xs text-ink-3"><tr><th className="py-2 pr-3">Parameters</th><th className="pr-3 text-right">Train trades</th><th className="pr-3 text-right">Train PF</th><th className="pr-3 text-right">Test trades</th><th className="pr-3 text-right">Test PF</th><th className="text-right">Test net</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {r.top.map((row, i) => (
                        <tr key={i}>
                          <td className="py-2 pr-3 num text-xs">{Object.entries(row.params).map(([k, v]) => `${k.replace("setup.", "")}=${v}`).join(", ")}</td>
                          <td className="num pr-3 text-right">{row.train.total_trades}</td><td className="num pr-3 text-right">{f(row.train.profit_factor)}</td>
                          <td className="num pr-3 text-right">{row.test?.total_trades}</td><td className="num pr-3 text-right">{f(row.test?.profit_factor)}</td>
                          <td className={`num text-right ${(row.test?.net_pnl ?? 0) >= 0 ? "text-gain" : "text-loss"}`}>{f(row.test?.net_pnl, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
