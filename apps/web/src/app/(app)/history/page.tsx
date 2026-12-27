"use client";

import { useMemo, useState } from "react";
import { SearchInput, Tabs } from "@/components/ui/Form";
import { Card, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ErrorPanel } from "@/components/ui/States";
import { useApiList, type ApiBacktest, type ApiStrategy, type Dataset, type PaperAccount } from "@/lib/api";
import { dateTime, num } from "@/lib/format";

type Tab = "research" | "backtests" | "paper";

export default function HistoryPage() {
  const [tab, setTab] = useState<Tab>("research");
  const [query, setQuery] = useState("");
  const { data: datasets, error: datasetError } = useApiList<Dataset>("/api/data/datasets");
  const { data: backtests, error: backtestError } = useApiList<ApiBacktest>("/api/backtests");
  const { data: paper, error: paperError } = useApiList<PaperAccount>("/api/paper/accounts");
  const { data: strategies, error: strategyError } = useApiList<ApiStrategy>("/api/strategies");

  const datasetRows = useMemo(() => (datasets ?? []).filter((d) => `${d.symbol} ${d.source} ${d.timeframe}`.toLowerCase().includes(query.toLowerCase().trim())), [datasets, query]);
  const backtestRows = useMemo(() => (backtests ?? []).filter((b) => `${b.strategy_name} ${b.status}`.toLowerCase().includes(query.toLowerCase().trim())), [backtests, query]);
  const paperRows = useMemo(() => (paper ?? []).filter((p) => `${p.name} ${p.strategy_name}`.toLowerCase().includes(query.toLowerCase().trim())), [paper, query]);
  const strategyRows = useMemo(() => (strategies ?? []).filter((s) => `${s.name} ${s.market}`.toLowerCase().includes(query.toLowerCase().trim())), [strategies, query]);

  const datasetColumns: Column<Dataset>[] = [
    { key: "symbol", header: "Dataset", cell: (d) => <span className="font-medium">{d.symbol}</span> },
    { key: "timeframe", header: "Timeframe", cell: (d) => d.timeframe },
    { key: "source", header: "Source", cell: (d) => d.source },
    { key: "rows", header: "Rows", align: "right", cell: (d) => <span className="num">{num(d.rows, 0)}</span> },
  ];
  const backtestColumns: Column<ApiBacktest>[] = [
    { key: "name", header: "Strategy", cell: (b) => <span className="font-medium">{b.strategy_name}</span> },
    { key: "created", header: "Created", cell: (b) => <span className="num">{dateTime(b.created_at)}</span> },
    { key: "status", header: "Status", cell: (b) => <StatusBadge status={b.status === "completed" ? "Complete" : "Failed"} /> },
  ];
  const paperColumns: Column<PaperAccount>[] = [
    { key: "name", header: "Account", cell: (p) => <span className="font-medium">{p.name}</span> },
    { key: "strategy", header: "Strategy", cell: (p) => p.strategy_name },
    { key: "balance", header: "Balance", align: "right", cell: (p) => <span className="num">{num(p.balance, 2)}</span> },
  ];
  const strategyColumns: Column<ApiStrategy>[] = [
    { key: "name", header: "Strategy", cell: (s) => <span className="font-medium">{s.name}</span> },
    { key: "market", header: "Market", cell: (s) => s.market },
    { key: "version", header: "Version", align: "right", cell: (s) => <span className="num">v{s.version}</span> },
  ];

  const error = datasetError ?? backtestError ?? paperError ?? strategyError;
  return (
    <>
      <PageHeader title="History" description="Search stored datasets, strategy changes, backtests and replay paper accounts." />
      {error && <ErrorPanel title="Some history could not be loaded" message={error} />}
      <Tabs
        tabs={[{ id: "research", label: "Research and datasets" }, { id: "backtests", label: "Backtests" }, { id: "paper", label: "Paper accounts" }]}
        value={tab}
        onChange={setTab}
      />
      <Card>
        <div className="mb-4">
          <SearchInput label="Search history" placeholder="Search name, symbol or status" value={query} onChange={(e) => setQuery(e.target.value)} className="w-72" />
        </div>
        {tab === "research" ? (
          <>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Datasets</h3>
            <DataTable columns={datasetColumns} rows={datasetRows} rowKey={(d) => `${d.symbol}-${d.timeframe}-${d.source}`} pageSize={8} emptyTitle="No datasets" />
            <h3 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-ink-3">Strategies</h3>
            <DataTable columns={strategyColumns} rows={strategyRows} rowKey={(s) => s.id} pageSize={8} emptyTitle="No strategies" />
          </>
        ) : tab === "backtests" ? (
          <DataTable columns={backtestColumns} rows={backtestRows} rowKey={(b) => b.id} pageSize={10} emptyTitle="No backtests" />
        ) : (
          <DataTable columns={paperColumns} rows={paperRows} rowKey={(p) => p.id} pageSize={10} emptyTitle="No replay accounts" />
        )}
      </Card>
    </>
  );
}
