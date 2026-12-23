"use client";

import type { ReactNode } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { Select } from "@/components/ui/Form";
import { useApiStatus, type ApiStatus, type Dataset } from "@/lib/api";

/** Shows children only when the API answers /health. Otherwise explains how to start it. */
export function ApiGate({ children }: { children: (status: ApiStatus) => ReactNode }) {
  const { status, recheck } = useApiStatus();
  if (status === "online") return <>{children(status)}</>;
  return (
    <Notice tone={status === "checking" ? "info" : "warn"}>
      {status === "checking" ? "Checking the AURA API…" : (
        <div className="space-y-2">
          <p><strong>The AURA API is not running,</strong> so the real engine is unavailable. Start it in a separate PowerShell window (see docs/SETUP.md), then check again.</p>
          <Button onClick={recheck}>Check again</Button>
        </div>
      )}
    </Notice>
  );
}

export const datasetKey = (d: Pick<Dataset, "symbol" | "timeframe" | "source">) => `${d.symbol}|${d.timeframe}|${d.source}`;
export function parseDatasetKey(key: string) { const [symbol, timeframe, source] = key.split("|"); return { symbol, timeframe, source }; }

export function DatasetSelect({ datasets, value, onChange }: { datasets: Dataset[]; value: string; onChange: (v: string) => void }) {
  return <Select label="Dataset" value={value} onChange={(e) => onChange(e.target.value)} options={datasets.length ? datasets.map((d) => ({ value: datasetKey(d), label: `${d.symbol} ${d.timeframe} · ${d.rows.toLocaleString()} candles` })) : [{ value: "", label: "Upload a CSV first" }]} />;
}
