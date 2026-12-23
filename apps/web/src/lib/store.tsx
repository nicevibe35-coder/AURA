"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AS_OF,
  PAPER_START_BALANCE,
  marketBySymbol,
  samplePriceNear,
  seedBacktests,
  seedOrders,
  seedPositions,
  seedRiskLimits,
  seedStrategies,
  type Backtest,
  type Order,
  type Position,
  type RiskLimits,
  type Strategy,
  type Trade,
} from "@/lib/mock";

// In-memory mock state shared by every page. Nothing is saved to a server or database.
// Reloading the page resets it (theme and display preferences are saved separately).

export type Profile = { displayName: string; email: string; timeZone: string };
export type Preferences = { currency: string; numberFormat: string; dateFormat: string; defaultBalance: number };

export type OrderInput = { symbol: string; side: "Buy" | "Sell"; type: "Market" | "Limit"; size: number; price: number | null; stopLoss: number; takeProfit: number | null };

type Store = {
  watchlist: string[];
  toggleWatch: (symbol: string) => boolean; // returns true when the symbol is now watched
  strategies: Strategy[];
  saveStrategy: (s: Omit<Strategy, "id" | "editedAt"> & { id?: string }) => Strategy;
  duplicateStrategy: (id: string) => void;
  deleteStrategy: (id: string) => void;
  backtests: Backtest[];
  addBacktest: (b: Backtest) => void;
  allTrades: Trade[];
  positions: Position[];
  orders: Order[];
  placeOrder: (input: OrderInput) => void;
  closePosition: (id: string) => void;
  cancelOrder: (id: string) => void;
  limits: RiskLimits;
  setLimits: (l: RiskLimits) => void;
  profile: Profile;
  setProfile: (p: Profile) => void;
  preferences: Preferences;
  setPreferences: (p: Preferences) => void;
  journal: Record<string, string>;
  setJournalNote: (tradeId: string, note: string) => void;
};

const StoreContext = createContext<Store | null>(null);

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

const today = () => new Date().toISOString().slice(0, 10);

export function positionPnl(p: Position, exitPrice: number) {
  const market = marketBySymbol(p.symbol);
  if (!market) return 0;
  const direction = p.side === "Buy" ? 1 : -1;
  return Math.round((exitPrice - p.entry) * direction * p.size * market.contract * 100) / 100;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [watchlist, setWatchlist] = useState<string[]>(["XAUUSD", "EURUSD", "NAS100", "BTCUSD"]);
  const [strategies, setStrategies] = useState<Strategy[]>(seedStrategies);
  const [backtests, setBacktests] = useState<Backtest[]>(seedBacktests);
  const [positions, setPositions] = useState<Position[]>(seedPositions);
  const [orders, setOrders] = useState<Order[]>(seedOrders);
  const [limits, setLimits] = useState<RiskLimits>(seedRiskLimits);
  const [profile, setProfile] = useState<Profile>({ displayName: "Demo Trader", email: "demo@aura.local", timeZone: "UTC" });
  const [preferences, setPreferences] = useState<Preferences>({ currency: "USD", numberFormat: "1,234.56", dateFormat: "YYYY-MM-DD", defaultBalance: 10000 });
  const [journal, setJournal] = useState<Record<string, string>>({});
  const counter = useRef(100);
  const nextId = (prefix: string) => `${prefix}${++counter.current}`;

  const toggleWatch = useCallback(
    (symbol: string) => {
      const watched = watchlist.includes(symbol);
      setWatchlist((list) => (watched ? list.filter((s) => s !== symbol) : [...list, symbol]));
      return !watched;
    },
    [watchlist],
  );

  const saveStrategy: Store["saveStrategy"] = (input) => {
    const saved: Strategy = { ...input, id: input.id ?? nextId("s"), editedAt: today() };
    setStrategies((list) => (input.id ? list.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...list]));
    return saved;
  };

  const duplicateStrategy = (id: string) => {
    const source = strategies.find((s) => s.id === id);
    if (!source) return;
    const names = new Set(strategies.map((s) => s.name));
    let n = 2;
    while (names.has(`${source.name} (${n})`)) n++;
    setStrategies((list) => [{ ...source, id: nextId("s"), name: `${source.name} (${n})`, status: "Draft", editedAt: today() }, ...list]);
  };

  const deleteStrategy = (id: string) => setStrategies((list) => list.filter((s) => s.id !== id));
  const addBacktest = (b: Backtest) => setBacktests((list) => [b, ...list]);

  const placeOrder = (input: OrderInput) => {
    const market = marketBySymbol(input.symbol);
    if (!market) return;
    const now = new Date().toISOString();
    const isMarket = input.type === "Market";
    const price = isMarket ? market.last : (input.price ?? market.last);
    const orderId = nextId("o");
    setOrders((list) => [{ id: orderId, symbol: input.symbol, side: input.side, type: input.type, size: input.size, price, status: isMarket ? "Filled" : "Pending", createdAt: now }, ...list]);
    if (isMarket) {
      setPositions((list) => [{ id: nextId("p"), symbol: input.symbol, side: input.side, size: input.size, entry: price, stopLoss: input.stopLoss, takeProfit: input.takeProfit, openedAt: now, status: "Open" }, ...list]);
    }
  };

  const closePosition = (id: string) => {
    setPositions((list) =>
      list.map((p) => {
        if (p.id !== id || p.status !== "Open") return p;
        const exit = samplePriceNear(p.symbol, p.id);
        return { ...p, status: "Closed", exit, closedAt: new Date().toISOString(), realisedPnl: positionPnl(p, exit) };
      }),
    );
  };

  const cancelOrder = (id: string) => setOrders((list) => list.map((o) => (o.id === id && o.status === "Pending" ? { ...o, status: "Cancelled" } : o)));
  const setJournalNote = (tradeId: string, note: string) => setJournal((j) => ({ ...j, [tradeId]: note }));

  const allTrades = useMemo(
    () => backtests.flatMap((b) => b.trades).filter((t) => t.closedAt.slice(0, 10) <= AS_OF).sort((a, b) => a.closedAt.localeCompare(b.closedAt)),
    [backtests],
  );

  const value: Store = {
    watchlist, toggleWatch, strategies, saveStrategy, duplicateStrategy, deleteStrategy,
    backtests, addBacktest, allTrades, positions, orders, placeOrder, closePosition, cancelOrder,
    limits, setLimits, profile, setProfile, preferences, setPreferences, journal, setJournalNote,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export { PAPER_START_BALANCE };
