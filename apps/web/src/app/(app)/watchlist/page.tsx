"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Select } from "@/components/ui/Form";
import { Button, Card, Delta, LinkButton, PageHeader, SampleTag } from "@/components/ui/primitives";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { Sparkline } from "@/components/ui/Sparkline";
import { useToast } from "@/components/ui/Toast";
import { num, signedPct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { marketBySymbol, markets } from "@/lib/mock";
import { useStore } from "@/lib/store";

export default function WatchlistPage() {
  const loading = useMockLoading();
  const toast = useToast();
  const { watchlist, toggleWatch } = useStore();
  const available = markets.filter((m) => !watchlist.includes(m.symbol));
  const [pick, setPick] = useState("");
  const choice = available.some((m) => m.symbol === pick) ? pick : (available[0]?.symbol ?? "");

  if (loading) return (<><PageHeader title="Watchlist" description="Instruments you follow." /><PageSkeleton cards={0} /></>);

  return (
    <>
      <PageHeader
        title="Watchlist"
        description="Instruments you follow. Prices are sample values. The list is kept in this browser session."
        actions={
          available.length > 0 ? (
            <>
              <Select label="" aria-label="Instrument to add" value={choice} onChange={(e) => setPick(e.target.value)} options={available.map((m) => ({ value: m.symbol, label: m.symbol }))} />
              <Button variant="primary" onClick={() => { toggleWatch(choice); toast(`${choice} added to watchlist`); }}><Plus size={14} /> Add</Button>
            </>
          ) : (
            <SampleTag />
          )
        }
      />
      {watchlist.length === 0 ? (
        <Card><EmptyState title="Your watchlist is empty" hint="Add an instrument with the control above, or star one on the Markets page." action={<LinkButton href="/markets">Open Markets</LinkButton>} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {watchlist.map((symbol, i) => {
            const m = marketBySymbol(symbol);
            if (!m) return null;
            return (
              <Card key={symbol} interactive className="rise" style={{ animationDelay: `${i * 40}ms` }}>
                <div className="flex items-start justify-between">
                  <div><p className="text-[15px] font-semibold">{m.symbol}</p><p className="text-xs text-ink-3">{m.name}</p></div>
                  <button aria-label={`Remove ${m.symbol}`} onClick={() => { toggleWatch(symbol); toast(`${symbol} removed`, "info"); }} className="focus-ring grid h-7 w-7 place-items-center rounded-full text-ink-3 transition-colors hover:bg-glass-strong hover:text-ink"><X size={14} /></button>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <div><p className="num text-2xl font-semibold">{num(m.last, m.decimals)}</p><Delta value={m.changePct} text={signedPct(m.changePct)} /></div>
                  <Sparkline values={m.series} width={110} height={36} />
                </div>
                <p className="mt-3 text-xs text-ink-3">{m.cls} · {m.session} · {m.status}</p>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
