"use client";

import { PaperPanel } from "@/components/engine/PaperPanel";
import { EngineOrSample } from "@/components/engine/EngineOrSample";

import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Input, Segmented, Select } from "@/components/ui/Form";
import { Button, Card, Delta, MetricCard, Notice, PageHeader, SectionTitle, StatusBadge } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { dateTime, money, num, pct, signedMoney } from "@/lib/format";
import { useMockLoading } from "@/lib/hooks";
import { PAPER_START_BALANCE, markets, marketBySymbol, type Order, type Position } from "@/lib/mock";
import { positionPnl, useStore } from "@/lib/store";

const LEVERAGE = 100;

type Ticket = { symbol: string; side: "Buy" | "Sell"; type: "Market" | "Limit"; size: string; price: string; stopLoss: string; takeProfit: string };

function PaperTradingPageSample() {
  const loading = useMockLoading();
  const toast = useToast();
  const { positions, orders, placeOrder, closePosition, cancelOrder, limits } = useStore();
  const [ticket, setTicket] = useState<Ticket>({ symbol: "XAUUSD", side: "Buy", type: "Market", size: "0.1", price: "", stopLoss: "", takeProfit: "" });
  const [submitted, setSubmitted] = useState(false);

  const open = positions.filter((p) => p.status === "Open");
  const closed = positions.filter((p) => p.status === "Closed");
  const market = marketBySymbol(ticket.symbol)!;

  const account = useMemo(() => {
    const realised = closed.reduce((s, p) => s + (p.realisedPnl ?? 0), 0);
    const unrealised = open.reduce((s, p) => s + positionPnl(p, marketBySymbol(p.symbol)?.last ?? p.entry), 0);
    const margin = open.reduce((s, p) => s + (p.size * p.entry * (marketBySymbol(p.symbol)?.contract ?? 1)) / LEVERAGE, 0);
    const balance = PAPER_START_BALANCE + realised;
    const wins = closed.filter((p) => (p.realisedPnl ?? 0) > 0).length;
    return { realised, unrealised, margin, balance, equity: balance + unrealised, wins };
  }, [open, closed]);

  // Ticket validation
  const entryPrice = ticket.type === "Market" ? market.last : Number(ticket.price);
  const size = Number(ticket.size);
  const sl = Number(ticket.stopLoss);
  const tp = ticket.takeProfit === "" ? null : Number(ticket.takeProfit);
  const buy = ticket.side === "Buy";
  const errors: Partial<Record<"size" | "price" | "stopLoss" | "takeProfit", string>> = {};
  if (!(size > 0 && size <= 10)) errors.size = "Size must be above 0 and at most 10 lots.";
  if (ticket.type === "Limit" && !(entryPrice > 0)) errors.price = "Enter a limit price.";
  if (!(sl > 0)) errors.stopLoss = "A stop loss is required.";
  else if (entryPrice > 0 && (buy ? sl >= entryPrice : sl <= entryPrice)) errors.stopLoss = buy ? "For a buy, the stop must be below the entry price." : "For a sell, the stop must be above the entry price.";
  if (tp !== null && entryPrice > 0 && (buy ? tp <= entryPrice : tp >= entryPrice)) errors.takeProfit = buy ? "For a buy, the target must be above the entry price." : "For a sell, the target must be below the entry price.";
  const valid = Object.keys(errors).length === 0;
  const set = <K extends keyof Ticket>(k: K, v: Ticket[K]) => setTicket((t) => ({ ...t, [k]: v }));

  function submit() {
    setSubmitted(true);
    if (!valid) return;
    if (ticket.type === "Market" && open.length >= limits.maxPositions) {
      toast(`Risk limit: ${limits.maxPositions} open positions already. Close one or raise the limit on the Risk page.`, "error");
      return;
    }
    placeOrder({ symbol: ticket.symbol, side: ticket.side, type: ticket.type, size, price: ticket.type === "Limit" ? entryPrice : null, stopLoss: sl, takeProfit: tp });
    toast(ticket.type === "Market" ? `Simulated ${ticket.side.toLowerCase()} filled at the sample price` : "Simulated limit order is pending");
    setSubmitted(false);
    setTicket((t) => ({ ...t, price: "", stopLoss: "", takeProfit: "" }));
  }

  if (loading) return (<><PageHeader title="Paper Trading" description="Simulated account." /><PageSkeleton cards={4} /></>);

  const show = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  const openColumns: Column<Position>[] = [
    { key: "symbol", header: "Instrument", sortValue: (p) => p.symbol, cell: (p) => <span className="font-medium">{p.symbol}</span> },
    { key: "side", header: "Side", sortValue: (p) => p.side, cell: (p) => p.side },
    { key: "size", header: "Size", align: "right", sortValue: (p) => p.size, cell: (p) => <span className="num">{p.size}</span> },
    { key: "entry", header: "Entry", align: "right", cell: (p) => <span className="num">{num(p.entry, marketBySymbol(p.symbol)?.decimals ?? 2)}</span> },
    { key: "sl", header: "Stop", align: "right", cell: (p) => <span className="num text-ink-2">{num(p.stopLoss, marketBySymbol(p.symbol)?.decimals ?? 2)}</span> },
    { key: "pnl", header: "Unrealised", align: "right", sortValue: (p) => positionPnl(p, marketBySymbol(p.symbol)?.last ?? p.entry), cell: (p) => { const v = positionPnl(p, marketBySymbol(p.symbol)?.last ?? p.entry); return <Delta value={v} text={money(Math.abs(v))} />; } },
    { key: "act", header: "", align: "right", cell: (p) => <Button className="h-7 px-3 text-xs" onClick={() => { closePosition(p.id); toast("Position closed at a sample price", "info"); }}>Close</Button> },
  ];

  const orderColumns: Column<Order>[] = [
    { key: "time", header: "Placed", sortValue: (o) => o.createdAt, cell: (o) => <span className="num text-ink-2">{dateTime(o.createdAt)}</span> },
    { key: "symbol", header: "Instrument", sortValue: (o) => o.symbol, cell: (o) => <span className="font-medium">{o.symbol}</span> },
    { key: "side", header: "Side", cell: (o) => `${o.side} ${o.type}` },
    { key: "size", header: "Size", align: "right", cell: (o) => <span className="num">{o.size}</span> },
    { key: "price", header: "Price", align: "right", cell: (o) => <span className="num">{num(o.price, marketBySymbol(o.symbol)?.decimals ?? 2)}</span> },
    { key: "status", header: "Status", sortValue: (o) => o.status, cell: (o) => <StatusBadge status={o.status} /> },
    { key: "act", header: "", align: "right", cell: (o) => (o.status === "Pending" ? <Button className="h-7 px-3 text-xs" onClick={() => { cancelOrder(o.id); toast("Order cancelled", "info"); }}>Cancel</Button> : null) },
  ];

  const closedColumns: Column<Position>[] = [
    { key: "closed", header: "Closed", sortValue: (p) => p.closedAt ?? "", cell: (p) => <span className="num text-ink-2">{dateTime(p.closedAt ?? "")}</span> },
    { key: "symbol", header: "Instrument", cell: (p) => <span className="font-medium">{p.symbol}</span> },
    { key: "side", header: "Side", cell: (p) => p.side },
    { key: "size", header: "Size", align: "right", cell: (p) => <span className="num">{p.size}</span> },
    { key: "pnl", header: "Realised P&L", align: "right", sortValue: (p) => p.realisedPnl ?? 0, cell: (p) => <Delta value={p.realisedPnl ?? 0} text={money(Math.abs(p.realisedPnl ?? 0))} /> },
  ];

  return (
    <>
      <PageHeader title="Paper Trading" description="A simulated account. Orders here change in-browser mock state only." />
      <Notice tone="info"><strong>Nothing is sent to a broker.</strong> Prices are sample values, not live quotes. Closing a position uses a sample price near the last value.</Notice>

      <section className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <MetricCard label="Simulated equity" value={money(account.equity)} hint={`Balance ${money(account.balance)}`} />
        <MetricCard label="Open P&L" value={signedMoney(account.unrealised)} tone={account.unrealised >= 0 ? "gain" : "loss"} hint={`${open.length} open`} />
        <MetricCard label="Realised P&L" value={signedMoney(account.realised)} tone={account.realised >= 0 ? "gain" : "loss"} hint={`${closed.length} closed`} />
        <MetricCard label="Margin used" value={money(account.margin)} hint={`1:${LEVERAGE} simulated leverage`} />
        <MetricCard label="Closed win rate" value={closed.length ? pct((account.wins / closed.length) * 100, 0) : "n/a"} hint="Paper trades only" />
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-[340px_1fr]">
        <Card className="h-fit">
          <SectionTitle title="Order ticket" />
          <div className="space-y-4">
            <Select label="Instrument" value={ticket.symbol} onChange={(e) => set("symbol", e.target.value)} options={markets.map((m) => ({ value: m.symbol, label: `${m.symbol} · ${num(m.last, m.decimals)}` }))} />
            <div className="flex flex-wrap gap-3">
              <Segmented label="Side" value={ticket.side} onChange={(v) => set("side", v)} options={[{ value: "Buy", label: "Buy" }, { value: "Sell", label: "Sell" }]} />
              <Segmented label="Order type" value={ticket.type} onChange={(v) => set("type", v)} options={[{ value: "Market", label: "Market" }, { value: "Limit", label: "Limit" }]} />
            </div>
            <Input label="Size (lots)" type="number" step="0.01" value={ticket.size} onChange={(e) => set("size", e.target.value)} error={show("size")} />
            {ticket.type === "Limit" && <Input label="Limit price" type="number" step="any" value={ticket.price} onChange={(e) => set("price", e.target.value)} error={show("price")} />}
            <div className="grid grid-cols-2 gap-3">
              <Input label="Stop loss" type="number" step="any" value={ticket.stopLoss} onChange={(e) => set("stopLoss", e.target.value)} error={show("stopLoss")} />
              <Input label="Take profit" type="number" step="any" value={ticket.takeProfit} onChange={(e) => set("takeProfit", e.target.value)} error={show("takeProfit")} hint="Optional" />
            </div>
            <Button variant="primary" className="w-full" onClick={submit}>{ticket.side} {ticket.symbol} (simulated)</Button>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card><SectionTitle title="Open positions" /><DataTable columns={openColumns} rows={open} rowKey={(p) => p.id} pageSize={6} emptyTitle="No open positions" emptyHint="Place a market order to open one." compact /></Card>
          <Card><SectionTitle title="Orders" /><DataTable columns={orderColumns} rows={orders} rowKey={(o) => o.id} pageSize={6} initialSort={{ key: "time", dir: "desc" }} emptyTitle="No orders yet" compact /></Card>
          <Card><SectionTitle title="Closed positions" /><DataTable columns={closedColumns} rows={closed} rowKey={(p) => p.id} pageSize={6} emptyTitle="Nothing closed yet" emptyHint="Close an open position to see realised P&L." compact /></Card>
        </div>
      </div>
    </>
  );
}

export default function PaperTradingPage() {
  return <EngineOrSample title="Paper Trading" description="Replay paper trading on stored candles. No live feed, no broker, no real orders." engine={<PaperPanel />} sample={<PaperTradingPageSample />} />;
}
