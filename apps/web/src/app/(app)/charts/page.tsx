"use client";

import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { FilterSelect } from "@/components/ui/Form";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { EmptyState, ErrorPanel } from "@/components/ui/States";
import { api, describeError, useApiList, type Dataset } from "@/lib/api";
import { dateTime, num } from "@/lib/format";

type Candle = { timestamp: string; open: number; high: number; low: number; close: number; volume?: number };

function CandlestickChart({ candles }: { candles: Candle[] }) {
  const [active, setActive] = useState<number | null>(null);
  const width = 1000;
  const height = 460;
  const plotTop = 20;
  const plotBottom = 360;
  const volumeTop = 390;
  const volumeBottom = 438;
  const chart = useMemo(() => {
    if (!candles.length) return null;
    const lows = candles.map((c) => c.low);
    const highs = candles.map((c) => c.high);
    const low = Math.min(...lows);
    const high = Math.max(...highs);
    const padding = (high - low) * 0.08 || 1;
    const min = low - padding;
    const max = high + padding;
    const scaleY = (value: number) => plotBottom - ((value - min) / (max - min)) * (plotBottom - plotTop);
    const step = width / candles.length;
    const bodyWidth = Math.max(2, Math.min(12, step * 0.62));
    const maxVolume = Math.max(1, ...candles.map((c) => c.volume ?? 0));
    return { low: min, high: max, scaleY, step, bodyWidth, maxVolume };
  }, [candles]);

  if (!chart) return <EmptyState title="No candles available" hint="Choose a dataset or load a CSV on Data Sources." />;

  function move(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * width;
    setActive(Math.max(0, Math.min(candles.length - 1, Math.floor(x / (chart?.step ?? 1)))));
  }

  const selected = active === null ? null : candles[active];
  return (
    <div>
      {selected && (
        <div className="mb-2 flex flex-wrap gap-4 text-xs text-ink-2">
          <span className="num">{dateTime(selected.timestamp)}</span>
          <span>O <b className="num">{num(selected.open, 4)}</b></span>
          <span>H <b className="num">{num(selected.high, 4)}</b></span>
          <span>L <b className="num">{num(selected.low, 4)}</b></span>
          <span>C <b className="num">{num(selected.close, 4)}</b></span>
          {selected.volume !== undefined && <span>Volume <b className="num">{num(selected.volume, 0)}</b></span>}
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Candlestick chart" className="w-full" onMouseMove={move} onMouseLeave={() => setActive(null)}>
        {[0, 1, 2, 3, 4].map((i) => {
          const y = plotTop + ((plotBottom - plotTop) / 4) * i;
          const value = chart.high - ((chart.high - chart.low) / 4) * i;
          return (
            <g key={i}>
              <line x1="0" x2={width} y1={y} y2={y} stroke="var(--border)" strokeDasharray="4 6" />
              <text x={width - 78} y={y - 4} fill="var(--text-3)" fontSize="10">{num(value, 4)}</text>
            </g>
          );
        })}
        {candles.map((candle, i) => {
          const x = i * chart.step + chart.step / 2;
          const openY = chart.scaleY(candle.open);
          const closeY = chart.scaleY(candle.close);
          const gain = candle.close >= candle.open;
          const color = gain ? "var(--gain)" : "var(--loss)";
          const top = Math.min(openY, closeY);
          const bodyHeight = Math.max(1, Math.abs(closeY - openY));
          const volume = candle.volume ?? 0;
          const volumeHeight = (volume / chart.maxVolume) * (volumeBottom - volumeTop);
          return (
            <g key={candle.timestamp}>
              <line x1={x} x2={x} y1={chart.scaleY(candle.high)} y2={chart.scaleY(candle.low)} stroke={color} strokeWidth="1.2" />
              <rect x={x - chart.bodyWidth / 2} y={top} width={chart.bodyWidth} height={bodyHeight} fill={color} rx="1" />
              {volume > 0 && <rect x={x - chart.bodyWidth / 2} y={volumeBottom - volumeHeight} width={chart.bodyWidth} height={volumeHeight} fill={color} opacity="0.28" />}
              {active === i && <line x1={x} x2={x} y1={plotTop} y2={volumeBottom} stroke="var(--text-2)" strokeDasharray="3 3" />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function ChartsPage() {
  const { data: datasets, error: datasetsError } = useApiList<Dataset>("/api/data/datasets");
  const [selection, setSelection] = useState("");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [error, setError] = useState("");
  const effectiveSelection = selection || (datasets?.length ? `${datasets[0].symbol}|${datasets[0].timeframe}|${datasets[0].source}` : "");

  useEffect(() => {
    if (!effectiveSelection) return;
    const [symbol, timeframe, source] = effectiveSelection.split("|");
    let live = true;
    api<Candle[]>(`/api/data/datasets/${encodeURIComponent(symbol)}/${encodeURIComponent(timeframe)}/${encodeURIComponent(source)}/candles?limit=200`)
      .then((rows) => { if (live) setCandles(rows); })
      .catch((cause) => { if (live) setError(describeError(cause)); })
    return () => { live = false; };
  }, [effectiveSelection]);

  const options = (datasets ?? []).map((dataset) => ({
    value: `${dataset.symbol}|${dataset.timeframe}|${dataset.source}`,
    label: `${dataset.symbol} · ${dataset.timeframe} · ${dataset.source}`,
  }));

  return (
    <>
      <PageHeader
        title="Charts"
        description="Interactive view of stored historical candles. This page never shows invented prices."
        actions={<FilterSelect label="Dataset" value={effectiveSelection} onChange={setSelection} options={options.length ? options : [{ value: "", label: "No datasets" }]} />}
      />
      {datasetsError ? <ErrorPanel title="Could not load datasets" message={datasetsError} /> : (
        <>
          {candles.length > 0 && (
            <Notice tone="info" className="mb-4">
              <strong>Historical dataset.</strong> The latest 200 rows are shown. Source and timestamps remain tied to the selected upload.
            </Notice>
          )}
          <Card>
            {error ? <ErrorPanel title="Could not load candles" message={error} /> : <CandlestickChart candles={candles} />}
          </Card>
          {effectiveSelection && (
            <div className="mt-3 flex items-center gap-2 text-xs text-ink-3">
              <StatusBadge status={candles.length ? "Verified dataset" : "No data"} />
              <span>{candles.length} historical bars</span>
            </div>
          )}
        </>
      )}
    </>
  );
}
