-- Keep reads and owner reversals available.
revoke execute on function public.post_wallet_transfer(uuid,uuid,uuid,text,bigint) from authenticated;
