"use client";

import { useMemo, useState } from "react";
import { FilterSelect, Segmented } from "@/components/ui/Form";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { useMockLoading } from "@/lib/hooks";
import { calendarEvents } from "@/lib/mock";

type Impact = "All" | "High" | "Medium" | "Low";

export default function CalendarPage() {
  const loading = useMockLoading();
  const [impact, setImpact] = useState<Impact>("All");
  const [currency, setCurrency] = useState("all");

  const currencies = useMemo(() => Array.from(new Set(calendarEvents.map((e) => e.currency))), []);
  const grouped = useMemo(() => {
    const events = calendarEvents.filter((e) => (impact === "All" || e.impact === impact) && (currency === "all" || e.currency === currency));
    const map = new Map<string, typeof events>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [impact, currency]);

  if (loading) return (<><PageHeader title="Economic Calendar" description="Scheduled releases." /><PageSkeleton cards={0} /></>);

  return (
    <>
      <PageHeader
        title="Economic Calendar"
        description="Layout preview of a release calendar."
        actions={
          <>
            <Segmented label="Impact" value={impact} onChange={setImpact} options={(["All", "High", "Medium", "Low"] as Impact[]).map((v) => ({ value: v, label: v }))} />
            <FilterSelect label="Currency" value={currency} onChange={setCurrency} options={[{ value: "all", label: "All currencies" }, ...currencies.map((c) => ({ value: c, label: c }))]} />
          </>
        }
      />
      <Notice tone="warn"><strong>Placeholder events.</strong> Names, times and figures below are invented for the preview. No economic-calendar provider is connected yet, so do not use this page to plan trades.</Notice>

      <div className="mt-4 space-y-4">
        {grouped.length === 0 ? (
          <Card><EmptyState title="No events match" hint="Change the impact or currency filter." /></Card>
        ) : (
          grouped.map(([date, events]) => (
            <Card key={date}>
              <h2 className="num mb-3 text-sm font-semibold">{date}</h2>
              <ul className="divide-y divide-line">
                {events.map((e) => (
                  <li key={e.id} className="grid grid-cols-[56px_48px_1fr_auto] items-center gap-3 py-3 text-[13px] md:grid-cols-[64px_56px_1fr_90px_90px_80px]">
                    <span className="num text-ink-3">{e.time}</span>
                    <span className="num font-medium">{e.currency}</span>
                    <span>{e.name}</span>
                    <span className="num hidden text-ink-2 md:block"><span className="text-ink-3">Fcst </span>{e.forecast}</span>
                    <span className="num hidden text-ink-2 md:block"><span className="text-ink-3">Prev </span>{e.previous}</span>
                    <StatusBadge status={e.impact} />
                  </li>
                ))}
              </ul>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
