-- Sensitive operator output. Capture BEFORE cutover and verify independently.
select coalesce(jsonb_agg(jsonb_build_array(h.id, h.created_by, h.xmin::text,
  array(select m.user_id from public.household_members m
        where m.household_id = h.id order by m.user_id)) order by h.id), '[]'::jsonb)
from public.households h where not exists (
  select from public.household_members m
  where m.household_id = h.id and m.user_id = h.created_by
);
