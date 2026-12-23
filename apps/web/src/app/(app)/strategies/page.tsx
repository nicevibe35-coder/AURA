"use client";

import { Copy, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { StrategyEditor } from "@/components/strategies/StrategyEditor";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Badge, Button, Card, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useMockLoading } from "@/lib/hooks";
import { CONCEPTS, type Strategy } from "@/lib/mock";
import { useStore } from "@/lib/store";

type EditorState = { open: boolean; strategy: Strategy | null; key: number };

export default function StrategyLabPage() {
  const loading = useMockLoading();
  const toast = useToast();
  const { strategies, saveStrategy, duplicateStrategy, deleteStrategy } = useStore();
  const [editor, setEditor] = useState<EditorState>({ open: false, strategy: null, key: 0 });
  const [toDelete, setToDelete] = useState<Strategy | null>(null);

  const openEditor = (strategy: Strategy | null) => setEditor((e) => ({ open: true, strategy, key: e.key + 1 }));
  const closeEditor = () => setEditor((e) => ({ ...e, open: false }));

  if (loading) return (<><PageHeader title="Strategy Lab" description="Create and configure strategies." /><PageSkeleton cards={0} /></>);

  return (
    <>
      <PageHeader
        title="Strategy Lab"
        description="Create, edit, duplicate and delete strategy configurations. Saved in this browser session only."
        actions={<Button variant="primary" onClick={() => openEditor(null)}><Plus size={15} /> New strategy</Button>}
      />

      <Card className="mb-4 flex flex-wrap items-center gap-4">
        <div className="grid h-10 w-10 place-items-center rounded-[12px] bg-info-soft text-info"><Sparkles size={18} /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Starter template: XAUUSD structure framework</p>
          <p className="mt-1 text-[13px] text-ink-2">Five concepts are listed as configuration fields. Each shows “Not detected” until the strategy engine is built.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{CONCEPTS.map((c) => <Badge key={c.key}>{c.label}: Not detected</Badge>)}</div>
        </div>
        <Button onClick={() => openEditor(null)}>Use template</Button>
      </Card>

      {strategies.length === 0 ? (
        <Card><EmptyState title="No strategies yet" hint="Create your first strategy to use it in a backtest." action={<Button variant="primary" onClick={() => openEditor(null)}>New strategy</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {strategies.map((s, i) => (
            <Card key={s.id} interactive className="rise flex flex-col" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[15px] font-semibold leading-snug">{s.name}</h3>
                <StatusBadge status={s.status} />
              </div>
              <dl className="num mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div><dt className="text-ink-3">Markets</dt><dd className="mt-0.5 text-[13px]">{s.markets.join(", ")}</dd></div>
                <div><dt className="text-ink-3">Timeframes</dt><dd className="mt-0.5 text-[13px]">{s.htf} → {s.execTf}</dd></div>
                <div><dt className="text-ink-3">Risk per trade</dt><dd className="mt-0.5 text-[13px]">{s.riskPct}%</dd></div>
                <div><dt className="text-ink-3">Reward : risk</dt><dd className="mt-0.5 text-[13px]">1 : {s.rewardRatio}</dd></div>
              </dl>
              <p className="mt-4 text-xs text-ink-3">Edited {s.editedAt}</p>
              <div className="mt-auto flex gap-1.5 pt-4">
                <Button className="flex-1" onClick={() => openEditor(s)}><Pencil size={14} /> Edit</Button>
                <Button aria-label={`Duplicate ${s.name}`} onClick={() => { duplicateStrategy(s.id); toast("Strategy duplicated as a draft"); }}><Copy size={14} /></Button>
                <Button variant="danger" aria-label={`Delete ${s.name}`} onClick={() => setToDelete(s)}><Trash2 size={14} /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <StrategyEditor
        key={editor.key}
        open={editor.open}
        strategy={editor.strategy}
        otherNames={strategies.filter((s) => s.id !== editor.strategy?.id).map((s) => s.name)}
        onClose={closeEditor}
        onSave={(draft) => { saveStrategy(draft); closeEditor(); toast(draft.id ? "Strategy saved" : "Strategy created"); }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) { deleteStrategy(toDelete.id); toast(`Deleted “${toDelete.name}”`, "info"); } }}
        title="Delete strategy?"
        message={<>This permanently removes <strong>{toDelete?.name}</strong> from this session. Existing backtest results are kept.</>}
        confirmLabel="Delete strategy"
      />
    </>
  );
}
