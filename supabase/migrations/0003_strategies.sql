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
