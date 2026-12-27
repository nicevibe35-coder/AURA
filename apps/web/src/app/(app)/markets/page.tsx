"use client";

import { Star } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FilterSelect, SearchInput } from "@/components/ui/Form";
import { Card, Delta, PageHeader, SampleTag, StatusBadge } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { Sparkline } from "@/components/ui/Sparkline";
import { useToast } from "@/components/ui/Toast";
import { num, signedPct } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { markets, type Market } from "@/lib/mock";
import { useStore } from "@/lib/store";

export default function MarketsPage() {
  const loading = useMockLoading();
  const toast = useToast();
  const { watchlist, toggleWatch } = useStore();
  const [query, setQuery] = useState("");
  const [cls, setCls] = useState("all");
  const [status, setStatus] = useState("all");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets.filter((m) => (cls === "all" || m.cls === cls) && (status === "all" || m.status === status) && (!q || m.symbol.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)));
  }, [query, cls, status]);

  if (loading) return (<><PageHeader title="Markets" description="Instruments available for research." /><PageSkeleton cards={0} /></>);

  const columns: Column<Market>[] = [
    {
      key: "star", header: "", className: "w-10",
      cell: (m) => {
        const on = watchlist.includes(m.symbol);
        return (
          <button
            aria-label={on ? `Remove ${m.symbol} from watchlist` : `Add ${m.symbol} to watchlist`}
            aria-pressed={on}
            onClick={() => toast(toggleWatch(m.symbol) ? `${m.symbol} added to watchlist` : `${m.symbol} removed from watchlist`, "info")}
            className="focus-ring grid h-7 w-7 place-items-center rounded-full transition-colors hover:bg-glass-strong"
          >
            <Star size={15} className={on ? "fill-warn text-warn" : "text-ink-3"} />
          </button>
        );
      },
    },
    { key: "symbol", header: "Instrument", sortValue: (m) => m.symbol, cell: (m) => <div><p className="font-medium">{m.symbol}</p><p className="text-xs text-ink-3">{m.name}</p></div> },
    { key: "cls", header: "Class", sortValue: (m) => m.cls, cell: (m) => m.cls },
    { key: "last", header: "Last (sample)", align: "right", sortValue: (m) => m.last, cell: (m) => <span className="num">{num(m.last, m.decimals)}</span> },
    { key: "chg", header: "Change", align: "right", sortValue: (m) => m.changePct, cell: (m) => <Delta value={m.changePct} text={signedPct(m.changePct)} /> },
    { key: "spark", header: "30 periods", cell: (m) => <Sparkline values={m.series} /> },
    { key: "session", header: "Session", sortValue: (m) => m.session, cell: (m) => <span className="text-ink-2">{m.session}</span> },
    { key: "status", header: "Status", sortValue: (m) => m.status, cell: (m) => <StatusBadge status={m.status} /> },
  ];

  return (
    <>
      <PageHeader title="Market Explorer" description="Instruments available for local research. Solana support is structural only until verified SOLUSD candle data is supplied." actions={<SampleTag />} />
      <Card>
        <div className="mb-4 flex flex-wrap gap-2">
          <SearchInput label="Search instruments" placeholder="Search symbol or name" value={query} onChange={(e) => setQuery(e.target.value)} className="w-56" />
          <FilterSelect label="Market class" value={cls} onChange={setCls} options={[{ value: "all", label: "All classes" }, ...["Metals", "Forex", "Indices", "Crypto"].map((c) => ({ value: c, label: c }))]} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, { value: "Open", label: "Open" }, { value: "Closed", label: "Closed" }]} />
        </div>
        <DataTable columns={columns} rows={rows} rowKey={(m) => m.symbol} pageSize={10} emptyTitle="No instruments match" emptyHint="Clear a filter or change the search text." />
      </Card>
    </>
  );
}
