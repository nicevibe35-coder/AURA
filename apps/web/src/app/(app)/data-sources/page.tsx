"use client";

import { DatasetsPanel } from "@/components/engine/DatasetsPanel";
import { EngineOrSample } from "@/components/engine/EngineOrSample";

import { Database, FileSpreadsheet, HardDrive, Radio } from "lucide-react";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Card, Notice, PageHeader, SampleTag, StatusBadge } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { useMockLoading } from "@/lib/hooks";
import { dataSources, type DataSource } from "@/lib/mock";

const icons: Record<string, typeof Database> = { File: FileSpreadsheet, "Local storage": HardDrive, API: Radio, Broker: Database };

function DataSourcesPageSample() {
  const loading = useMockLoading();
  const [open, setOpen] = useState<DataSource | null>(null);

  if (loading) return (<><PageHeader title="Data Sources" description="Where market data comes from." /><PageSkeleton cards={0} /></>);

  return (
    <>
      <PageHeader title="Data Sources" description="Where market data will come from, with its coverage, timezone and sync status." actions={<SampleTag />} />
      <Notice tone="warn"><strong>Nothing is connected yet.</strong> The statuses below are sample values to show the layout. CSV upload, local storage and provider adapters are built in Stage 5.</Notice>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {dataSources.map((d, i) => {
          const Icon = icons[d.type] ?? Database;
          return (
            <Card key={d.id} interactive className="rise flex flex-col" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-[12px] bg-glass-strong text-ink-2"><Icon size={18} /></div>
                  <div><h3 className="text-[15px] font-semibold">{d.name}</h3><p className="text-xs text-ink-3">{d.type}</p></div>
                </div>
                <StatusBadge status={d.status} />
              </div>
              <p className="mt-4 text-[13px] text-ink-2">{d.detail}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div><dt className="text-ink-3">Last sync</dt><dd className="num mt-0.5 text-[13px]">{d.lastSync}</dd></div>
                <div><dt className="text-ink-3">Timezone</dt><dd className="mt-0.5 text-[13px]">{d.timezone}</dd></div>
              </dl>
              <div className="mt-auto pt-4"><Button onClick={() => setOpen(d)}>View details</Button></div>
            </Card>
          );
        })}
      </div>

      <Dialog open={open !== null} onClose={() => setOpen(null)} title={open?.name ?? ""} description={open?.type} placement="right">
        {open && (
          <dl className="divide-y divide-line text-[13px]">
            {[["Status", <StatusBadge key="s" status={open.status} />], ["Coverage", open.coverage], ["Timezone", open.timezone], ["Last sync", open.lastSync], ["Note", open.note]].map(([label, value]) => (
              <div key={String(label)} className="py-3"><dt className="mb-1 text-xs text-ink-3">{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        )}
      </Dialog>
    </>
  );
}

export default function DataSourcesPage() {
  return <EngineOrSample title="Data Sources" description="Upload and validate your own candle files. Everything is stored per user on the server, never in the browser." engine={<DatasetsPanel />} sample={<DataSourcesPageSample />} />;
}
