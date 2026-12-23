"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Input, Select } from "@/components/ui/Form";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
import { api, describeError, type ApiStrategy } from "@/lib/api";

type Props = { strategies: ApiStrategy[]; value: string; onChange: (id: string) => void; onCreated: () => void };

/** Choose an engine strategy, or create one from the settings the engine actually supports. */
export function StrategyPicker({ strategies, value, onChange, onCreated }: Props) {
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("XAUUSD structure");
  const [rr, setRr] = useState(2);
  const [wick, setWick] = useState(0.35);
  const [buffer, setBuffer] = useState(0.1);
  const [agree, setAgree] = useState(true);
  const [error, setError] = useState("");

  async function create() {
    setError("");
    try {
      const s = await api<ApiStrategy>("/api/strategies", { method: "POST", json: { name, market: "XAUUSD", status: "active", config: { require_secondary_agreement: agree, setup: { rr, min_wick_ratio: wick, stop_buffer_atr: buffer } } } });
      toast("Strategy saved"); onCreated(); onChange(s.id); setCreating(false);
    } catch (e) { setError(describeError(e)); }
  }

  return (
    <div className="space-y-3">
      <Select label="Strategy" value={value} onChange={(e) => onChange(e.target.value)} options={strategies.length ? strategies.map((s) => ({ value: s.id, label: `${s.name} (v${s.version})` })) : [{ value: "", label: "Create a strategy first" }]} />
      {!creating ? (
        <Button onClick={() => setCreating(true)}><Plus size={13} /> New engine strategy</Button>
      ) : (
        <div className="space-y-3 rounded-[12px] border border-line p-3">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-3 gap-2">
            <Input label="Reward : risk" type="number" step="0.1" value={rr} onChange={(e) => setRr(Number(e.target.value))} />
            <Input label="Min wick ratio" type="number" step="0.05" value={wick} onChange={(e) => setWick(Number(e.target.value))} />
            <Input label="Stop buffer (ATR)" type="number" step="0.05" value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} />
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-2"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="accent-[var(--info)]" /> Require the 1H structure to agree with the 4H</label>
          {error && <p role="alert" className="text-xs text-loss">{error}</p>}
          <div className="flex gap-2"><Button variant="primary" onClick={create}>Save strategy</Button><Button onClick={() => setCreating(false)}>Cancel</Button></div>
        </div>
      )}
    </div>
  );
}
