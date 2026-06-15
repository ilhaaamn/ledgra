-- Ledgra initial schema: profiles, envelopes, transactions, receipts, assets
-- Single-currency budgeting. All money stored as integer minor units.
-- Strict per-user Row-Level Security.

-- ============================================================
-- Extensions
-- ============================================================
create extension if not exists "pgcrypto" with schema extensions;

-- ============================================================
-- Enums
-- ============================================================
do $$ begin
  create type public.transaction_type as enum ('income', 'expense');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.transaction_source as enum ('manual', 'receipt');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.receipt_status as enum ('pending', 'processing', 'done', 'error', 'approved');
exception when duplicate_object then null; end $$;

-- ============================================================
-- profiles  (1:1 with auth.users)
-- ============================================================
create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text,
  default_currency text not null default 'BHD',
  currency_decimals smallint not null default 3,
  timezone         text not null default 'Asia/Bahrain',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ============================================================
-- envelopes  (custom budget categories)
-- ============================================================
create table if not exists public.envelopes (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  name               text not null,
  monthly_limit_minor bigint not null default 0,
  rollover           boolean not null default false,
  color              text,
  created_at         timestamptz not null default now(),
  archived_at        timestamptz
);
create index if not exists envelopes_user_id_idx on public.envelopes (user_id);

-- ============================================================
-- receipts  (AI capture jobs + extracted data)
-- ============================================================
create table if not exists public.receipts (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  storage_path        text not null,
  status              public.receipt_status not null default 'pending',
  merchant            text,
  total_minor         bigint,
  tax_minor           bigint,
  purchased_at        timestamptz,
  line_items          jsonb not null default '[]'::jsonb,
  suggested_envelope_id uuid references public.envelopes (id) on delete set null,
  raw_ai              jsonb,
  error               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists receipts_user_id_idx on public.receipts (user_id);
create index if not exists receipts_status_idx on public.receipts (status);

-- ============================================================
-- transactions
-- ============================================================
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  envelope_id  uuid references public.envelopes (id) on delete set null,
  type         public.transaction_type not null default 'expense',
  amount_minor bigint not null,
  merchant     text,
  note         text,
  occurred_at  timestamptz not null default now(),
  source       public.transaction_source not null default 'manual',
  receipt_id   uuid references public.receipts (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists transactions_user_id_idx on public.transactions (user_id);
create index if not exists transactions_envelope_id_idx on public.transactions (envelope_id);
create index if not exists transactions_occurred_at_idx on public.transactions (occurred_at);

-- ============================================================
-- assets  (physical holdings, e.g. Dinar coins @ 4.25g/unit)
-- ============================================================
create table if not exists public.assets (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  name              text not null,
  kind              text not null default 'coin',
  quantity          numeric not null default 0,
  unit_weight_grams numeric not null default 4.25,
  unit_value_minor  bigint not null default 0,
  note              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists assets_user_id_idx on public.assets (user_id);

-- ============================================================
-- updated_at trigger helper
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists receipts_set_updated_at on public.receipts;
create trigger receipts_set_updated_at before update on public.receipts
  for each row execute function public.set_updated_at();

drop trigger if exists assets_set_updated_at on public.assets;
create trigger assets_set_updated_at before update on public.assets
  for each row execute function public.set_updated_at();

-- ============================================================
-- Auto-create a profile row when a new auth user signs up
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Row-Level Security
-- ============================================================
alter table public.profiles     enable row level security;
alter table public.envelopes    enable row level security;
alter table public.transactions enable row level security;
alter table public.receipts     enable row level security;
alter table public.assets       enable row level security;

-- profiles
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- generic per-user policies for the rest
create policy "envelopes_all_own" on public.envelopes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "transactions_all_own" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "receipts_all_own" on public.receipts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "assets_all_own" on public.assets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ============================================================
-- Realtime: publish tables for live dashboard updates
-- ============================================================
do $$ begin
  alter publication supabase_realtime add table public.transactions;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.envelopes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.receipts;
exception when duplicate_object then null; end $$;
