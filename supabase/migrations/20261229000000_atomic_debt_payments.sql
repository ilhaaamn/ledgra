-- The first managed payment captures the existing position. No historical
-- amount or counter is rewritten, including on partially paid plans.
alter table public.debts
  add column payment_base_minor bigint,
  add column payment_base_count smallint;

-- Retain request identity after reversal. No direct Data API access.
create schema if not exists private;
create table private.debt_payments (
  actor uuid not null,
  request_id uuid not null,
  debt_id uuid not null references public.debts on delete cascade,
  transaction_id uuid not null unique default gen_random_uuid(),
  amount_minor bigint not null check (amount_minor > 0),
  wallet_id uuid,
  occurred_at timestamptz not null,
  reversed_at timestamptz,
  primary key (actor, request_id)
);
alter table private.debt_payments enable row level security;
revoke all on private.debt_payments from public, anon, authenticated;
create index debt_payments_debt on private.debt_payments(debt_id);

-- Invoker trigger. Ordinary clients cannot perform one half of the old
-- two-request protocol. FK cleanup still follows the authorized parent.
create function public.guard_payment_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'postgres' or pg_trigger_depth() > 1 then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_table_name = 'transactions' then
    if (tg_op <> 'INSERT' and old.debt_id is not null)
       or (tg_op <> 'DELETE' and new.debt_id is not null) then
      raise insufficient_privilege using message = 'Use payment or reversal';
    end if;
  elsif tg_op = 'INSERT' then
    if new.payment_base_minor is not null or new.payment_base_count is not null then
      raise insufficient_privilege using message = 'Invalid opening position';
    end if;
  else
    if tg_op = 'UPDATE' and (new.id, new.payment_base_minor, new.payment_base_count)
      is distinct from (old.id, old.payment_base_minor, old.payment_base_count) then
      raise insufficient_privilege using message = 'Invalid payment history';
    end if;
    if old.payment_base_minor is not null or exists (
      select from public.transactions t where t.debt_id = old.id
    ) then
      if tg_op = 'DELETE' or
        (new.remaining_minor, new.total_amount_minor, new.kind, new.installment_count,
         new.installment_amount_minor, new.installments_paid)
        is distinct from
        (old.remaining_minor, old.total_amount_minor, old.kind, old.installment_count,
         old.installment_amount_minor, old.installments_paid) then
        raise insufficient_privilege using message = 'Payment history protected';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  -- Derive progress only on a new plan or a deliberate change to its
  -- opening terms. Descriptive edits never reinterpret historic counters.
  if tg_table_name = 'debts' then
    if tg_op = 'INSERT' or
       (new.total_amount_minor, new.remaining_minor, new.kind, new.installment_amount_minor,
        new.installment_count) is distinct from
       (old.total_amount_minor, old.remaining_minor, old.kind, old.installment_amount_minor,
        old.installment_count) then
      if new.remaining_minor not between 0 and new.total_amount_minor then
        raise exception 'Check opening balance';
      end if;
      new.installments_paid := 0;
      if new.kind = 'installment' then
        if coalesce(new.installment_amount_minor, 0) <= 0 or coalesce(new.installment_count, 0) <= 0 then
          raise exception 'Check installment terms';
        end if;
        new.installments_paid := case when new.remaining_minor = 0 then new.installment_count
          else least(new.installment_count,
            (new.total_amount_minor - new.remaining_minor) / new.installment_amount_minor) end;
      end if;
    elsif new.installments_paid is distinct from old.installments_paid then
      raise insufficient_privilege using message = 'Installments follow payments';
    end if;
  end if;
  return new;
end;
$$;
create trigger guard_payment_history before insert or update or delete on public.transactions
  for each row execute function public.guard_payment_history();
create trigger guard_payment_history before insert or update or delete on public.debts
  for each row execute function public.guard_payment_history();

-- Called only with the debt locked. Count complete installments from net
-- principal since the opening position, so reversal order does not matter.
create function private.apply_debt_balance(d public.debts, balance bigint)
returns void language plpgsql set search_path = '' as $$
declare
  opening bigint := coalesce(d.payment_base_minor, d.remaining_minor);
  paid integer := coalesce(d.payment_base_count, d.installments_paid);
  progress bigint;
begin
  if balance < 0 or balance > opening or opening > d.total_amount_minor then
    raise exception 'Invalid balance' using errcode = 'P1501';
  end if;
  if d.kind = 'installment' then
    if coalesce(d.installment_amount_minor, 0) <= 0 or
       coalesce(d.installment_count, 0) <= 0 or paid not between 0 and d.installment_count then
      raise exception 'Check installment terms' using errcode = 'P1502';
    end if;
    progress := opening - balance;
    -- Carry a partial opening installment only when the recorded counter agrees.
    if (d.total_amount_minor - opening) / d.installment_amount_minor = paid then
      progress := progress + (d.total_amount_minor - opening) % d.installment_amount_minor;
    end if;
    paid := case when balance = 0 then d.installment_count
                 else least(d.installment_count, paid + progress / d.installment_amount_minor) end;
  end if;
  update public.debts set remaining_minor = balance, installments_paid = paid,
    payment_base_minor = opening,
    payment_base_count = coalesce(d.payment_base_count, d.installments_paid)
    where id = d.id;
  if not found then raise exception 'Debt unavailable'; end if;
end;
$$;
revoke all on function private.apply_debt_balance(public.debts, bigint) from public, anon, authenticated;

create function public.record_debt_payment(
  p_household uuid, p_debt uuid, p_request uuid, p_amount bigint,
  p_currency text, p_wallet uuid, p_occurred_at timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  d public.debts;
  payment private.debt_payments;
  actor_id uuid := auth.uid();
begin
  if actor_id is null or not public.is_household_member(p_household) then
    raise insufficient_privilege using message = 'Debt unavailable';
  end if;
  select * into d from public.debts
    where id = p_debt and household_id = p_household for update;
  if not found or d.currency_code is null or d.currency_code is distinct from p_currency then
    raise insufficient_privilege using message = 'Debt unavailable';
  end if;

  insert into private.debt_payments(actor, request_id, debt_id, amount_minor, wallet_id, occurred_at)
    values (actor_id, p_request, d.id, p_amount, p_wallet, p_occurred_at)
    on conflict (actor, request_id) do nothing returning * into payment;
  if not found then
    select * into strict payment from private.debt_payments
      where actor = actor_id and request_id = p_request;
    if (payment.debt_id, payment.amount_minor, payment.wallet_id, payment.occurred_at)
       is distinct from (d.id, p_amount, p_wallet, p_occurred_at) then
      raise exception 'Request changed' using errcode = 'P1503';
    end if;
    if payment.reversed_at is not null then
      raise exception 'Payment already reversed' using errcode = 'P1504';
    end if;
    return payment.transaction_id;
  end if;
  if d.archived_at is not null or p_amount > d.remaining_minor then
    raise exception 'Check remaining balance' using errcode = 'P1501';
  end if;
  -- Existing household and ledger triggers check auth.uid(), both wallets,
  -- envelope, debt, currency and current membership inside this transaction.
  insert into public.transactions(id, user_id, household_id, currency_code, type,
    amount_minor, merchant, note, envelope_id, wallet_id, occurred_at, source, debt_id)
  values (payment.transaction_id, actor_id, d.household_id, d.currency_code, 'expense',
    p_amount, coalesce(nullif(d.creditor, ''), d.name), 'Debt payment: ' || d.name,
    d.envelope_id, p_wallet, p_occurred_at, 'manual', d.id);
  perform private.apply_debt_balance(d, d.remaining_minor - p_amount);
  return payment.transaction_id;
end;
$$;

create function public.reverse_debt_payment(p_debt uuid, p_transaction uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  d public.debts;
  payment private.debt_payments;
begin
  select * into d from public.debts where id = p_debt and auth.uid() is not null
    and public.is_household_member(household_id) for update;
  if not found then raise insufficient_privilege using message = 'Debt unavailable'; end if;
  select * into payment from private.debt_payments
    where transaction_id = p_transaction and debt_id = d.id;
  if not found then
    raise exception 'Reconcile historical payment' using errcode = 'P1502';
  end if;
  if payment.reversed_at is not null then return d.household_id; end if;
  delete from public.transactions where id = p_transaction and debt_id = d.id
    and household_id = d.household_id and type = 'expense'
    and amount_minor = payment.amount_minor;
  if not found then raise exception 'Check history' using errcode = 'P1502'; end if;
  perform private.apply_debt_balance(d, d.remaining_minor + payment.amount_minor);
  update private.debt_payments set reversed_at = now() where transaction_id = p_transaction;
  return d.household_id;
end;
$$;
revoke all on function public.record_debt_payment(uuid,uuid,uuid,bigint,text,uuid,timestamptz),
  public.reverse_debt_payment(uuid,uuid) from public, anon;
grant execute on function public.record_debt_payment(uuid,uuid,uuid,bigint,text,uuid,timestamptz),
  public.reverse_debt_payment(uuid,uuid) to authenticated;
