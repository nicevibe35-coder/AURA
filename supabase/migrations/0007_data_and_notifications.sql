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
