-- A single journal row defines both legs. Keep its request after reversal,
-- even if the owner subsequently deletes one of the wallets.
create table private.wallet_transfers (
  actor uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  source_id uuid not null,
  destination_id uuid not null,
  currency_code text not null,
  amount_minor bigint not null check (amount_minor between 1 and 9007199254740991),
  posted_at timestamptz not null default clock_timestamp(),
  reversed_at timestamptz,
  primary key (actor, request_id),
  check (source_id <> destination_id)
);
alter table private.wallet_transfers enable row level security;
revoke all on private.wallet_transfers from public, anon, authenticated, service_role;
create index transfer_sources on private.wallet_transfers(source_id) where reversed_at is null;
create index transfer_destinations on private.wallet_transfers(destination_id) where reversed_at is null;

-- The wallet row lock serializes lifecycle changes with posting. Account
-- deletion cascades through both wallets and the actor's private history.
create function private.protect_transfer_wallet() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.id,new.user_id,new.kind,new.archived_at)
      is not distinct from (old.id,old.user_id,old.kind,old.archived_at) then
    return new;
  end if;
  if exists (select from private.wallet_transfers where reversed_at is null
      and old.id in (source_id, destination_id))
      and exists (select from auth.users where id = old.user_id) then
    raise exception 'Reverse linked transfers before removing or changing this wallet';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.protect_transfer_wallet() from public, anon, authenticated, service_role;
create trigger protect_transfer_wallet before delete or update of id,user_id,kind,archived_at
  on public.wallets for each row execute function private.protect_transfer_wallet();

create function public.post_wallet_transfer(
  p_request uuid, p_source uuid, p_destination uuid, p_currency text, p_amount bigint
) returns text language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  prior private.wallet_transfers%rowtype;
  locked integer;
begin
  if caller is null or p_request is null or p_source is null or p_destination is null
     or p_source = p_destination or p_currency is null or p_amount is null
     or p_amount not between 1 and 9007199254740991 then
    raise exception 'Invalid transfer';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text || p_request::text, 52));
  select * into prior from private.wallet_transfers
    where actor = caller and request_id = p_request;
  if found then
    if (prior.source_id,prior.destination_id,prior.currency_code,prior.amount_minor)
        is distinct from (p_source,p_destination,p_currency,p_amount) then
      raise exception 'Transfer request changed';
    end if;
    return case when prior.reversed_at is null then 'posted' else 'reversed' end;
  end if;

  -- Sharing grants household posting rights, not authority to move funds.
  perform id from public.wallets
    where id in (p_source,p_destination) and user_id = caller
      and archived_at is null and kind in ('bank','cash') and currency_code = p_currency
    order by id for update;
  get diagnostics locked = row_count;
  if locked <> 2 then raise exception 'Ineligible wallets'; end if;

  -- Reserve enough precision for any subset of outstanding transfers
  -- to be reversed. A wallet may be negative, as with ordinary expenses.
  if exists (
    select from public.wallets w where w.id in (p_source,p_destination)
    and abs(w.balance_minor::numeric + coalesce((
      select sum(case when t.type = 'income' then t.amount_minor else -t.amount_minor end)
      from public.transactions t where t.wallet_id = w.id and t.currency_code is not null
        and public.is_household_member(t.household_id)
    ),0)) + p_amount + coalesce((
      select sum(amount_minor) from private.wallet_transfers
      where w.id in (source_id,destination_id) and reversed_at is null
    ),0) > 9007199254740991
  ) then raise exception 'Wallet balance exceeds supported precision'; end if;

  insert into private.wallet_transfers(actor,request_id,source_id,destination_id,currency_code,amount_minor)
    values(caller,p_request,p_source,p_destination,p_currency,p_amount);
  return 'posted';
end;
$$;

create function public.reverse_wallet_transfer(p_request uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or p_request is null then raise exception 'Invalid transfer'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text || p_request::text, 52));
  update private.wallet_transfers set reversed_at = coalesce(reversed_at,clock_timestamp())
    where actor = caller and request_id = p_request;
  if not found then raise exception 'Unknown transfer'; end if;
  return 'reversed';
end;
$$;

-- Only the owner sees requests and counterparts. Shared viewers receive
-- just the signed total for each wallet they can currently see.
create function public.wallet_transfer_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  with legs as (
    select source_id as wallet, -amount_minor as delta from private.wallet_transfers where reversed_at is null
    union all
    select destination_id, amount_minor from private.wallet_transfers where reversed_at is null
  ), totals as (
    select wallet, sum(delta)::text as net from legs
    join public.wallets w on w.id = wallet
    where w.user_id = auth.uid() or exists (
      select from public.household_wallets hw where hw.wallet_id = w.id
        and public.active_wallet_owner(hw.household_id,w.id))
    group by wallet
  )
  select jsonb_build_object(
    'enabled',has_function_privilege('authenticated','public.post_wallet_transfer(uuid,uuid,uuid,text,bigint)','execute'),
    'net',coalesce((select jsonb_object_agg(wallet,net) from totals),'{}'),
    'history',coalesce((select jsonb_agg(to_jsonb(t) - 'actor' order by posted_at desc,request_id desc)
      from private.wallet_transfers t where actor = auth.uid()),'[]')
  )
$$;

-- Ship closed. Release only after all balance readers understand the journal.
revoke all on function public.post_wallet_transfer(uuid,uuid,uuid,text,bigint),
  public.reverse_wallet_transfer(uuid), public.wallet_transfer_state()
  from public, anon, authenticated, service_role;
grant execute on function public.wallet_transfer_state(), public.reverse_wallet_transfer(uuid) to authenticated;
