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
