"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Form";
import { Button, Card, Notice, PageHeader, SectionTitle, StatusBadge } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { money, num, pct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { PAPER_START_BALANCE, SAMPLE_DAILY_LOSS_PCT, marketBySymbol, type RiskLimits } from "@/lib/mock";
import { positionPnl, useStore } from "@/lib/store";

function Gauge({ label, used, limit, unit }: { label: string; used: number; limit: number; unit: string }) {
  const ratio = limit > 0 ? used / limit : 0;
  const status = ratio >= 1 ? "Breached" : ratio >= 0.8 ? "Near limit" : "Within limit";
  const color = ratio >= 1 ? "var(--loss)" : ratio >= 0.8 ? "var(--warn)" : "var(--gain)";
  return (
    <Card>
      <div className="flex items-center justify-between"><p className="text-[13px] font-medium">{label}</p><StatusBadge status={status} /></div>
      <p className="num mt-3 text-2xl font-semibold">{num(used)}{unit} <span className="text-sm font-normal text-ink-3">of {num(limit)}{unit}</span></p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-glass-strong" role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, ratio * 100)}%`, background: color }} />
      </div>
    </Card>
  );
}

export default function RiskPage() {
  const loading = useMockLoading();
  const toast = useToast();
  const { limits, setLimits, positions } = useStore();
  const [form, setForm] = useState<Record<keyof RiskLimits, string>>({ maxRiskPct: String(limits.maxRiskPct), maxDailyLossPct: String(limits.maxDailyLossPct), maxPositions: String(limits.maxPositions), maxMarketRiskPct: String(limits.maxMarketRiskPct) });
  const [submitted, setSubmitted] = useState(false);

  const open = positions.filter((p) => p.status === "Open");
  // Risk at stake = distance to stop x size, as a percent of the starting paper balance.
  const riskPct = (p: (typeof open)[number]) => {
    const m = marketBySymbol(p.symbol);
    return m ? (Math.abs(p.entry - p.stopLoss) * p.size * m.contract * 100) / PAPER_START_BALANCE : 0;
  };
  const totalRisk = open.reduce((s, p) => s + riskPct(p), 0);
  const largestMarket = open.reduce((max, p) => Math.max(max, riskPct(p)), 0);
  const openPnl = open.reduce((s, p) => s + positionPnl(p, marketBySymbol(p.symbol)?.last ?? p.entry), 0);

  const parse = (k: keyof RiskLimits) => Number(form[k]);
  const errors: Partial<Record<keyof RiskLimits, string>> = {};
  if (!(parse("maxRiskPct") >= 0.1 && parse("maxRiskPct") <= 5)) errors.maxRiskPct = "Between 0.1 and 5.";
  if (!(parse("maxDailyLossPct") >= 0.5 && parse("maxDailyLossPct") <= 20)) errors.maxDailyLossPct = "Between 0.5 and 20.";
  if (!Number.isInteger(parse("maxPositions")) || parse("maxPositions") < 1 || parse("maxPositions") > 20) errors.maxPositions = "Whole number from 1 to 20.";
  if (!(parse("maxMarketRiskPct") >= 0.1 && parse("maxMarketRiskPct") <= 10)) errors.maxMarketRiskPct = "Between 0.1 and 10.";
  const valid = Object.keys(errors).length === 0;
  const dirty = (Object.keys(form) as (keyof RiskLimits)[]).some((k) => Number(form[k]) !== limits[k]);

  function save() {
    setSubmitted(true);
    if (!valid) return;
    setLimits({ maxRiskPct: parse("maxRiskPct"), maxDailyLossPct: parse("maxDailyLossPct"), maxPositions: parse("maxPositions"), maxMarketRiskPct: parse("maxMarketRiskPct") });
    toast("Risk limits saved for this session");
    setSubmitted(false);
  }

  if (loading) return (<><PageHeader title="Risk Management" description="Limits and exposure." /><PageSkeleton cards={4} /></>);

  const f = (k: keyof RiskLimits, label: string, step: string, hint: string) => (
    <Input label={label} type="number" step={step} value={form[k]} onChange={(e) => setForm((s) => ({ ...s, [k]: e.target.value }))} error={submitted ? errors[k] : undefined} hint={hint} />
  );

  return (
    <>
      <PageHeader title="Risk Management" description="Set limits and watch simulated exposure. Limits apply to the paper account in this session. Positions are mock data." />
      <Notice tone="info">The paper-trading page enforces the <strong>maximum open positions</strong> limit. The other limits are displayed against sample exposure and are not yet enforced on orders.</Notice>

      <section className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Gauge label="Open positions" used={open.length} limit={limits.maxPositions} unit="" />
        <Gauge label="Total open risk" used={Math.round(totalRisk * 100) / 100} limit={limits.maxRiskPct * limits.maxPositions} unit="%" />
        <Gauge label="Largest single risk" used={Math.round(largestMarket * 100) / 100} limit={limits.maxMarketRiskPct} unit="%" />
        <Gauge label="Daily loss (sample)" used={SAMPLE_DAILY_LOSS_PCT} limit={limits.maxDailyLossPct} unit="%" />
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <SectionTitle title="Risk limits" />
          <div className="grid gap-4 sm:grid-cols-2">
            {f("maxRiskPct", "Max risk per trade (%)", "0.1", "Applies to new strategies")}
            {f("maxDailyLossPct", "Max daily loss (%)", "0.5", "Stop trading for the day after this")}
            {f("maxPositions", "Max open positions", "1", "Enforced on Paper Trading")}
            {f("maxMarketRiskPct", "Max risk in one position (%)", "0.1", "Of paper balance")}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" disabled={!dirty} onClick={() => { setForm({ maxRiskPct: String(limits.maxRiskPct), maxDailyLossPct: String(limits.maxDailyLossPct), maxPositions: String(limits.maxPositions), maxMarketRiskPct: String(limits.maxMarketRiskPct) }); setSubmitted(false); }}>Reset</Button>
            <Button variant="primary" disabled={!dirty} onClick={save}>Save limits</Button>
          </div>
        </Card>
        <Card>
          <SectionTitle title="Exposure summary" />
          <dl className="space-y-3 text-[13px]">
            <div className="flex justify-between"><dt className="text-ink-3">Open positions</dt><dd className="num">{open.length}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-3">Open P&L</dt><dd className="num">{money(openPnl)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-3">Combined stop risk</dt><dd className="num">{pct(totalRisk, 2)}</dd></div>
          </dl>
        </Card>
      </section>
    </>
  );
}
