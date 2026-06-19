-- Household feature: shared collaborative money management
-- Users can belong to multiple households, each with its own dashboard/settings
-- Wallets remain user-owned but can be linked to households

-- ============================================================
-- New tables
-- ============================================================

-- Household entity
create table if not exists public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  invite_code text unique not null default substr(md5(random()::text), 1, 8),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Membership junction (users can belong to multiple households)
create table if not exists public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Wallet linking (wallets stay on user, this links them to households)
create table if not exists public.household_wallets (
  household_id uuid not null references public.households (id) on delete cascade,
  wallet_id    uuid not null references public.wallets (id) on delete cascade,
  primary key (household_id, wallet_id)
);

-- Indexes for RLS performance
create index if not exists household_members_user_id_idx on public.household_members (user_id, household_id);
create index if not exists household_wallets_wallet_id_idx on public.household_wallets (wallet_id);

-- ============================================================
-- Add household_id to existing tables
-- ============================================================

-- Envelopes
alter table public.envelopes add column if not exists household_id uuid references public.households (id) on delete cascade;
create index if not exists envelopes_household_id_idx on public.envelopes (household_id);

-- Transactions
alter table public.transactions add column if not exists household_id uuid references public.households (id) on delete cascade;
create index if not exists transactions_household_id_idx on public.transactions (household_id);

-- Receipts
alter table public.receipts add column if not exists household_id uuid references public.households (id) on delete cascade;
create index if not exists receipts_household_id_idx on public.receipts (household_id);

-- Assets
alter table public.assets add column if not exists household_id uuid references public.households (id) on delete cascade;
create index if not exists assets_household_id_idx on public.assets (household_id);

-- ============================================================
-- updated_at trigger for households
-- ============================================================

drop trigger if exists households_set_updated_at on public.households;
create trigger households_set_updated_at before update on public.households
  for each row execute function public.set_updated_at();

-- ============================================================
-- Migrate existing data: create personal households
-- ============================================================

create or replace function public._migrate_existing_households()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_rec record;
  hh_id uuid;
begin
  for user_rec in select id from auth.users loop
    insert into public.households (name, created_by)
    values ('Personal', user_rec.id)
    returning id into hh_id;

    insert into public.household_members (household_id, user_id)
    values (hh_id, user_rec.id)
    on conflict do nothing;

    update public.envelopes set household_id = hh_id where user_id = user_rec.id and household_id is null;
    update public.transactions set household_id = hh_id where user_id = user_rec.id and household_id is null;
    update public.receipts set household_id = hh_id where user_id = user_rec.id and household_id is null;
    update public.assets set household_id = hh_id where user_id = user_rec.id and household_id is null;
  end loop;
end;
$$;

select public._migrate_existing_households();
drop function public._migrate_existing_households();

alter table public.envelopes alter column household_id set not null;
alter table public.transactions alter column household_id set not null;
alter table public.receipts alter column household_id set not null;
alter table public.assets alter column household_id set not null;

-- ============================================================
-- Auto-create "Personal" household on signup
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hh_id uuid;
begin
  -- Create profile
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email))
  on conflict (id) do nothing;

  -- Create personal household
  insert into public.households (name, created_by)
  values (coalesce(new.raw_user_meta_data ->> 'full_name', 'Personal'), new.id)
  returning id into hh_id;

  -- Add user as member
  insert into public.household_members (household_id, user_id)
  values (hh_id, new.id);

  return new;
end;
$$;

-- ============================================================
-- Security definer function to check household membership
-- ============================================================

create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members
    where household_id = p_household_id
    and user_id = auth.uid()
  );
$$;

-- ============================================================
-- RLS policies
-- ============================================================

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_wallets enable row level security;

-- Households: members can view, creator can update/delete
create policy "households_select_member" on public.households
  for select to authenticated
  using (public.is_household_member(id));

create policy "households_insert_creator" on public.households
  for insert to authenticated
  with check (true);

create policy "households_update_creator" on public.households
  for update to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

create policy "households_delete_creator" on public.households
  for delete to authenticated
  using (created_by = auth.uid());

-- Household members: members can view all members, any authenticated can join
create policy "household_members_select" on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id));

create policy "household_members_insert" on public.household_members
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "household_members_delete" on public.household_members
  for delete to authenticated
  using (user_id = auth.uid());

-- Household wallets: members can view and manage
create policy "household_wallets_select" on public.household_wallets
  for select to authenticated
  using (public.is_household_member(household_id));

create policy "household_wallets_insert" on public.household_wallets
  for insert to authenticated
  with check (public.is_household_member(household_id));

create policy "household_wallets_delete" on public.household_wallets
  for delete to authenticated
  using (public.is_household_member(household_id));

-- ============================================================
-- Update RLS on existing tables to support household access
-- ============================================================

-- Drop old per-user policies
drop policy if exists "envelopes_all_own" on public.envelopes;
drop policy if exists "transactions_all_own" on public.transactions;
drop policy if exists "receipts_all_own" on public.receipts;
drop policy if exists "assets_all_own" on public.assets;

-- Envelopes: members of the household can access
create policy "envelopes_household_access" on public.envelopes
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Transactions: members of the household can access
create policy "transactions_household_access" on public.transactions
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Receipts: members of the household can access
create policy "receipts_household_access" on public.receipts
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Assets: members of the household can access
create policy "assets_household_access" on public.assets
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Wallets: users can see their own wallets AND wallets linked to their households
drop policy if exists "wallets_all_own" on public.wallets;

create policy "wallets_select_own_or_household" on public.wallets
  for select to authenticated
  using (
    user_id = auth.uid()
    or id in (
      select hw.wallet_id from public.household_wallets hw
      where public.is_household_member(hw.household_id)
    )
  );

create policy "wallets_modify_own" on public.wallets
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ============================================================
-- Realtime: publish new tables
-- ============================================================

do $$ begin
  alter publication supabase_realtime add table public.households;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.household_members;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.household_wallets;
exception when duplicate_object then null; end $$;
