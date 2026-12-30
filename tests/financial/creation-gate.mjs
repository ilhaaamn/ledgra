// Disposable runner only. Exercise the checked-in operator scripts before release.
import { readFileSync } from "node:fs"

function operation(name) {
  return readFileSync(new URL("../../supabase/operations/" + name + ".sql", import.meta.url), "utf8")
}

const inspect = operation("inspect-unmatched")
const release = operation("release-household-creation")
const pause = operation("pause-household-creation")
const rpc = "public.create_household_once(uuid,text,text,text)"

function gate(open) {
  return `
  if exists (
    select from unnest(array['service_role','authenticated','anon']) as roles(r)
    where has_any_column_privilege(r, 'public.households', 'INSERT')
       or has_function_privilege(r, '${rpc}', 'EXECUTE') <> (r = 'authenticated' and ${open})
  ) then raise exception 'Unexpected gate privileges'; end if;
  set local role service_role;
  begin
    insert into public.households(name, created_by, invite_code) values ('Stale', actor, 'STALE123');
    raise exception 'Legacy insert succeeded';
  exception when insufficient_privilege then null;
  end;
  reset role;`
}

const reject = `
  begin
    execute $script$${release}$script$;
    raise exception 'Unexpected release';
  exception when raise_exception then
    if sqlerrm <> 'Unmatched creator baseline missing, changed or empty household' then raise; end if;
  end;
  ${gate(false)}`

process.stdout.write(`
begin;
do $test$
declare
  actor uuid := gen_random_uuid();
  survivor uuid := gen_random_uuid();
  departed uuid;
  pending uuid;
  approved jsonb;
begin
  insert into auth.users(id,email) values (actor,'actor@example.invalid'), (survivor,'survivor@example.invalid');
  select id into strict departed from public.households where created_by = actor;
  insert into public.household_members(household_id,user_id) values (departed,survivor);
  delete from public.household_members where household_id = departed and user_id = actor;
  execute $script$${inspect}$script$ into approved;
  if jsonb_array_length(approved) <> 1 then raise exception 'Expected one departure'; end if;
  ${gate(false)}
  ${reject}
  perform set_config('ledgra.verified_departures', approved::text, true);
  -- Simulate a committed first write whose membership request is still pending or lost.
  insert into public.households(name,created_by,invite_code)
    values ('Pending',actor,'PEND1234') returning id into pending;
  ${reject}
  -- No empty household remains. Only the additional unmatched identity blocks release.
  insert into public.household_members(household_id,user_id) values (pending,survivor);
  ${reject}
  insert into public.household_members(household_id,user_id) values (pending,actor);
  ${gate(false)}
  execute $script$${release}$script$;
  ${gate(true)}
  execute $script$${pause}$script$;
  ${gate(false)}
  if not exists (select from public.household_members where household_id = pending and user_id = actor)
    then raise exception 'Rollback lost membership'; end if;
  execute $script$${release}$script$;
  ${gate(true)}
end
$test$;
rollback;
`)
