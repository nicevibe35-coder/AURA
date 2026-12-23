"use client";

import { Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { Input, Select } from "@/components/ui/Form";
import { Badge, Button, Card, Notice, SectionTitle } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
import { api, describeError, useApiList, type Dataset } from "@/lib/api";

export function DatasetsPanel() {
  const toast = useToast();
  const { data, error, reload } = useApiList<Dataset>("/api/data/datasets");
  const { data: markets } = useApiList<{ symbol: string }>("/api/data/markets");
  const [symbol, setSymbol] = useState("XAUUSD");
  const [tz, setTz] = useState("UTC");
  const [convention, setConvention] = useState("open");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "loss" | "gain"; text: string } | null>(null);

  async function upload() {
    if (!file) return;
    setBusy(true); setMessage(null);
    const form = new FormData();
    form.append("file", file); form.append("symbol", symbol); form.append("source_timezone", tz); form.append("timestamp_convention", convention);
    try {
      const d = await api<Dataset>("/api/data/datasets", { method: "POST", form });
      setMessage({ tone: "gain", text: `Stored ${d.rows.toLocaleString()} ${d.timeframe} candles. Rejected rows: ${d.quality.rows_rejected}.` });
      toast("Dataset stored"); reload(); setFile(null);
    } catch (e) { setMessage({ tone: "loss", text: describeError(e) }); }
    finally { setBusy(false); }
  }

  async function remove(d: Dataset) {
    try { await api(`/api/data/datasets/${d.symbol}/${d.timeframe}/${d.source}`, { method: "DELETE" }); toast("Dataset deleted", "info"); reload(); }
    catch (e) { toast(describeError(e), "error"); }
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Upload candle CSV" />
        <div className="grid gap-4 md:grid-cols-4">
          <Select label="Market" value={symbol} onChange={(e) => setSymbol(e.target.value)} options={(markets ?? [{ symbol: "XAUUSD" }]).map((m) => ({ value: m.symbol, label: m.symbol }))} />
          <Input label="Timezone of the file" value={tz} onChange={(e) => setTz(e.target.value)} hint="IANA name, e.g. UTC or Europe/London" />
          <Select label="Timestamp means" value={convention} onChange={(e) => setConvention(e.target.value)} options={[{ value: "open", label: "Candle open time" }, { value: "close", label: "Candle close time" }]} />
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-ink-2">CSV file</span>
            <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs file:mr-2 file:cursor-pointer file:rounded-[8px] file:border file:border-line file:bg-glass-strong file:px-2.5 file:py-1.5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-ink-3">Needs columns for time, open, high, low, close (volume optional). Ambiguous dates such as 03/04/2026 are refused rather than guessed. Rows are never repaired: invalid rows are rejected and counted.</p>
        <div className="mt-4"><Button variant="primary" disabled={!file || busy} onClick={upload}><Upload size={13} /> {busy ? "Validating…" : "Validate and store"}</Button></div>
        {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
      </Card>

      <Card>
        <SectionTitle title="Your stored datasets" />
        {error && <Notice tone="loss">{error}</Notice>}
        {data && data.length === 0 && <p className="text-[13px] text-ink-3">Nothing uploaded yet.</p>}
        <div className="space-y-3">
          {data?.map((d) => (
            <div key={`${d.symbol}${d.timeframe}${d.source}`} className="rounded-[12px] border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><strong>{d.symbol}</strong><Badge tone="info">{d.timeframe}</Badge><span className="num text-xs text-ink-3">{d.rows.toLocaleString()} candles</span></div>
                <Button variant="danger" aria-label={`Delete ${d.symbol} ${d.timeframe}`} onClick={() => remove(d)}><Trash2 size={13} /> Delete</Button>
              </div>
              <p className="num mt-2 text-xs text-ink-2">{d.start.slice(0, 16)} → {d.end.slice(0, 16)} UTC · source timezone {d.source_timezone}</p>
              <p className="mt-1 text-xs text-ink-3">Rejected rows {d.quality.rows_rejected} · duplicates removed {d.quality.duplicates_removed} · unexpected gaps {d.quality.unexpected_gaps} ({d.quality.missing_bars} bars missing)</p>
              {d.quality.warnings.map((w) => <p key={w} className="mt-1 text-xs text-warn">{w}</p>)}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
