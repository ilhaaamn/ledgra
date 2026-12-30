-- Operator only, after confirmed drain and reconciliation. See docs/guided-setup.md.
do $release$
begin
  lock table public.households, public.household_members in share row exclusive mode nowait;
  if exists (
    select from unnest(array['anon','authenticated','service_role']) as roles(r)
    where has_any_column_privilege(r, 'public.households', 'INSERT')
       or has_function_privilege(r, 'public.create_household_once(uuid,text,text,text)', 'EXECUTE')
  ) then
    raise exception 'Expected closed creation gate';
  end if;
  if exists (
    select from public.households h where not exists (
      select from public.household_members m
      where m.household_id = h.id and m.user_id = h.created_by
    )
  ) then
    raise exception 'Unmatched creator. Hold for reconciliation';
  end if;
  grant execute on function public.create_household_once(uuid,text,text,text) to authenticated;
end
$release$;
