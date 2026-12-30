-- One statement even under autocommit. No API role sees default EXECUTE.
do $cutover$
begin
  lock table public.households in share row exclusive mode nowait;
  revoke insert on public.households from anon, service_role, authenticated;

-- A receipt survives household deletion. It never confers membership.
create table private.household_creations (
  actor uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  requested_name text not null,
  household_id uuid unique not null,
  primary key (actor, request_id)
);
alter table private.household_creations enable row level security;
revoke all on private.household_creations from public, anon, authenticated, service_role;

-- NULL name is a read-only status check after an interrupted response.
create function public.create_household_once(p_request uuid, p_name text,
  p_currency text, p_zone text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  receipt private.household_creations%rowtype;
  target uuid;
  invitation text;
begin
  if caller is null or p_request is null then raise exception 'Missing identity'; end if;
  if p_name is not null and length(btrim(p_name)) < 2 then raise exception 'Invalid name'; end if;

  -- Serialize the same actor and operation, including concurrent status checks.
  perform pg_advisory_xact_lock(hashtextextended(caller::text || p_request::text, 0));
  select * into receipt from private.household_creations
    where actor = caller and request_id = p_request;
  if found then
    if p_name is not null and receipt.requested_name <> p_name then return 'conflict'; end if;
    select h.id into target from public.households h
      join public.household_members m on m.household_id = h.id
      where h.id = receipt.household_id and h.created_by = caller and m.user_id = caller
      for key share of h, m;
    return coalesce(target::text, 'unavailable');
  end if;
  if p_name is null then return 'missing'; end if;

  -- Check the displayed defaults only for a new operation. Hold them stable
  -- until the ledger trigger has captured them. Older forms show no preview.
  if p_currency is not null or p_zone is not null then
    perform 1 from public.profiles
      where id = caller and default_currency = p_currency and timezone = p_zone
      for share;
    if not found then return 'stale'; end if;
  end if;

  -- Keep the eight alphanumeric characters used by the creation forms.
  -- The existing ledger trigger captures and freezes profile defaults.
  loop
    invitation := translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/', '');
    exit when length(invitation) = 8;
  end loop;
  insert into public.households(name, created_by, invite_code)
    values (p_name, caller, invitation) returning id into target;
  insert into public.household_members(household_id, user_id) values (target, caller);
  insert into private.household_creations values (caller, p_request, p_name, target);
  return target::text;
end;
$$;
  revoke execute on function public.create_household_once(uuid,text,text,text)
    from public, anon, service_role, authenticated;
  if exists (
    select from unnest(array['anon','authenticated','service_role']) as roles(r)
    where has_any_column_privilege(r, 'public.households', 'INSERT')
       or has_function_privilege(r, 'public.create_household_once(uuid,text,text,text)', 'EXECUTE')
  ) then
    raise exception 'Creation fence ineffective. Cutover aborted';
  end if;
end
$cutover$;
