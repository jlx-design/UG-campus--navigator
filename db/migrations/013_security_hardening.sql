-- Invites can only be claimed by a verified email; admin report functions callable only by signed-in users (they also check the role).
create or replace function public.claim_invited_role() returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); em text; r text;
begin
  if uid is null then return null; end if;
  select lower(email) into em from neon_auth."user" where id = uid and "emailVerified";
  if em is null then return public.app_role(); end if;
  select role into r from public.admin_invites where email = em;
  if r is null then return public.app_role(); end if;
  insert into public.app_roles(user_id, role, granted_by) values (uid, r, 'invite:' || em)
    on conflict (user_id) do update set role = excluded.role where app_roles.role <> 'admin';
  return public.app_role();
end $$;
revoke execute on function public.admin_analytics(integer), public.admin_insights(integer), public.admin_users(text, integer), public.admin_stats(), public.admin_team() from public, anonymous;
grant execute on function public.admin_analytics(integer), public.admin_insights(integer), public.admin_users(text, integer), public.admin_stats(), public.admin_team() to authenticated;
