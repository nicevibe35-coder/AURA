"use client";

import { useEffect, useState } from "react";
import { api, describeError } from "@/lib/api";
import { Badge, Button, Card, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { Select } from "@/components/ui/Form";

type MT5Status = {
  connected: boolean;
  package_available: boolean;
  terminal_available: boolean;
  verification: string;
  message: string;
  account?: Record<string, unknown>;
  terminal?: Record<string, unknown>;
  live_orders: false;
  symbols?: string[];
  quote?: { bid: number; ask: number; last: number; time: string } | null;
  error?: string;
};

export default function MT5ConnectionPage() {
  const [status, setStatus] = useState<MT5Status | null>(null);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [quote, setQuote] = useState<MT5Status | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const next = await api<MT5Status>("/api/mt5/status");
      setStatus(next);
      if (next.connected) {
        const discovered = await api<MT5Status>("/api/mt5/symbols");
        setSymbols(discovered.symbols ?? []);
      }
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function readQuote() {
    setError("");
    try {
      setQuote(await api<MT5Status>(`/api/mt5/quote?symbol=${encodeURIComponent(symbol)}`));
    } catch (cause) {
      setError(describeError(cause));
    }
  }

  useEffect(() => {
    let live = true;
    api<MT5Status>("/api/mt5/status").then((next) => {
      if (!live) return;
      setStatus(next);
      if (next.connected) {
        api<MT5Status>("/api/mt5/symbols").then((discovered) => {
          if (live) setSymbols(discovered.symbols ?? []);
        }).catch((cause) => setError(describeError(cause)));
      }
    }).catch((cause) => {
      if (live) setError(describeError(cause));
    });
    return () => { live = false; };
  }, []);

  const connected = status?.connected === true;
  return (
    <>
      <PageHeader title="MT5 Connection" description="Read-only terminal connectivity, broker symbols and current quotes." actions={<Button onClick={refresh} disabled={busy}>{busy ? "Checking…" : "Check connection"}</Button>} />
      {error && <Notice tone="loss">{error}</Notice>}
      {!status ? (
        <Card><p className="text-[13px] text-ink-3">Checking the local terminal…</p></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <SectionTitle title="Terminal status" />
            <div className="flex flex-wrap gap-2">
              <Badge tone={connected ? "gain" : "warn"}>{connected ? "Verified MT5 terminal" : "Not connected"}</Badge>
              <Badge>{status.verification}</Badge>
              <Badge tone="info">Read-only</Badge>
            </div>
            <p className="mt-3 text-[13px] text-ink-2">{status.message}</p>
            {status.account && (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                {Object.entries(status.account).filter(([key]) => key !== "name").map(([key, value]) => (
                  <div key={key}><dt className="capitalize text-ink-3">{key.replaceAll("_", " ")}</dt><dd className="mt-0.5 text-[13px] text-ink">{String(value)}</dd></div>
                ))}
              </dl>
            )}
          </Card>
          <Card>
            <SectionTitle title="Current quote" />
            <Select label="Broker symbol" value={symbol} onChange={(event) => setSymbol(event.target.value)} options={(symbols.length ? symbols : ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY"]).map((value) => ({ value, label: value }))} />
            <div className="mt-3"><Button variant="primary" onClick={readQuote} disabled={!connected}>Read quote</Button></div>
            {quote?.error && <p className="mt-3 text-xs text-warn">{quote.error}</p>}
            {quote?.quote && (
              <dl className="mt-4 grid grid-cols-3 gap-3 text-xs">
                <div><dt className="text-ink-3">Bid</dt><dd className="num mt-1 text-[14px]">{quote.quote.bid}</dd></div>
                <div><dt className="text-ink-3">Ask</dt><dd className="num mt-1 text-[14px]">{quote.quote.ask}</dd></div>
                <div><dt className="text-ink-3">Time</dt><dd className="mt-1 text-[12px]">{quote.quote.time}</dd></div>
              </dl>
            )}
            {!connected && <Notice tone="warn">No verified terminal quote is available. This page never substitutes mock prices.</Notice>}
          </Card>
        </div>
      )}
    </>
  );
}
