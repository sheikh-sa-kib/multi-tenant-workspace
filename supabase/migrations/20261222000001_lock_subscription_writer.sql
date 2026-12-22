-- Hosted Supabase grants EXECUTE on new public functions to authenticated by default, so revoking
-- from public and anon alone left this server-only writer callable by any signed-in user.
revoke execute on function public.apply_subscription_if_newer(uuid, text, timestamptz, jsonb) from authenticated;
