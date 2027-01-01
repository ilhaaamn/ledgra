-- Only after transfer-aware readers are deployed and verified.
grant execute on function public.post_wallet_transfer(uuid,uuid,uuid,text,bigint) to authenticated;
