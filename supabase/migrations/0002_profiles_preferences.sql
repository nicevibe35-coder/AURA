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
