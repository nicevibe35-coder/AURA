"use client";

import { Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/Form";
import { Badge, Button, Card, Delta, Notice, SectionTitle } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
import { dateTime, money, num } from "@/lib/format";
import { api, describeError, useApiList, type ApiStrategy, type Dataset, type PaperAccount } from "@/lib/api";
import { DatasetSelect, datasetKey, parseDatasetKey } from "./common";
import { StrategyPicker } from "./StrategyPicker";

export function PaperPanel() {
  const toast = useToast();
  const datasets = useApiList<Dataset>("/api/data/datasets");
  const strategies = useApiList<ApiStrategy>("/api/strategies");
  const accounts = useApiList<PaperAccount>("/api/paper/accounts");
  const [dsKey, setDsKey] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [name, setName] = useState("Replay account");
  const [balance, setBalance] = useState(10000);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [detail, setDetail] = useState<PaperAccount | null>(null);

  const dsList = datasets.data ?? [];
  const stList = strategies.data ?? [];
  const activeDs = dsKey || (dsList[0] ? datasetKey(dsList[0]) : "");
  const activeStrategy = strategyId || stList[0]?.id || "";

  async function create() {
    setError("");
    try {
      await api("/api/paper/accounts", { method: "POST", json: { name, strategy_id: activeStrategy, dataset: parseDatasetKey(activeDs), settings: { initial_balance: balance } } });
      toast("Paper account created"); accounts.reload();
    } catch (e) { setError(describeError(e)); }
  }
  async function runAccount(id: string) {
    setBusyId(id);
    try { const a = await api<PaperAccount>(`/api/paper/accounts/${id}/run`, { method: "POST" }); setDetail(a); toast("Replay advanced"); accounts.reload(); }
    catch (e) { setError(describeError(e)); }
    finally { setBusyId(""); }
  }
  async function open(id: string) { try { setDetail(await api<PaperAccount>(`/api/paper/accounts/${id}`)); } catch (e) { setError(describeError(e)); } }
  async function remove(id: string) { try { await api(`/api/paper/accounts/${id}`, { method: "DELETE" }); setDetail(null); accounts.reload(); } catch (e) { setError(describeError(e)); } }

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <Card className="h-fit">
        <SectionTitle title="New replay account" />
        <div className="space-y-4">
          <Notice tone="info">Replay paper trading walks through your <strong>stored</strong> candles with the same rules as the backtester. There is no live price feed and no broker connection, so no real order can be placed.</Notice>
          <Input label="Account name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Starting balance" type="number" value={balance} onChange={(e) => setBalance(Number(e.target.value))} />
          <DatasetSelect datasets={dsList} value={activeDs} onChange={setDsKey} />
          <StrategyPicker strategies={stList} value={activeStrategy} onChange={setStrategyId} onCreated={strategies.reload} />
          <Button variant="primary" className="w-full" disabled={!activeDs || !activeStrategy} onClick={create}>Create account</Button>
        </div>
      </Card>
      <div className="min-w-0 space-y-4">
        {error && <Notice tone="loss"><span role="alert">{error}</span></Notice>}
        <Card>
          <SectionTitle title="Replay accounts" />
          {accounts.data?.length === 0 && <p className="text-[13px] text-ink-3">No accounts yet.</p>}
          <ul className="divide-y divide-line">
            {accounts.data?.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                <div><strong>{a.name}</strong> <Badge tone="info">replay</Badge><p className="num text-xs text-ink-3">{a.strategy_name} · balance {money(a.balance)} · {a.trade_count ?? 0} trades</p></div>
                <div className="flex gap-2">
                  <Button onClick={() => open(a.id)}>Details</Button>
                  <Button variant="primary" disabled={busyId === a.id} onClick={() => runAccount(a.id)}><Play size={13} /> {busyId === a.id ? "Running…" : "Advance"}</Button>
                  <Button variant="danger" aria-label={`Delete ${a.name}`} onClick={() => remove(a.id)}><Trash2 size={13} /></Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        {detail && (
          <Card>
            <SectionTitle title={`${detail.name}: trades`} right={<span className="num text-xs text-ink-3">cursor {detail.cursor ? dateTime(detail.cursor) : "start"}</span>} />
            {detail.trades.length === 0 ? <p className="text-[13px] text-ink-3">No trades yet. Press Advance.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-[13px]"><thead className="text-xs text-ink-3"><tr><th className="py-2">Entry</th><th>Side</th><th>Exit</th><th className="text-right">R</th><th className="text-right">P&amp;L</th></tr></thead>
                <tbody className="divide-y divide-line">{detail.trades.slice(-20).reverse().map((t) => (<tr key={t.id}><td className="num py-2">{dateTime(t.entry_time)}</td><td>{t.direction}</td><td>{t.exit_reason}</td><td className="text-right"><Delta value={t.r_multiple} text={`${num(Math.abs(t.r_multiple))}R`} /></td><td className="text-right"><Delta value={t.pnl} text={money(Math.abs(t.pnl))} /></td></tr>))}</tbody></table></div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
