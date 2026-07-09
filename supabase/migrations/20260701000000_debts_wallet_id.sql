-- Link debts to credit card wallets for automatic balance deduction.
-- When a debt is linked to a CC wallet, the outstanding amount is
-- reflected in the wallet's available balance.

alter table public.debts
  add column if not exists wallet_id uuid
  references public.wallets (id) on delete set null;

create index if not exists debts_wallet_id_idx
  on public.debts (wallet_id);
