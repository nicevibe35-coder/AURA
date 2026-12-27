-- AURA complete setup generated from supabase/migrations

-- ===== 0001_helpers.sql =====
-- AURA migration 0001: shared helpers.
-- Run migrations in numeric order. Each file is safe to read on its own.

-- Keeps updated_at current on every UPDATE. Attach it with a trigger per table.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ===== 0002_profiles_preferences.sql =====
-- AURA migration 0002: user profiles, preferences and risk limits.
-- One row per Supabase auth user. Created automatically at sign-up (see trigger below).

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null default 'Trader' check (char_length(display_name) between 2 and 60),
  time_zone     text not null default 'UTC',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.user_preferences (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  currency            text not null default 'USD' check (currency in ('USD', 'EUR', 'GBP')),
  date_format         text not null default 'YYYY-MM-DD' check (date_format in ('YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY')),
  number_format       text not null default '1,234.56' check (number_format in ('1,234.56', '1.234,56')),
  default_balance     numeric(18, 2) not null default 10000 check (default_balance >= 100),
  theme               text not null default 'light' check (theme in ('light', 'dark', 'system')),
  density             text not null default 'comfortable' check (density in ('comfortable', 'compact')),
  -- Risk limits used by paper trading and displayed on the Risk page.
  max_risk_pct        numeric(5, 2) not null default 1    check (max_risk_pct between 0.1 and 5),
  max_daily_loss_pct  numeric(5, 2) not null default 3    check (max_daily_loss_pct between 0.5 and 20),
  max_positions       integer       not null default 3    check (max_positions between 1 and 20),
  max_single_risk_pct numeric(5, 2) not null default 2    check (max_single_risk_pct between 0.1 and 10),
  updated_at          timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();


-- ===== 0003_strategies.sql =====
-- AURA migration 0003: strategies and their parameters.
-- "unique (id, user_id)" lets child tables use a composite foreign key, so a child row can
-- never point at another user's parent row, even if application code has a bug.

create table public.strategies (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 3 and 60),
  kind        text not null default 'xauusd_structure',   -- which engine implementation runs it
  status      text not null default 'draft' check (status in ('draft', 'active')),
  markets     text[] not null check (cardinality(markets) >= 1),
  htf         text not null check (htf in ('1H', '4H')),
  exec_tf     text not null check (exec_tf in ('5M', '15M')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);
create index strategies_user_updated_idx on public.strategies (user_id, updated_at desc);

-- Flexible key/value parameters (risk %, reward ratio, which concepts are on, hold limit...).
-- The API validates the keys and ranges with Pydantic before they reach this table.
create table public.strategy_parameters (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  strategy_id  uuid not null,
  key          text not null check (char_length(key) between 1 and 60),
  value        jsonb not null,
  foreign key (strategy_id, user_id) references public.strategies (id, user_id) on delete cascade,
  unique (strategy_id, key)
);
create index strategy_parameters_strategy_idx on public.strategy_parameters (strategy_id);

create trigger strategies_updated_at before update on public.strategies
  for each row execute function public.set_updated_at();


-- ===== 0004_backtests.sql =====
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


-- ===== 0005_paper_trading.sql =====
-- AURA migration 0005: paper (simulated) trading. Completely separate from backtests.
-- Nothing here is connected to a broker. Balances are simulated.

create table public.paper_accounts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 1 and 60),
  starting_balance  numeric(18, 2) not null default 10000 check (starting_balance >= 100),
  currency          text not null default 'USD' check (currency in ('USD', 'EUR', 'GBP')),
  created_at        timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table public.paper_orders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  account_id  uuid not null,
  symbol      text not null,
  side        text not null check (side in ('buy', 'sell')),
  order_type  text not null check (order_type in ('market', 'limit')),
  size        numeric(18, 4) not null check (size > 0),
  price       numeric(18, 8) not null check (price > 0),
  stop_loss   numeric(18, 8) not null check (stop_loss > 0),
  take_profit numeric(18, 8) check (take_profit is null or take_profit > 0),
  status      text not null default 'pending' check (status in ('pending', 'filled', 'cancelled')),
  created_at  timestamptz not null default now(),
  foreign key (account_id, user_id) references public.paper_accounts (id, user_id) on delete cascade
);
create index paper_orders_account_idx on public.paper_orders (account_id, created_at desc);

create table public.paper_positions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  account_id    uuid not null,
  symbol        text not null,
  side          text not null check (side in ('buy', 'sell')),
  size          numeric(18, 4) not null check (size > 0),
  entry_price   numeric(18, 8) not null check (entry_price > 0),
  stop_loss     numeric(18, 8) not null check (stop_loss > 0),
  take_profit   numeric(18, 8) check (take_profit is null or take_profit > 0),
  status        text not null default 'open' check (status in ('open', 'closed')),
  opened_at     timestamptz not null default now(),
  closed_at     timestamptz,
  exit_price    numeric(18, 8),
  realised_pnl  numeric(18, 2),
  -- A closed position must carry its exit details, an open one must not.
  check ((status = 'open' and closed_at is null and exit_price is null and realised_pnl is null)
      or (status = 'closed' and closed_at is not null and exit_price is not null and realised_pnl is not null)),
  foreign key (account_id, user_id) references public.paper_accounts (id, user_id) on delete cascade
);
create index paper_positions_account_status_idx on public.paper_positions (account_id, status);


-- ===== 0006_watchlists.sql =====
-- AURA migration 0006: watchlists.

create table public.watchlists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table public.watchlist_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  watchlist_id  uuid not null,
  symbol        text not null check (symbol ~ '^[A-Z0-9._-]{2,20}$'),
  added_at      timestamptz not null default now(),
  foreign key (watchlist_id, user_id) references public.watchlists (id, user_id) on delete cascade,
  unique (watchlist_id, symbol)
);
create index watchlist_items_list_idx on public.watchlist_items (watchlist_id);


-- ===== 0007_data_and_notifications.sql =====
-- AURA migration 0007: market data metadata, data source settings and notifications.
-- Only METADATA about datasets is stored here. The candles themselves stay in local Parquet files.

create table public.market_datasets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  symbol           text not null,
  timeframe        text not null,
  source           text not null,                 -- e.g. "csv-upload", a provider name
  timezone         text not null default 'UTC',
  start_at         timestamptz not null,
  end_at           timestamptz not null,
  row_count        integer not null check (row_count >= 0),
  gap_count        integer not null default 0 check (gap_count >= 0),
  duplicate_count  integer not null default 0 check (duplicate_count >= 0),
  file_name        text not null,                 -- relative name inside the local data folder
  created_at       timestamptz not null default now(),
  check (end_at >= start_at),
  unique (user_id, symbol, timeframe, source)
);
create index market_datasets_user_idx on public.market_datasets (user_id, symbol, timeframe);

-- Non-secret settings only. API keys belong in environment variables, never in the database.
create table public.market_data_sources (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  provider    text not null check (char_length(provider) between 1 and 40),
  label       text not null check (char_length(label) between 1 and 60),
  enabled     boolean not null default true,
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, label),
  constraint settings_hold_no_secrets check (not (settings ?| array['api_key', 'apikey', 'secret', 'password', 'token']))
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('backtest', 'data', 'risk', 'system')),
  message     text not null check (char_length(message) between 1 and 300),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create trigger market_data_sources_updated_at before update on public.market_data_sources
  for each row execute function public.set_updated_at();


-- ===== 0008_new_user_setup.sql =====
-- AURA migration 0008: when someone signs up, create their profile, preferences,
-- a default paper account and a default watchlist automatically.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer           -- runs with the owner's rights so it can write before the user has any policy access
set search_path = ''       -- prevents search-path hijacking in a security definer function
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Trader')
  );
  insert into public.user_preferences (user_id) values (new.id);
  insert into public.paper_accounts (user_id, name) values (new.id, 'Default paper account');
  insert into public.watchlists (user_id, name) values (new.id, 'Main watchlist');
  return new;
end;
$$;

-- Nobody should call this directly. It exists only to be fired by the trigger.
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ===== 0009_row_level_security.sql =====
-- AURA migration 0009: Row Level Security.
--
-- Rule: a signed-in user can only see and change rows where the owner column equals their own id.
-- "auth.uid()" is the id from the verified Supabase session token. It cannot be faked by the client.
-- Wrapping it in (select ...) lets Postgres evaluate it once per query instead of once per row.
--
-- Anonymous (not signed in) visitors get no access to any table.
-- The service-role key bypasses RLS by design. It must only ever be used on the server.

-- 1. Turn RLS on for every table.
alter table public.profiles             enable row level security;
alter table public.user_preferences     enable row level security;
alter table public.strategies           enable row level security;
alter table public.strategy_parameters  enable row level security;
alter table public.backtest_runs        enable row level security;
alter table public.backtest_summaries   enable row level security;
alter table public.trade_records        enable row level security;
alter table public.paper_accounts       enable row level security;
alter table public.paper_orders         enable row level security;
alter table public.paper_positions      enable row level security;
alter table public.watchlists           enable row level security;
alter table public.watchlist_items      enable row level security;
alter table public.market_datasets      enable row level security;
alter table public.market_data_sources  enable row level security;
alter table public.notifications        enable row level security;

-- 2. Privileges. Start from nothing, then grant only what each table needs.
revoke all on all tables in schema public from anon, authenticated;

-- profiles and preferences are created by the sign-up trigger, so users may only read and edit them.
grant select, update on public.profiles, public.user_preferences to authenticated;
-- every other table: the owner may read, create, edit and delete their own rows.
grant select, insert, update, delete on
  public.strategies, public.strategy_parameters,
  public.backtest_runs, public.backtest_summaries, public.trade_records,
  public.paper_accounts, public.paper_orders, public.paper_positions,
  public.watchlists, public.watchlist_items,
  public.market_datasets, public.market_data_sources, public.notifications
to authenticated;

-- 3. Policies.
-- profiles is keyed by "id" (the user's own id). Everything else carries a "user_id" column.
create policy "profiles: owner can read"   on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: owner can update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "user_preferences: owner can read"   on public.user_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "user_preferences: owner can update" on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- "using" filters which existing rows are visible or editable.
-- "with check" blocks writing a row that would belong to someone else (including changing user_id).
create policy "strategies: owner only"          on public.strategies          for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "strategy_parameters: owner only" on public.strategy_parameters for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "backtest_runs: owner only"       on public.backtest_runs       for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "backtest_summaries: owner only"  on public.backtest_summaries  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "trade_records: owner only"       on public.trade_records       for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "paper_accounts: owner only"      on public.paper_accounts      for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "paper_orders: owner only"        on public.paper_orders        for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "paper_positions: owner only"     on public.paper_positions     for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "watchlists: owner only"          on public.watchlists          for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "watchlist_items: owner only"     on public.watchlist_items     for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "market_datasets: owner only"     on public.market_datasets     for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "market_data_sources: owner only" on public.market_data_sources for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: owner only"       on public.notifications       for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ===== 0010_ai_conversations.sql =====
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  report_type text not null,
  messages jsonb not null default '[]'::jsonb,
  response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversations_user_created_idx on public.ai_conversations (user_id, created_at desc);
alter table public.ai_conversations enable row level security;
revoke all on public.ai_conversations from anon, authenticated;
grant select, insert, update, delete on public.ai_conversations to authenticated;
create policy "ai_conversations: owner only" on public.ai_conversations
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

