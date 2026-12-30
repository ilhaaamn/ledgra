grant select, insert, update, delete on public.profiles, public.households,
  public.household_members, public.household_wallets, public.wallets,
  public.transactions, public.envelopes, public.debts, public.receipts to authenticated;
grant select, insert on public.households, public.household_members to service_role;
grant select on public.profiles to service_role;
grant insert on public.households to anon;
