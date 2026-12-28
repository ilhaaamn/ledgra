-- Execute with psql only against a disposable database at the pre-1.3 schema.
-- The enclosing transaction always rolls back, including the rehearsal DDL.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values (gen_random_uuid(), 'legacy@example.com') returning id as actor \gset
select id as hh from public.households where created_by = :'actor' \gset
insert into public.wallets(user_id, name, balance_minor) values (:'actor', 'Legacy', 100000) returning id as wallet \gset
insert into public.household_wallets(household_id,wallet_id) values (:'hh', :'wallet');
insert into public.transactions(user_id, household_id, wallet_id, amount_minor, occurred_at)
values (:'actor', :'hh', :'wallet', 12345, '2026-06-30T21:00:00Z') returning id as txn \gset
create temp table original as select id, amount_minor, occurred_at from public.transactions where id = :'txn';
savepoint before_upgrade;
\ir ../../supabase/migrations/20261227000000_ledger_units.sql
\ir ../../supabase/migrations/20261228000000_household_permissions.sql
-- Removing access must work before historical units have been verified.
grant select, delete on public.household_wallets, public.household_members, public.wallets to authenticated;
select set_config('request.jwt.claim.sub', :'actor', true);
savepoint before_unlink;
set local role authenticated;
delete from public.household_wallets where wallet_id = :'wallet' returning wallet_id \gset
rollback to before_unlink;
set local role authenticated;
delete from public.household_members where household_id = :'hh' and user_id = :'actor' returning user_id \gset
reset role;
do $$
begin
  if exists (select from public.household_wallets hw join public.transactions t using(wallet_id)
             join original o on t.id = o.id) then raise exception 'Share survived departure'; end if;
end $$;
rollback to before_unlink;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  if exists (select from original join public.transactions using(id) where currency_code is not null)
    then raise exception 'Inferred history'; end if;
  begin
    update public.transactions set amount_minor = 1 where id in (select id from original);
    raise exception 'Unexpected legacy write';
  exception when raise_exception then
    if sqlerrm <> 'Unverified household' then raise; end if;
  end;
end $$;
-- Simulate an audited assignment, then compare to the snapshot.
update public.wallets set currency_code = 'BHD' where id = :'wallet';
update public.households set currency_code = 'BHD', reporting_timezone = 'Asia/Bahrain' where id = :'hh';
update public.transactions set currency_code = 'BHD' where id = :'txn';
do $$
begin
  if exists (select * from original except select id, amount_minor, occurred_at from public.transactions where currency_code = 'BHD')
    then raise exception 'History changed'; end if;
end $$;
rollback to before_upgrade;
do $$
begin
  if exists (select * from original except select id, amount_minor, occurred_at from public.transactions)
    then raise exception 'Recovery failed'; end if;
end $$;
rollback;
