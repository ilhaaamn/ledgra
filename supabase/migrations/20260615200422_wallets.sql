-- Ledgra wallets: cash / bank accounts and owned credit cards.
-- Cash & bank wallets hold a running balance (minor units).
-- Credit cards track a credit limit + a statement/due day-of-month so a
-- charge's payment due date can be derived from the cycle it lands in.
-- A transaction can be paid from / into a wallet (wallet_id).

-- ============================================================
-- Enums
-- ============================================================
do $$ begin
  create type public.wallet_kind as enum ('cash', 'bank', 'credit_card');
exception when duplicate_object then null; end $$;

-- ============================================================
-- wallets  (sources of balance + owned credit cards)
-- ============================================================
create table if not exists public.wallets (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  name               text not null,
  kind               public.wallet_kind not null default 'cash',
  color              text,
  -- cash / bank: opening balance. Spendable balance is opening +/- transactions.
  balance_minor      bigint not null default 0,
  -- credit card only:
  credit_limit_minor bigint not null default 0,
  -- day-of-month (1..28) the statement closes / payment is due
  statement_day      smallint,
  due_day            smallint,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  archived_at        timestamptz,
  constraint wallets_statement_day_range
    check (statement_day is null or (statement_day between 1 and 28)),
  constraint wallets_due_day_range
    check (due_day is null or (due_day between 1 and 28))
);
create index if not exists wallets_user_id_idx on public.wallets (user_id);

drop trigger if exists wallets_set_updated_at on public.wallets;
create trigger wallets_set_updated_at before update on public.wallets
  for each row execute function public.set_updated_at();

-- ============================================================
-- transactions: link to a wallet (source of funds / card charged)
-- ============================================================
alter table public.transactions
  add column if not exists wallet_id uuid
  references public.wallets (id) on delete set null;
create index if not exists transactions_wallet_id_idx
  on public.transactions (wallet_id);

-- ============================================================
-- Row-Level Security
-- ============================================================
alter table public.wallets enable row level security;

create policy "wallets_all_own" on public.wallets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ============================================================
-- Realtime: publish for live dashboard updates
-- ============================================================
do $$ begin
  alter publication supabase_realtime add table public.wallets;
exception when duplicate_object then null; end $$;
