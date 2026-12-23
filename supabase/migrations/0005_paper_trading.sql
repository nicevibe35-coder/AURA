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
