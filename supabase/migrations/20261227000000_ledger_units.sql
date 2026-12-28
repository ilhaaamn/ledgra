-- Null means unverified legacy data. Never reinterpret it using today's profile.
alter table public.households
  add column currency_code text check (currency_code in ('BHD','KWD','OMR','USD','EUR','GBP','SAR','AED')),
  add column reporting_timezone text,
  add constraint household_policy_complete check ((currency_code is null) = (reporting_timezone is null));
alter table public.wallets add column currency_code text
  check (currency_code in ('BHD','KWD','OMR','USD','EUR','GBP','SAR','AED'));

create function public.freeze_ledger_policy() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.currency_code is null then raise exception 'Unverified ledger'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.currency_code is null and current_user <> 'postgres' then
      raise exception 'Legacy ledger needs a verified assignment';
    end if;
    if old.currency_code is not null and new.currency_code is distinct from old.currency_code then
      raise exception 'Ledger currency is fixed';
    end if;
  end if;
  if tg_table_name = 'households' then
    if tg_op = 'INSERT' then
      select default_currency, timezone into new.currency_code, new.reporting_timezone
        from public.profiles where id = new.created_by;
    elsif old.reporting_timezone is not null and new.reporting_timezone is distinct from old.reporting_timezone then
      raise exception 'Reporting zone is fixed';
    end if;
    if not exists (select from pg_catalog.pg_timezone_names where name = new.reporting_timezone) then
      raise exception 'Invalid reporting timezone';
    end if;
  end if;
  if tg_table_name = 'wallets' then
    if abs(new.balance_minor::numeric) > 9007199254740991 or
       new.credit_limit_minor not between 0 and 9007199254740991 then
      raise exception 'Invalid wallet amount';
    end if;
  end if;
  if new.currency_code is null then raise exception 'Ledger currency required'; end if;
  return new;
end;
$$;
create trigger household_policy before insert or update or delete on public.households
  for each row execute function public.freeze_ledger_policy();
create trigger wallet_policy before insert or update or delete on public.wallets
  for each row execute function public.freeze_ledger_policy();

-- The ledger owns the unit. Require writers to attest to the same currency,
-- including older clients that would otherwise post using viewer precision.
alter table public.transactions add column currency_code text;
alter table public.debts add column currency_code text;
alter table public.receipts add column currency_code text;
alter table public.envelopes add column currency_code text;
alter table public.assets add column currency_code text;

create function public.check_ledger_units() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  code text;
begin
  select currency_code into code from public.households where id = (item->>'household_id')::uuid;
  -- A parent already removed by ON DELETE CASCADE passed its own policy guard.
  if tg_op = 'DELETE' and not found then return old; end if;
  if code is null then raise exception 'Unverified household'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and old.household_id <> new.household_id then
    raise exception 'Cannot move ledger entries';
  end if;
  if tg_table_name <> 'household_wallets' and (item->>'currency_code') is distinct from code then
    raise exception 'Incorrect ledger currency';
  end if;
  if item->>'wallet_id' is not null and not exists (
    select from public.wallets where id = (item->>'wallet_id')::uuid and currency_code = code
  ) then raise exception 'Incompatible wallet currency'; end if;
  if (item->>'envelope_id' is not null and not exists (
      select from public.envelopes where id = (item->>'envelope_id')::uuid and currency_code = code))
    or (item->>'receipt_id' is not null and not exists (
      select from public.receipts where id = (item->>'receipt_id')::uuid and currency_code = code))
    or (item->>'debt_id' is not null and not exists (
      select from public.debts where id = (item->>'debt_id')::uuid and currency_code = code))
    then raise exception 'Incompatible ledger reference'; end if;
  if tg_table_name = 'receipts' and nullif(upper(trim(item #>> '{raw_ai,currency}')), '') <> code then
    raise exception 'Incompatible receipt currency';
  end if;
  if exists (select from jsonb_each_text(item) as field
             where right(field.key, 6) = '_minor' and abs(field.value::numeric) > 9007199254740991)
    then raise exception 'Unsafe minor amount'; end if;
  if tg_table_name = 'transactions' and (item->>'amount_minor')::bigint <= 0 then
    raise exception 'Transaction amount must be positive';
  end if;
  return new;
end;
$$;
revoke all on function public.check_ledger_units() from public;
do $$
declare tbl text;
begin
  foreach tbl in array array['transactions','envelopes','receipts','assets','debts','household_wallets']
  loop
    execute format('create trigger ledger_units before insert or update or delete on public.%I
                    for each row execute function public.check_ledger_units()', tbl);
  end loop;
end $$;
