"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useId, type ReactNode } from "react";
import { Card, SampleTag } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/States";

// Chart wrapper plus the few chart shapes the app needs. Colours come from theme variables.

const tick = { fill: "var(--text-3)", fontSize: 11 };
const tooltipStyle = {
  background: "var(--glass-strong)",
  border: "1px solid var(--border-strong)",
  borderRadius: 10,
  color: "var(--text)",
  fontSize: 12,
  backdropFilter: "blur(12px)",
};

export const seriesColors = ["var(--info)", "var(--warn)", "var(--gain)", "var(--loss)"];

export function ChartCard({ title, subtitle, right, children, className, empty, real = false }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode; className?: string; empty?: boolean; real?: boolean }) {
  return (
    <Card className={className}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {right}
          {!real && <SampleTag />}
        </div>
      </div>
      {empty ? <EmptyState title="No data for this selection" hint="Change the filters to see this chart." /> : children}
    </Card>
  );
}

export type Series = { key: string; name: string; color?: string };

/** Line chart for one or more series. One series fills as an area. */
export function EquityChart({ data, series, xKey = "x", height = 260, valueFormat, syncId }: { data: Record<string, number | string>[]; series: Series[]; xKey?: string; height?: number; valueFormat?: (v: number) => string; syncId?: string }) {
  const single = series.length === 1;
  const color = series[0].color ?? "var(--gain)";
  // SVG ids must be plain strings, so build one from useId (colons removed).
  const gradientId = `fill${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const common = {
    data,
    syncId,
    margin: { top: 6, right: 8, left: 0, bottom: 0 },
  };
  const axes = (
    <>
      <CartesianGrid stroke="var(--border)" strokeDasharray="3 6" vertical={false} />
      <XAxis dataKey={xKey} tick={tick} axisLine={false} tickLine={false} minTickGap={32} />
      <YAxis tick={tick} axisLine={false} tickLine={false} width={56} domain={["auto", "auto"]} tickFormatter={valueFormat} />
      <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "var(--border-strong)" }} formatter={(v) => (typeof v === "number" && valueFormat ? valueFormat(v) : String(v))} />
    </>
  );
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {single ? (
          <AreaChart {...common}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.32} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            {axes}
            <Area type="monotone" name={series[0].name} dataKey={series[0].key} stroke={color} strokeWidth={2} fill={`url(#${gradientId})`} animationDuration={700} />
          </AreaChart>
        ) : (
          <LineChart {...common}>
            {axes}
            <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-2)" }} />
            {series.map((s, i) => (
              <Line key={s.key} type="monotone" name={s.name} dataKey={s.key} stroke={s.color ?? seriesColors[i % seriesColors.length]} strokeWidth={2} dot={false} animationDuration={700} />
            ))}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

/** Bars for histograms, per-market results and grouped comparisons. */
export function BarsChart({ data, series, xKey = "label", height = 240, horizontal = false, signColors = false, valueFormat }: { data: Record<string, number | string>[]; series: Series[]; xKey?: string; height?: number; horizontal?: boolean; signColors?: boolean; valueFormat?: (v: number) => string }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 6, right: 8, left: horizontal ? 8 : 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 6" vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={valueFormat} />
              <YAxis type="category" dataKey={xKey} tick={tick} axisLine={false} tickLine={false} width={64} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={tick} axisLine={false} tickLine={false} width={44} tickFormatter={valueFormat} />
            </>
          )}
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--glass-hover)" }} formatter={(v) => (typeof v === "number" && valueFormat ? valueFormat(v) : String(v))} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-2)" }} />}
          {series.map((s, i) => (
            <Bar key={s.key} name={s.name} dataKey={s.key} fill={s.color ?? seriesColors[i % seriesColors.length]} radius={4} animationDuration={700}>
              {signColors && data.map((d, j) => <Cell key={j} fill={Number(d[s.key]) >= 0 ? "var(--gain)" : "var(--loss)"} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DrawdownChart({ data, xKey = "x", height = 160, syncId }: { data: Record<string, number | string>[]; xKey?: string; height?: number; syncId?: string }) {
  const gradientId = `dd${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} syncId={syncId} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="var(--loss)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--loss)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 6" vertical={false} />
          <XAxis dataKey={xKey} tick={tick} axisLine={false} tickLine={false} minTickGap={32} />
          <YAxis tick={tick} axisLine={false} tickLine={false} width={56} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "var(--border-strong)" }} formatter={(v) => `${v}%`} />
          <Area type="monotone" name="Drawdown" dataKey="dd" stroke="var(--loss)" strokeWidth={1.8} fill={`url(#${gradientId})`} animationDuration={700} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
