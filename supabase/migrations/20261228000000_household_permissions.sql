-- Membership creation is reserved for signup and the trusted create/invite
-- actions. Knowing a household id must not be sufficient to join.
drop policy household_members_insert on public.household_members;
alter policy households_insert_creator on public.households
  with check (created_by = auth.uid());

-- Revocation removes access without posting money. Even an unresolved
-- household must allow an owner to unlink or leave.
drop trigger ledger_units on public.household_wallets;
create trigger ledger_units before insert or update on public.household_wallets
  for each row execute function public.check_ledger_units();

alter policy household_wallets_insert on public.household_wallets
  with check (public.is_household_member(household_id)
    and exists (select from public.wallets w where w.id = wallet_id
                and w.user_id = auth.uid() and w.archived_at is null));
alter policy household_wallets_delete on public.household_wallets
  using (public.is_household_member(household_id)
    and exists (select from public.wallets w where w.id = wallet_id
                and w.user_id = auth.uid()));

-- Serialize a new share with the owner's departure.
create function public.lock_share_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.household_members m
    join public.wallets w on w.user_id = m.user_id
    where m.household_id = new.household_id and w.id = new.wallet_id
    for key share of m;
  if not found then raise insufficient_privilege using message = 'Cannot share this wallet'; end if;
  return new;
end;
$$;
revoke all on function public.lock_share_membership() from public;
create trigger share_membership before insert or update on public.household_wallets
  for each row execute function public.lock_share_membership();

create function public.end_wallet_shares() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.household_wallets hw using public.wallets w
    where hw.household_id = old.household_id and hw.wallet_id = w.id
      and w.user_id = old.user_id;
  return old;
end;
$$;
revoke all on function public.end_wallet_shares() from public;
create trigger end_wallet_shares after delete on public.household_members
  for each row execute function public.end_wallet_shares();

-- Keep dormant pre-upgrade links from granting access after an owner leaves.
-- The audit and cleanup procedure is documented in docs/household-permissions.md.
create function public.active_wallet_owner(h uuid, w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_household_member(h) and exists (
    select from public.wallets wallet join public.household_members m
      on m.user_id = wallet.user_id
    where wallet.id = w and m.household_id = h
      and exists (select from public.household_wallets hw
                  where hw.household_id = h and hw.wallet_id = w)
  )
$$;
revoke all on function public.active_wallet_owner(uuid, uuid) from public;
grant execute on function public.active_wallet_owner(uuid, uuid) to authenticated;
alter policy household_wallets_select on public.household_wallets
  using (public.active_wallet_owner(household_id, wallet_id));

-- RLS still governs visibility. Resolve every referenced id against the
-- destination, even if the caller can independently read both households.
create function public.check_household_references() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  item jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  h uuid := (item->>'household_id')::uuid;
  wallet uuid := (item->>'wallet_id')::uuid;
begin
  -- Referential actions already follow an authorized parent operation.
  -- A cascade may run after its household, membership or wallet has gone.
  if pg_trigger_depth() > 1 and tg_op <> 'INSERT' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and (old.user_id <> new.user_id or old.household_id <> new.household_id)
    then raise insufficient_privilege using message = 'Cannot change attribution'; end if;
  if actor is not null then
    if tg_op = 'INSERT' and new.user_id is distinct from actor
      then raise insufficient_privilege using message = 'Invalid actor'; end if;
    perform 1 from public.household_members
      where household_id = h and user_id = actor for key share;
    if not found then raise insufficient_privilege using message = 'Household unavailable'; end if;

    if wallet is not null and not exists (
      select from public.wallets w where w.id = wallet and w.archived_at is null
        and (w.user_id = actor or public.active_wallet_owner(h, wallet))
    ) then raise insufficient_privilege using message = 'Wallet unavailable'; end if;
    -- A payment can affect the debt's linked wallet even if the submitted
    -- transaction names a different funding wallet or no wallet at all.
    if item->>'debt_id' is not null and exists (
      select from public.debts d join public.wallets w on w.id = d.wallet_id
      where d.id = (item->>'debt_id')::uuid and d.household_id = h
        and (w.archived_at is not null or
             (w.user_id <> actor and not public.active_wallet_owner(h, w.id)))
    ) then raise insufficient_privilege using message = 'Debt unavailable'; end if;
    if tg_op = 'UPDATE' and tg_table_name in ('transactions','debts') then
      if old.wallet_id is not null and old.wallet_id is distinct from wallet
         and not exists (select from public.wallets w where w.id = old.wallet_id
           and (w.user_id = actor or public.active_wallet_owner(h, w.id)))
        then raise insufficient_privilege using message = 'Wallet unavailable'; end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_table_name = 'receipts' and
     (tg_op = 'INSERT' or item->'line_items' is distinct from to_jsonb(old)->'line_items') and exists (
    select from jsonb_array_elements(coalesce(item->'line_items', '[]'::jsonb)) line
    where line->>'envelope_id' is not null and not exists (
      select from public.envelopes e where e.id::text = line->>'envelope_id' and e.household_id = h
    )
  ) then raise insufficient_privilege using message = 'Reference unavailable'; end if;
  if exists (
    select from (values ((item->>'envelope_id')::uuid),
                        ((item->>'suggested_envelope_id')::uuid)) ref(id)
    where ref.id is not null and not exists (
      select from public.envelopes e where e.id = ref.id and e.household_id = h
    )
  ) or (item->>'debt_id' is not null and not exists (
    select from public.debts d where d.id = (item->>'debt_id')::uuid and d.household_id = h
  )) or (item->>'receipt_id' is not null and not exists (
    select from public.receipts r where r.id = (item->>'receipt_id')::uuid and r.household_id = h
  )) then raise insufficient_privilege using message = 'Reference unavailable'; end if;
  return new;
end;
$$;
revoke all on function public.check_household_references() from public;
create trigger household_references before insert or update or delete on public.transactions
  for each row execute function public.check_household_references();
create trigger household_references before insert or update or delete on public.debts
  for each row execute function public.check_household_references();
do $$
declare tbl text;
begin
  foreach tbl in array array['envelopes','receipts','assets'] loop
    execute format('create trigger household_references before insert or update on public.%I
                    for each row execute function public.check_household_references()', tbl);
  end loop;
end $$;
