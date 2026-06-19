drop policy if exists "households_insert_creator" on public.households;
create policy "households_insert_creator" on public.households
  for insert to authenticated
  with check (true);
