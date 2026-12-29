-- One identity per receipt, not per expense. Keep it across Activity edits
-- and receipt discard, until household cleanup. Never infer legacy approvals.
create table private.receipt_approvals (
  receipt_id uuid primary key,
  household_id uuid not null references public.households on delete cascade,
  actor uuid not null,
  request jsonb not null,
  transaction_ids uuid[] not null
);
alter table private.receipt_approvals enable row level security;
revoke all on private.receipt_approvals from public, anon, authenticated;

-- Invoker trigger, like guard_payment_history. Only the postgres-owned RPC
-- may create a link or approve. Preserve FK cleanup and ordinary row edits.
create function private.guard_receipt_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'receipts' then
    if tg_op = 'UPDATE' then
      if old.id <> new.id or (old.status = 'approved' and new.status <> 'approved') then
        raise exception 'Cannot reopen receipt';
      end if;
      if old.status = new.status then return new; end if;
    end if;
    if new.status = 'approved' and current_user <> 'postgres' then
      raise insufficient_privilege using message = 'Use receipt approval';
    end if;
  elsif current_user <> 'postgres' then
    if tg_op = 'INSERT' then
      if new.receipt_id is not null or new.source = 'receipt' then
        raise insufficient_privilege using message = 'Use receipt approval';
      end if;
    elsif (new.receipt_id is distinct from old.receipt_id or new.source <> old.source)
      and pg_trigger_depth() = 1 then
      raise insufficient_privilege using message = 'Cannot change receipt link';
    end if;
  end if;
  return new;
end;
$$;
create trigger guard_receipt_write before insert or update on public.receipts
  for each row execute function private.guard_receipt_write();
create trigger guard_receipt_write before insert or update on public.transactions
  for each row execute function private.guard_receipt_write();

create function public.approve_receipt(
  p_household uuid, p_receipt uuid, p_currency text, p_total bigint,
  p_merchant text, p_occurred_at timestamptz, p_rows jsonb
) returns uuid[]
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare
  actor_id uuid := auth.uid();
  r public.receipts%rowtype;
  prior private.receipt_approvals%rowtype;
  payload jsonb;
  ids uuid[];
begin
  perform 1 from public.household_members
    where household_id = p_household and user_id = actor_id for key share;
  if not found then raise insufficient_privilege using message = 'Household unavailable'; end if;

  select * into r from public.receipts
    where id = p_receipt and household_id = p_household for update;
  if not found or r.currency_code is null or r.currency_code is distinct from p_currency
    or coalesce(nullif(upper(trim(r.raw_ai->>'currency')), ''), p_currency) <> p_currency
    or not exists (select from public.households where id = p_household and currency_code = p_currency)
  then raise exception 'Receipt unavailable'; end if;

  if p_total is null or p_total not between 1 and 9007199254740991
    or p_occurred_at is null or not isfinite(p_occurred_at)
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0
    or exists (
      select from jsonb_array_elements(p_rows) j
      where jsonb_typeof(j) <> 'object'
        or not (j ?& array['wallet_id','envelope_id','amount_minor'])
        or j - array['wallet_id','envelope_id','amount_minor'] <> '{}'::jsonb
        or jsonb_typeof(j->'amount_minor') <> 'number'
        or j->>'amount_minor' !~ '^[1-9][0-9]*$'
    ) or (select sum((j->>'amount_minor')::numeric) from jsonb_array_elements(p_rows) j) <> p_total
  then raise exception 'Invalid receipt allocation'; end if;

  -- Recheck even on replay. Existing reference and ledger triggers also
  -- enforce permissions and units on each inserted row using auth.uid().
  if exists (
    select from jsonb_to_recordset(p_rows) x(wallet_id uuid, envelope_id uuid)
    where (x.wallet_id is not null and not exists (
      select from public.wallets w where w.id = x.wallet_id and w.archived_at is null
        and w.currency_code = p_currency
        and (w.user_id = actor_id or public.active_wallet_owner(p_household, w.id))
    )) or (x.envelope_id is not null and not exists (
      select from public.envelopes e where e.id = x.envelope_id
        and e.household_id = p_household and e.currency_code = p_currency
    ))
  ) then raise insufficient_privilege using message = 'Allocation unavailable'; end if;

  payload := jsonb_build_array(p_currency, p_total, p_merchant, p_occurred_at, p_rows);
  select * into prior from private.receipt_approvals where receipt_id = p_receipt;
  if found then
    if r.status = 'approved' and prior.actor = actor_id and prior.household_id = p_household
      and prior.request = payload then return prior.transaction_ids; end if;
    raise exception 'Approval conflict';
  end if;
  if r.status <> 'done' or exists (select from public.transactions where receipt_id = p_receipt)
    then raise exception 'Receipt requires review'; end if;

  with posted as (
    insert into public.transactions
      (user_id, household_id, type, source, receipt_id, merchant, occurred_at,
       currency_code, wallet_id, envelope_id, amount_minor)
    select actor_id, p_household, 'expense', 'receipt', p_receipt, p_merchant,
      p_occurred_at, p_currency, x.wallet_id, x.envelope_id, x.amount_minor
    from jsonb_to_recordset(p_rows) x(wallet_id uuid, envelope_id uuid, amount_minor bigint)
    returning id
  ) select array_agg(id) into ids from posted;
  if cardinality(ids) is distinct from jsonb_array_length(p_rows)
    then raise exception 'Incomplete receipt'; end if;
  insert into private.receipt_approvals values (p_receipt, p_household, actor_id, payload, ids);
  update public.receipts set status = 'approved', merchant = p_merchant where id = p_receipt;
  if not found then raise exception 'Incomplete approval'; end if;
  return ids;
end;
$$;
revoke all on function public.approve_receipt(uuid,uuid,text,bigint,text,timestamptz,jsonb) from public, anon;
grant execute on function public.approve_receipt(uuid,uuid,text,bigint,text,timestamptz,jsonb) to authenticated;
