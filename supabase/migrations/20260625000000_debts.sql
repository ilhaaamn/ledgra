-- Ledgra debts: track CC installments, flexi payments, personal loans.
-- Household-scoped. All amounts stored as integer minor units.

-- ============================================================
-- Enums
-- ============================================================
do $$ begin
  create type public.debt_kind as enum ('installment', 'flexi', 'personal');
exception when duplicate_object then null; end $$;

-- ============================================================
-- debts  (liabilities: what you owe)
-- ============================================================
create table if not exists public.debts (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  household_id          uuid not null references public.households (id) on delete cascade,
  name                  text not null,
  kind                  public.debt_kind not null,
  creditor              text not null default '',
  total_amount_minor    bigint not null default 0,
  remaining_minor       bigint not null default 0,
  interest_rate         numeric,
  minimum_payment_minor bigint,
  installment_count     smallint,
  installments_paid     smallint not null default 0,
  installment_amount_minor bigint,
  payment_day           smallint,
  envelope_id           uuid references public.envelopes (id) on delete set null,
  note                  text,
  started_at            date not null default current_date,
  archived_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint debts_payment_day_range
    check (payment_day is null or (payment_day between 1 and 28))
);

create index if not exists debts_user_id_idx on public.debts (user_id);
create index if not exists debts_household_id_idx on public.debts (household_id);
create index if not exists debts_kind_idx on public.debts (kind);

-- ============================================================
-- updated_at trigger
-- ============================================================
drop trigger if exists debts_set_updated_at on public.debts;
create trigger debts_set_updated_at before update on public.debts
  for each row execute function public.set_updated_at();

-- ============================================================
-- Row-Level Security
-- ============================================================
alter table public.debts enable row level security;

create policy "debts_household_access" on public.debts
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- ============================================================
-- Realtime
-- ============================================================
do $$ begin
  alter publication supabase_realtime add table public.debts;
exception when duplicate_object then null; end $$;
