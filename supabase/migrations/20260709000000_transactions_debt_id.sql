-- Link transactions to debts so debt payments can be tracked and reversed.
alter table public.transactions
  add column if not exists debt_id uuid references public.debts (id) on delete set null;

create index if not exists transactions_debt_id_idx on public.transactions (debt_id)
  where debt_id is not null;
