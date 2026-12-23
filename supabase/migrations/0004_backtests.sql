-- AURA migration 0004: backtest runs, summaries and trade records.
-- Candles are NOT stored here. They live in local Parquet files queried with DuckDB.
-- This database keeps only configuration, summary statistics and the simulated trades.

create table public.backtest_runs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  strategy_id       uuid,
  name              text not null check (char_length(name) between 1 and 120),
  market            text not null,
  timeframe         text not null,
  date_from         date not null,
  date_to           date not null,
  starting_balance  numeric(18, 2) not null check (starting_balance >= 100),
  risk_pct          numeric(5, 2)  not null check (risk_pct between 0.1 and 5),
  config            jsonb not null default '{}'::jsonb,   -- full parameter snapshot used for the run
  data_source       text,                                  -- where the candles came from
  status            text not null default 'queued' check (status in ('queued', 'running', 'complete', 'failed', 'cancelled')),
  error_message     text,
  created_at        timestamptz not null default now(),
  started_at        timestamptz,
  finished_at       timestamptz,
  check (date_to > date_from),
  unique (id, user_id),
  -- Keep the run if its strategy is deleted: only the strategy_id column is cleared.
  foreign key (strategy_id, user_id) references public.strategies (id, user_id) on delete set null (strategy_id)
);
create index backtest_runs_user_created_idx on public.backtest_runs (user_id, created_at desc);

create table public.backtest_summaries (
  run_id               uuid primary key,
  user_id              uuid not null references auth.users (id) on delete cascade,
  total_trades         integer not null check (total_trades >= 0),
  wins                 integer not null check (wins >= 0),
  losses               integer not null check (losses >= 0),
  win_rate             numeric(6, 2) not null,
  net_pnl              numeric(18, 2) not null,
  return_pct           numeric(10, 2) not null,
  profit_factor        numeric(10, 3),                      -- null when there are no losing trades
  avg_win              numeric(18, 2) not null,
  avg_loss             numeric(18, 2) not null,
  expectancy_r         numeric(10, 3) not null,
  max_drawdown_pct     numeric(8, 2) not null,
  max_consecutive_wins   integer not null,
  max_consecutive_losses integer not null,
  avg_planned_rr       numeric(8, 2),
  monthly              jsonb not null default '[]'::jsonb,  -- [{month, pnl, trades}]
  equity_curve         jsonb not null default '[]'::jsonb,  -- downsampled to a few hundred points
  limitations          text[] not null default '{}',        -- plain-language modelling caveats
  created_at           timestamptz not null default now(),
  foreign key (run_id, user_id) references public.backtest_runs (id, user_id) on delete cascade,
  check (wins + losses <= total_trades)
);

create table public.trade_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  run_id        uuid not null,
  trade_no      integer not null check (trade_no >= 1),
  market        text not null,
  direction     text not null check (direction in ('long', 'short')),
  opened_at     timestamptz not null,
  closed_at     timestamptz not null,
  entry_price   numeric(18, 8) not null,
  exit_price    numeric(18, 8) not null,
  stop_price    numeric(18, 8) not null,
  target_price  numeric(18, 8) not null,
  size          numeric(18, 4) not null check (size > 0),
  risk_amount   numeric(18, 2) not null check (risk_amount >= 0),
  costs         numeric(18, 2) not null default 0 check (costs >= 0),   -- spread + commission + slippage
  net_pnl       numeric(18, 2) not null,
  r_multiple    numeric(10, 3) not null,
  exit_reason   text not null check (exit_reason in ('stop', 'target', 'time', 'end_of_data')),
  session       text check (session in ('Asia', 'London', 'New York')),
  signal_reason text,                                                    -- why the signal was accepted
  check (closed_at >= opened_at),
  foreign key (run_id, user_id) references public.backtest_runs (id, user_id) on delete cascade,
  unique (run_id, trade_no)
);
create index trade_records_run_idx on public.trade_records (run_id, closed_at);
create index trade_records_user_closed_idx on public.trade_records (user_id, closed_at desc);
