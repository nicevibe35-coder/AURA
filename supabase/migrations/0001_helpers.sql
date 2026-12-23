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
