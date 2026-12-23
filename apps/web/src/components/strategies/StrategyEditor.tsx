"use client";

import { useState } from "react";
import { Dialog, ConfirmDialog } from "@/components/ui/Dialog";
import { ChipSelect, Input, Select, Toggle } from "@/components/ui/Form";
import { Badge, Button, Notice } from "@/components/ui/primitives";
import { CONCEPTS, emptyStrategy, markets, type Strategy } from "@/lib/mock";

type Draft = Omit<Strategy, "id" | "editedAt">;

type Errors = Partial<Record<"name" | "markets" | "riskPct" | "stopPoints" | "maxTradesPerDay" | "maxHoldHours", string>>;

function validate(draft: Draft, otherNames: string[]): Errors {
  const errors: Errors = {};
  const name = draft.name.trim();
  if (name.length < 3 || name.length > 60) errors.name = "Name is required, 3 to 60 characters.";
  else if (otherNames.some((n) => n.toLowerCase() === name.toLowerCase())) errors.name = "Another strategy already uses this name.";
  if (draft.markets.length === 0) errors.markets = "Choose at least one market.";
  if (!(draft.riskPct >= 0.1 && draft.riskPct <= 5)) errors.riskPct = "Risk per trade must be between 0.1 and 5 percent.";
  if (!(draft.stopPoints > 0)) errors.stopPoints = "Stop loss must be a positive number of points.";
  if (!Number.isInteger(draft.maxTradesPerDay) || draft.maxTradesPerDay < 1 || draft.maxTradesPerDay > 10) errors.maxTradesPerDay = "Whole number from 1 to 10.";
  if (!(draft.maxHoldHours >= 1 && draft.maxHoldHours <= 48)) errors.maxHoldHours = "Between 1 and 48 hours.";
  return errors;
}

/** Create or edit a strategy. Pass `strategy` to edit, or omit it to create. */
export function StrategyEditor({ open, strategy, otherNames, onSave, onClose }: { open: boolean; strategy: Strategy | null; otherNames: string[]; onSave: (draft: Draft & { id?: string }) => void; onClose: () => void }) {
  const initial: Draft = strategy ? { ...strategy, concepts: { ...strategy.concepts } } : emptyStrategy();
  const [draft, setDraft] = useState<Draft>(initial);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [touched, setTouched] = useState(false);

  const errors = validate(draft, otherNames);
  const valid = Object.keys(errors).length === 0;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const show = (key: keyof Errors) => (touched ? errors[key] : undefined);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  function requestClose() {
    if (confirmDiscard) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  function save() {
    setTouched(true);
    if (!valid) return;
    onSave({ ...draft, name: draft.name.trim(), id: strategy?.id });
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title={strategy ? "Edit strategy" : "New strategy"}
        description="Configuration only. Strategy rules are not detected on any data until the strategy engine exists (Stage 6)."
        width="lg"
        footer={
          <>
            <Button variant="ghost" onClick={requestClose}>Cancel</Button>
            <Button variant="primary" onClick={save} disabled={!dirty || (touched && !valid)}>Save strategy</Button>
          </>
        }
      >
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2">
            <Input className="sm:col-span-2" label="Name" value={draft.name} onChange={(e) => set("name", e.target.value)} error={show("name")} placeholder="e.g. XAUUSD Structure Sweep" />
            <div className="sm:col-span-2"><ChipSelect label="Markets" options={markets.map((m) => m.symbol)} value={draft.markets} onChange={(v) => set("markets", v)} error={show("markets")} /></div>
            <Select label="Higher timeframe" value={draft.htf} onChange={(e) => set("htf", e.target.value as Draft["htf"])} options={[{ value: "4H", label: "4H" }, { value: "1H", label: "1H" }]} />
            <Select label="Execution timeframe" value={draft.execTf} onChange={(e) => set("execTf", e.target.value as Draft["execTf"])} options={[{ value: "5M", label: "5M" }, { value: "15M", label: "15M" }]} />
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Entry conditions</h3>
            <div className="divide-y divide-line rounded-[12px] border border-line px-4">
              {CONCEPTS.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3">
                  <div className="flex-1"><Toggle label={c.label} checked={draft.concepts[c.key]} onChange={(v) => set("concepts", { ...draft.concepts, [c.key]: v })} /></div>
                  <Badge>Not detected</Badge>
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-3 sm:col-span-2">Exit and risk</h3>
            <Input label="Stop loss (points)" type="number" min={0} step="any" value={draft.stopPoints} onChange={(e) => set("stopPoints", Number(e.target.value))} error={show("stopPoints")} />
            <Input label="Take profit (reward : risk)" type="number" min={0} step="0.1" value={draft.rewardRatio} onChange={(e) => set("rewardRatio", Number(e.target.value))} hint="1 : value" />
            <Input label="Risk per trade (% of equity)" type="number" step="0.05" value={draft.riskPct} onChange={(e) => set("riskPct", Number(e.target.value))} error={show("riskPct")} />
            <Input label="Max trades per day" type="number" value={draft.maxTradesPerDay} onChange={(e) => set("maxTradesPerDay", Number(e.target.value))} error={show("maxTradesPerDay")} />
            <Input label="Max holding time (hours)" type="number" value={draft.maxHoldHours} onChange={(e) => set("maxHoldHours", Number(e.target.value))} error={show("maxHoldHours")} />
            <Select label="Status" value={draft.status} onChange={(e) => set("status", e.target.value as Draft["status"])} options={[{ value: "Draft", label: "Draft" }, { value: "Active", label: "Active" }]} />
            {draft.rewardRatio < 1 && <div className="sm:col-span-2"><Notice tone="warn">Warning: a reward ratio below 1 : 1 risks more than it targets. You can still save.</Notice></div>}
          </section>
        </div>
      </Dialog>
      <ConfirmDialog open={confirmDiscard} onClose={() => setConfirmDiscard(false)} onConfirm={onClose} title="Discard unsaved changes?" message="Your edits to this strategy have not been saved." confirmLabel="Discard" />
    </>
  );
}
