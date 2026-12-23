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
