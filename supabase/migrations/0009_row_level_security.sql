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
