"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { TradeDrawer } from "@/components/trades/TradeDrawer";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FilterSelect, SearchInput, Tabs, Textarea } from "@/components/ui/Form";
import { Button, Card, Delta, PageHeader, SampleTag, StatusBadge } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { dateTime, holdLabel, money, num } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { SESSIONS, type Trade } from "@/lib/mock";
import { useStore } from "@/lib/store";

type Tab = "history" | "journal";

function toCsv(rows: Trade[]) {
  const header = ["id", "market", "direction", "opened_utc", "closed_utc", "hold_min", "session", "planned_rr", "r_multiple", "pnl", "result"];
  const lines = rows.map((t) => [t.id, t.market, t.direction, t.openedAt, t.closedAt, t.holdMin, t.session, t.plannedRR, t.rMultiple, t.pnl, t.result].join(","));
  return [header.join(","), ...lines].join("\n");
}

export default function TradesPage() {
  const loading = useMockLoading();
  const toast = useToast();
  const { allTrades, strategies, journal, setJournalNote } = useStore();
  const [tab, setTab] = useState<Tab>("history");
  const [market, setMarket] = useState("all");
  const [result, setResult] = useState("all");
  const [session, setSession] = useState("all");
  const [strategy, setStrategy] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Trade | null>(null);
  const [noteTrade, setNoteTrade] = useState<Trade | null>(null);
  const [draft, setDraft] = useState("");

  const markets = useMemo(() => Array.from(new Set(allTrades.map((t) => t.market))), [allTrades]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTrades.filter(
      (t) =>
        (market === "all" || t.market === market) &&
        (result === "all" || t.result === result) &&
        (session === "all" || t.session === session) &&
        (strategy === "all" || t.strategyId === strategy) &&
        (!q || t.id.toLowerCase().includes(q) || t.market.toLowerCase().includes(q) || (journal[t.id] ?? "").toLowerCase().includes(q)),
    );
  }, [allTrades, market, result, session, strategy, query, journal]);

  function download() {
    const blob = new Blob([toCsv(rows)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aura-sample-trades.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${rows.length} sample trades`);
  }

  if (loading) return (<><PageHeader title="Trade History" description="All simulated trades." /><PageSkeleton cards={0} /></>);

  const columns: Column<Trade>[] = [
    { key: "closed", header: "Closed (UTC)", sortValue: (t) => t.closedAt, cell: (t) => <span className="num">{dateTime(t.closedAt)}</span> },
    { key: "market", header: "Market", sortValue: (t) => t.market, cell: (t) => <span className="font-medium">{t.market}</span> },
    { key: "dir", header: "Side", sortValue: (t) => t.direction, cell: (t) => t.direction },
    { key: "session", header: "Session", sortValue: (t) => t.session, cell: (t) => <span className="text-ink-2">{t.session}</span> },
    { key: "hold", header: "Held", align: "right", sortValue: (t) => t.holdMin, cell: (t) => <span className="num text-ink-2">{holdLabel(t.holdMin)}</span> },
    { key: "r", header: "R", align: "right", sortValue: (t) => t.rMultiple, cell: (t) => <Delta value={t.rMultiple} text={`${num(Math.abs(t.rMultiple))}R`} /> },
    { key: "pnl", header: "P&L", align: "right", sortValue: (t) => t.pnl, cell: (t) => <Delta value={t.pnl} text={money(Math.abs(t.pnl))} /> },
    { key: "res", header: "Result", sortValue: (t) => t.result, cell: (t) => <StatusBadge status={t.result} /> },
  ];

  const journalColumns: Column<Trade>[] = [
    { key: "closed", header: "Closed", sortValue: (t) => t.closedAt, cell: (t) => <span className="num">{dateTime(t.closedAt).slice(0, 10)}</span> },
    { key: "market", header: "Trade", cell: (t) => <span className="font-medium">{t.market} {t.direction}</span> },
    { key: "r", header: "R", align: "right", sortValue: (t) => t.rMultiple, cell: (t) => <Delta value={t.rMultiple} text={`${num(Math.abs(t.rMultiple))}R`} /> },
    { key: "note", header: "Note", cell: (t) => (journal[t.id] ? <span className="line-clamp-2 max-w-md text-ink-2">{journal[t.id]}</span> : <span className="text-ink-3">No note</span>) },
  ];

  return (
    <>
      <PageHeader
        title="Trade History"
        description="Every trade from the sample backtest runs. Click a row for details. Journal notes live in this browser session only."
        actions={<><SampleTag /><Button onClick={download} disabled={rows.length === 0}><Download size={14} /> Export CSV</Button></>}
      />
      <Tabs tabs={[{ id: "history", label: "History" }, { id: "journal", label: "Journal" }]} value={tab} onChange={setTab} />

      <Card>
        <div className="mb-4 flex flex-wrap gap-2">
          <SearchInput label="Search trades" placeholder="Search id, market or note" value={query} onChange={(e) => setQuery(e.target.value)} className="w-56" />
          <FilterSelect label="Market" value={market} onChange={setMarket} options={[{ value: "all", label: "All markets" }, ...markets.map((m) => ({ value: m, label: m }))]} />
          <FilterSelect label="Result" value={result} onChange={setResult} options={[{ value: "all", label: "Any result" }, { value: "Win", label: "Wins" }, { value: "Loss", label: "Losses" }, { value: "Breakeven", label: "Breakeven" }]} />
          <FilterSelect label="Session" value={session} onChange={setSession} options={[{ value: "all", label: "Any session" }, ...SESSIONS.map((s) => ({ value: s, label: s }))]} />
          <FilterSelect label="Strategy" value={strategy} onChange={setStrategy} options={[{ value: "all", label: "All strategies" }, ...strategies.map((s) => ({ value: s.id, label: s.name }))]} />
        </div>
        {tab === "history" ? (
          <DataTable columns={columns} rows={rows} rowKey={(t) => t.id} onRowClick={setSelected} pageSize={12} initialSort={{ key: "closed", dir: "desc" }} emptyTitle="No trades match" emptyHint="Clear a filter or change the search text." />
        ) : (
          <DataTable
            columns={journalColumns}
            rows={rows}
            rowKey={(t) => t.id}
            onRowClick={(t) => { setNoteTrade(t); setDraft(journal[t.id] ?? ""); }}
            pageSize={10}
            initialSort={{ key: "closed", dir: "desc" }}
            emptyTitle="No trades to annotate"
            emptyHint="Clear a filter to see trades."
          />
        )}
      </Card>

      {tab === "journal" && noteTrade && (
        <Card className="mt-4">
          <h3 className="mb-3 text-sm font-semibold">Journal note · {noteTrade.market} {noteTrade.direction} · {dateTime(noteTrade.closedAt).slice(0, 10)}</h3>
          <Textarea label="What happened and what would you do differently?" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} />
          <div className="mt-3 flex items-center justify-between">
            <span className="num text-xs text-ink-3">{draft.length} / 1000</span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setNoteTrade(null)}>Close</Button>
              <Button variant="primary" onClick={() => { setJournalNote(noteTrade.id, draft.trim()); toast("Note saved for this session"); setNoteTrade(null); }}>Save note</Button>
            </div>
          </div>
        </Card>
      )}
      <TradeDrawer trade={selected} onClose={() => setSelected(null)} />
    </>
  );
}
