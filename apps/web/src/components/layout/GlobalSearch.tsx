"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDismiss } from "@/lib/hooks";
import { markets } from "@/lib/mock";
import { useStore } from "@/lib/store";

type Result = { id: string; group: string; label: string; hint: string; href: string };

export function GlobalSearch() {
  const router = useRouter();
  const { strategies, backtests } = useStore();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useDismiss(wrapRef, open, () => setOpen(false));

  // Ctrl/Cmd + K focuses the search box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo<Result[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const found: Result[] = [
      ...markets.filter((m) => m.symbol.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)).map((m) => ({ id: `m-${m.symbol}`, group: "Instruments", label: m.symbol, hint: m.name, href: "/markets" })),
      ...strategies.filter((s) => s.name.toLowerCase().includes(q)).map((s) => ({ id: `s-${s.id}`, group: "Strategies", label: s.name, hint: `${s.htf} → ${s.execTf}`, href: "/strategies" })),
      ...backtests.filter((b) => b.name.toLowerCase().includes(q)).map((b) => ({ id: `b-${b.id}`, group: "Backtests", label: b.name, hint: `${b.from} to ${b.to}`, href: "/backtesting" })),
    ];
    return found.slice(0, 8);
  }, [query, strategies, backtests]);

  function go(result: Result) {
    router.push(result.href);
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={wrapRef} className="relative w-full max-w-md">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === "Enter" && results[0] && go(results[0])}
        placeholder="Search instruments, strategies, backtests"
        aria-label="Global search"
        className="focus-ring glass h-9 w-full rounded-[10px] pl-9 pr-14 text-[13px] placeholder:text-ink-3"
      />
      <kbd className="num pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 text-[10px] text-ink-3 sm:block">Ctrl K</kbd>
      {open && query.trim() && (
        <div className="glass-solid slide-up absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-[14px] p-1.5">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-ink-3">No results for “{query}”</p>
          ) : (
            results.map((r, i) => (
              <button key={r.id} onClick={() => go(r)} className="focus-ring flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2 text-left transition-colors hover:bg-glass-strong">
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{r.label}</span>
                  <span className="block truncate text-xs text-ink-3">{r.hint}</span>
                </span>
                <span className="shrink-0 text-[11px] text-ink-3">{i === 0 || results[i - 1].group !== r.group ? r.group : ""}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
