-- Disabled accounts must not retain direct Data API access to their own records.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own_active on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) and account_status = 'active');

-- Profile identity fields are read-only; optional student data is updated through
-- the authenticated student-portal Edge Function.
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_update_admin on public.profiles;
revoke update on public.profiles from anon, authenticated;

drop policy if exists students_select_own on public.students;
create policy students_select_own_active on public.students
  for select to authenticated
  using (
    profile_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'student'
        and p.account_status = 'active'
    )
  );

drop policy if exists students_update_own_optional_fields on public.students;
create policy students_update_own_optional_fields on public.students
  for update to authenticated
  using (
    profile_id = (select auth.uid())
    and approval_status = 'approved'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'student'
        and p.account_status = 'active'
    )
  )
  with check (
    profile_id = (select auth.uid())
    and approval_status = 'approved'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'student'
        and p.account_status = 'active'
    )
  );

drop policy if exists qr_credentials_select_own on public.qr_credentials;
create policy qr_credentials_select_own_active on public.qr_credentials
  for select to authenticated
  using (
    exists (
      select 1
      from public.students s
      join public.profiles p on p.id = s.profile_id
      where s.id = qr_credentials.student_id
        and s.profile_id = (select auth.uid())
        and p.role = 'student'
        and p.account_status = 'active'
    )
  );

drop policy if exists attendance_select_own on public.attendance;
create policy attendance_select_own_active on public.attendance
  for select to authenticated
  using (
    exists (
      select 1
      from public.students s
      join public.profiles p on p.id = s.profile_id
      where s.id = attendance.student_id
        and s.profile_id = (select auth.uid())
        and p.role = 'student'
        and p.account_status = 'active'
    )
  );

create table private.student_login_attempts (
  student_number text primary key,
  failed_attempts smallint not null check (failed_attempts between 0 and 4),
  window_started_at timestamptz not null,
  locked_until timestamptz,
  pending_until timestamptz
);
revoke all on table private.student_login_attempts from public, anon, authenticated, service_role;

create or replace function public.begin_student_login_attempt(p_student_number text)
returns table (is_locked boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt private.student_login_attempts%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if p_student_number is null or p_student_number !~ '^[A-Z0-9]{2,12}-[0-9]{5,}$' then
    raise exception 'Invalid Student ID.' using errcode = 'invalid_parameter_value';
  end if;

  insert into private.student_login_attempts (student_number, failed_attempts, window_started_at)
  values (p_student_number, 0, v_now)
  on conflict (student_number) do nothing;

  select * into v_attempt
  from private.student_login_attempts
  where student_number = p_student_number
  for update;

  if v_attempt.locked_until > v_now then
    return query
      select true, greatest(1, ceil(extract(epoch from (v_attempt.locked_until - v_now)))::integer);
    return;
  end if;

  if v_attempt.pending_until > v_now then
    return query
      select true, greatest(1, ceil(extract(epoch from (v_attempt.pending_until - v_now)))::integer);
    return;
  end if;

  if v_attempt.window_started_at <= v_now - interval '15 minutes' then
    update private.student_login_attempts
    set failed_attempts = 0,
        window_started_at = v_now,
        locked_until = null
    where student_number = p_student_number;
  end if;

  update private.student_login_attempts
  set pending_until = v_now + interval '2 minutes'
  where student_number = p_student_number;

  return query select false, 0;
end;
$$;

create or replace function public.record_student_login_failure(p_student_number text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt private.student_login_attempts%rowtype;
  v_now timestamptz := clock_timestamp();
  v_failed_attempts smallint;
  v_window_started_at timestamptz;
  v_locked_until timestamptz;
begin
  if p_student_number is null or p_student_number !~ '^[A-Z0-9]{2,12}-[0-9]{5,}$' then
    raise exception 'Invalid Student ID.' using errcode = 'invalid_parameter_value';
  end if;

  insert into private.student_login_attempts (student_number, failed_attempts, window_started_at)
  values (p_student_number, 0, v_now)
  on conflict (student_number) do nothing;

  select * into v_attempt
  from private.student_login_attempts
  where student_number = p_student_number
  for update;

  if v_attempt.locked_until > v_now then
    return;
  end if;

  if v_attempt.window_started_at <= v_now - interval '15 minutes' then
    v_failed_attempts := 1;
    v_window_started_at := v_now;
  else
    v_failed_attempts := least(v_attempt.failed_attempts + 1, 4);
    v_window_started_at := v_attempt.window_started_at;
  end if;

  v_locked_until := case
    when v_failed_attempts >= 4 then v_now + interval '15 minutes'
    else null
  end;

  update private.student_login_attempts
  set failed_attempts = v_failed_attempts,
      window_started_at = v_window_started_at,
      locked_until = v_locked_until,
      pending_until = null
  where student_number = p_student_number;
end;
$$;

create or replace function public.release_student_login_attempt(p_student_number text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.student_login_attempts
  where student_number = p_student_number
    and failed_attempts = 0;

  update private.student_login_attempts
  set pending_until = null
  where student_number = p_student_number;
end;
$$;

create or replace function public.clear_student_login_failures(p_student_number text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.student_login_attempts
  where student_number = p_student_number;
$$;

revoke all on function public.begin_student_login_attempt(text) from public, anon, authenticated;
revoke all on function public.record_student_login_failure(text) from public, anon, authenticated;
revoke all on function public.release_student_login_attempt(text) from public, anon, authenticated;
revoke all on function public.clear_student_login_failures(text) from public, anon, authenticated;
grant execute on function public.begin_student_login_attempt(text) to service_role;
grant execute on function public.record_student_login_failure(text) to service_role;
grant execute on function public.release_student_login_attempt(text) to service_role;
grant execute on function public.clear_student_login_failures(text) to service_role;
