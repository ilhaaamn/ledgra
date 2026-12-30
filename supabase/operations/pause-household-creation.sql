-- Keep legacy writers fenced. Drain already admitted calls after commit.
revoke execute on function public.create_household_once(uuid,text,text,text) from authenticated;
