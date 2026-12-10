create table if not exists public.password_reset_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.password_reset_requests enable row level security;
revoke all on table public.password_reset_requests from public, anon, authenticated;
grant all on table public.password_reset_requests to service_role;

create or replace function public.claim_password_reset_request(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users as u where u.id = p_user_id) then
    return false;
  end if;

  insert into public.password_reset_requests (user_id, requested_at)
  values (p_user_id, now())
  on conflict (user_id) do update
    set requested_at = excluded.requested_at
    where public.password_reset_requests.requested_at <= now() - interval '30 days';

  return found;
end;
$$;

create or replace function public.release_password_reset_request(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.password_reset_requests as r where r.user_id = p_user_id;
end;
$$;

revoke all on function public.claim_password_reset_request(uuid) from public, anon, authenticated;
revoke all on function public.release_password_reset_request(uuid) from public, anon, authenticated;
grant execute on function public.claim_password_reset_request(uuid) to service_role;
grant execute on function public.release_password_reset_request(uuid) to service_role;
