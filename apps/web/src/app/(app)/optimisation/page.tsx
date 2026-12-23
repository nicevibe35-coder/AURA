"use client";

import { OptimisePanel } from "@/components/engine/OptimisePanel";
import { EngineOrSample } from "@/components/engine/EngineOrSample";

import { Play } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Input, Select } from "@/components/ui/Form";
import { Badge, Button, Card, Delta, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { num, pct, signedPct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { hashString, rng } from "@/lib/mock";
import { useStore } from "@/lib/store";

type Form = { strategyId: string; riskMin: number; riskMax: number; riskStep: number; rrMin: number; rrMax: number; rrStep: number; splitDate: string };
type Combo = { id: string; riskPct: number; rr: number; trainReturn: number; testReturn: number; profitFactor: number; maxDd: number; gap: number };

const MAX_COMBOS = 30;
const rangeValues = (min: number, max: number, step: number) => {
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9 && out.length < 200; v += step) out.push(Math.round(v * 100) / 100);
  return out;
};

function OptimisationPageSample() {
  const loading = useMockLoading();
  const toast = useToast();
  const { strategies } = useStore();
  const [form, setForm] = useState<Form>({ strategyId: strategies[0]?.id ?? "", riskMin: 0.5, riskMax: 1.5, riskStep: 0.5, rrMin: 1.5, rrMax: 3, rrStep: 0.5, splitDate: "2026-09-30" });
  const [results, setResults] = useState<Combo[] | null>(null);
  const [rankBy, setRankBy] = useState("testReturn");

  const comboCount = useMemo(() => {
    if (form.riskStep <= 0 || form.rrStep <= 0) return 0;
    return rangeValues(form.riskMin, form.riskMax, form.riskStep).length * rangeValues(form.rrMin, form.rrMax, form.rrStep).length;
  }, [form]);

  const errors = {
    risk: form.riskMin > form.riskMax || form.riskStep <= 0 || form.riskMin < 0.1 || form.riskMax > 5 ? "Risk range must be within 0.1 to 5, min ≤ max, step above 0." : "",
    rr: form.rrMin > form.rrMax || form.rrStep <= 0 || form.rrMin < 1 ? "Reward range must start at 1 or more, min ≤ max, step above 0." : "",
    count: comboCount > MAX_COMBOS ? `That is ${comboCount} combinations. The limit is ${MAX_COMBOS}.` : comboCount === 0 ? "No combinations to run." : "",
  };
  const valid = !errors.risk && !errors.rr && !errors.count && form.strategyId;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  function run() {
    const combos: Combo[] = [];
    for (const riskPct of rangeValues(form.riskMin, form.riskMax, form.riskStep)) {
      for (const rr of rangeValues(form.rrMin, form.rrMax, form.rrStep)) {
        const r = rng(hashString(`${form.strategyId}-${riskPct}-${rr}`));
        const train = Math.round((riskPct * (3 + r() * 9) - 2 + rr * 0.8) * 100) / 100;
        const test = Math.round((train * (0.15 + r() * 0.7) - r() * 2) * 100) / 100; // out-of-sample is usually weaker
        combos.push({ id: `${riskPct}-${rr}`, riskPct, rr, trainReturn: train, testReturn: test, profitFactor: Math.round((0.8 + r() * 1.2) * 100) / 100, maxDd: Math.round((riskPct * (2 + r() * 4)) * 10) / 10, gap: Math.round((train - test) * 100) / 100 });
      }
    }
    setResults(combos);
    toast(`${combos.length} sample combinations generated`);
  }

  const ranked = useMemo(() => {
    if (!results) return [];
    const key = rankBy as keyof Combo;
    const sign = rankBy === "maxDd" ? 1 : -1;
    return [...results].sort((a, b) => sign * (Number(a[key]) - Number(b[key])));
  }, [results, rankBy]);

  if (loading) return (<><PageHeader title="Optimisation" description="Compare parameter combinations." /><PageSkeleton cards={0} /></>);

  const columns: Column<Combo & { rank: number }>[] = [
    { key: "rank", header: "Rank", sortValue: (c) => c.rank, cell: (c) => <span className="num text-ink-3">#{c.rank}</span> },
    { key: "risk", header: "Risk %", align: "right", sortValue: (c) => c.riskPct, cell: (c) => <span className="num">{num(c.riskPct)}</span> },
    { key: "rr", header: "Reward : risk", align: "right", sortValue: (c) => c.rr, cell: (c) => <span className="num">1 : {num(c.rr, 1)}</span> },
    { key: "train", header: "Train return", align: "right", sortValue: (c) => c.trainReturn, cell: (c) => <Delta value={c.trainReturn} text={signedPct(c.trainReturn)} /> },
    { key: "test", header: "Test return", align: "right", sortValue: (c) => c.testReturn, cell: (c) => <Delta value={c.testReturn} text={signedPct(c.testReturn)} /> },
    { key: "pf", header: "Profit factor", align: "right", sortValue: (c) => c.profitFactor, cell: (c) => <span className="num">{num(c.profitFactor)}</span> },
    { key: "dd", header: "Max DD", align: "right", sortValue: (c) => c.maxDd, cell: (c) => <span className="num">-{pct(c.maxDd)}</span> },
    { key: "gap", header: "Overfit check", sortValue: (c) => c.gap, cell: (c) => (c.gap > 4 ? <Badge tone="warn">Large train/test gap</Badge> : <Badge tone="gain">Gap small</Badge>) },
  ];

  return (
    <>
      <PageHeader title="Optimisation" description="Define parameter ranges and compare combinations with a train/test split. Scope proposed, pending your approval." />
      <Notice tone="warn">
        <strong>Mock page.</strong> Results below are generated numbers, not backtests. The real optimiser (Stage 9) will run the Python engine for every combination. Even then, historical optimisation does not establish future performance.
      </Notice>

      <div className="mt-4 grid gap-4 xl:grid-cols-[340px_1fr]">
        <Card className="h-fit">
          <SectionTitle title="Parameter ranges" />
          <div className="space-y-4">
            <Select label="Strategy" value={form.strategyId} onChange={(e) => set("strategyId", e.target.value)} options={strategies.map((s) => ({ value: s.id, label: s.name }))} />
            <div>
              <p className="mb-2 text-xs font-medium text-ink-2">Risk per trade (%)</p>
              <div className="grid grid-cols-3 gap-2">
                <Input label="Min" type="number" step="0.1" value={form.riskMin} onChange={(e) => set("riskMin", Number(e.target.value))} />
                <Input label="Max" type="number" step="0.1" value={form.riskMax} onChange={(e) => set("riskMax", Number(e.target.value))} />
                <Input label="Step" type="number" step="0.1" value={form.riskStep} onChange={(e) => set("riskStep", Number(e.target.value))} />
              </div>
              {errors.risk && <p role="alert" className="mt-1.5 text-xs text-loss">{errors.risk}</p>}
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-ink-2">Reward : risk</p>
              <div className="grid grid-cols-3 gap-2">
                <Input label="Min" type="number" step="0.1" value={form.rrMin} onChange={(e) => set("rrMin", Number(e.target.value))} />
                <Input label="Max" type="number" step="0.1" value={form.rrMax} onChange={(e) => set("rrMax", Number(e.target.value))} />
                <Input label="Step" type="number" step="0.1" value={form.rrStep} onChange={(e) => set("rrStep", Number(e.target.value))} />
              </div>
              {errors.rr && <p role="alert" className="mt-1.5 text-xs text-loss">{errors.rr}</p>}
            </div>
            <Input label="Train / test split date" type="date" value={form.splitDate} onChange={(e) => set("splitDate", e.target.value)} hint="Train before this date, test after it." />
            <p className="num text-xs text-ink-3">{comboCount} combinations{errors.count && <span className="text-loss"> · {errors.count}</span>}</p>
            <Button variant="primary" className="w-full" disabled={!valid} onClick={run}><Play size={13} /> Run grid</Button>
          </div>
        </Card>

        <Card>
          <SectionTitle title="Ranked configurations" right={<Select label="" aria-label="Rank by" value={rankBy} onChange={(e) => setRankBy(e.target.value)} options={[{ value: "testReturn", label: "Rank by test return" }, { value: "trainReturn", label: "Rank by train return" }, { value: "profitFactor", label: "Rank by profit factor" }, { value: "maxDd", label: "Rank by lowest drawdown" }]} />} />
          <DataTable
            columns={columns}
            rows={ranked.map((c, i) => ({ ...c, rank: i + 1 }))}
            rowKey={(c) => c.id}
            pageSize={10}
            emptyTitle="No results yet"
            emptyHint="Set your ranges and press Run grid."
          />
        </Card>
      </div>
    </>
  );
}

export default function OptimisationPage() {
  return <EngineOrSample title="Optimisation" description="Grid search with a chronological train/test split. Only the training period is used to rank." engine={<OptimisePanel />} sample={<OptimisationPageSample />} />;
}
