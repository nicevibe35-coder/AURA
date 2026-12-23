"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, public status: number, public issues: { field: string; message: string }[] = []) {
    super(message);
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabase();
  if (!supabase) return {}; // demo mode: the API assigns a fixed demo user
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

export async function api<T>(path: string, options: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = await authHeaders();
  let body: BodyInit | undefined;
  if (options.json !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(options.json); }
  if (options.form) body = options.form;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: options.method ?? "GET", headers, body });
  } catch {
    throw new ApiError("Cannot reach the AURA API. Is it running?", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.message ?? `Request failed (${res.status})`, res.status, data?.issues ?? []);
  return data as T;
}

export function describeError(e: unknown) {
  if (e instanceof ApiError) return e.issues.length ? `${e.message} ${e.issues.map((i) => `${i.field}: ${i.message}`).join("; ")}` : e.message;
  return "Something went wrong.";
}

export type ApiStatus = "checking" | "online" | "offline";

export function useApiStatus(): { status: ApiStatus; recheck: () => void } {
  const [status, setStatus] = useState<ApiStatus>("checking");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fetch(`${API_URL}/health`).then((r) => (r.ok ? "online" : "offline") as ApiStatus).catch(() => "offline" as ApiStatus).then((s) => { if (live) setStatus(s); });
    return () => { live = false; };
  }, [tick]);
  const recheck = useCallback(() => { setStatus("checking"); setTick((t) => t + 1); }, []);
  return { status, recheck };
}

/** Loads a list from the API and lets the page reload it after a change. */
export function useApiList<T>(path: string, enabled = true) {
  const [data, setData] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api<T[]>(path).then((d) => { if (live) { setData(d); setError(""); } }).catch((e) => { if (live) setError(describeError(e)); });
    return () => { live = false; };
  }, [path, enabled, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

// ---- response types (only the fields the screens use) ----
export type Dataset = { symbol: string; timeframe: string; source: string; rows: number; start: string; end: string; source_timezone: string; quality: { rows_rejected: number; unexpected_gaps: number; missing_bars: number; duplicates_removed: number; warnings: string[]; rejected_reasons: Record<string, number> } };
export type ApiStrategy = { id: string; name: string; market: string; version: number; config: Record<string, unknown> };
export type EngineTrade = { id: number; direction: "long" | "short"; entry_time: string; exit_time: string; entry_price: number; exit_price: number; stop: number; take_profit: number; lots: number; exit_reason: string; pnl: number; r_multiple: number; balance_after: number };
export type EngineMetrics = { total_trades: number; wins: number; losses: number; win_rate_pct: number; net_pnl: number; profit_factor: number | null; expectancy_r: number; max_drawdown_pct: number; max_consecutive_losses: number; return_pct: number; final_balance: number; initial_balance: number; skipped_reasons: Record<string, number>; exit_reasons: Record<string, number>; monthly: { month: string; trades: number; pnl: number }[] };
export type EngineResult = { symbol: string; exec_timeframe: string; data_start: string; data_end: string; candle_count: number; costs: { spread: number; slippage: number; commission_per_lot: number }; metrics: EngineMetrics; trades: EngineTrade[]; equity_curve: { time: string; balance: number }[]; limitations: string[]; strategy_counts: Record<string, number> };
export type ApiBacktest = { id: string; status: "completed" | "failed"; error: string | null; strategy_name: string; strategy_version: number; created_at: string; result: EngineResult | null };
export type OptRow = { params: Record<string, number | boolean>; score: number | null; train: Record<string, number | null>; test?: Record<string, number | null> };
export type ApiOptimisation = { id: string; result: { objective: string; train_period: string[]; test_period: string[]; combinations_tried: number; combinations_skipped: number; eligible: number; top: OptRow[]; warnings: string[]; note: string } };
export type PaperAccount = { id: string; name: string; strategy_name: string; balance: number; initial_balance: number; cursor: string | null; trade_count?: number; trades: EngineTrade[]; runs: { at: string; new_trades: number; skipped_signals: number; unfinished_trade_waiting: boolean }[]; mode: "replay"; live_orders: false };
