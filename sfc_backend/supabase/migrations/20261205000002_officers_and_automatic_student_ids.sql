-- Replace general attendance staff with the narrowly-scoped SFC Officer role.
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'sfc_officer' where role = 'attendance_staff';
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('student', 'sfc_officer', 'system_admin'));

-- Narrow the previous broad administrator RLS grants to the requested
-- System Admin capability: Officer creation/listing through officer-accounts.
drop policy if exists churches_select_all_admin on public.churches;
drop policy if exists churches_insert_admin on public.churches;
drop policy if exists churches_update_admin on public.churches;
drop policy if exists profiles_select_admin on public.profiles;
drop policy if exists profiles_update_admin on public.profiles;
drop policy if exists students_select_admin on public.students;
drop policy if exists qr_credentials_select_admin on public.qr_credentials;
drop policy if exists audit_logs_select_admin on public.audit_logs;
drop policy if exists events_manage_admin on public.events;
drop policy if exists announcements_manage_admin on public.announcements;
drop policy if exists attendance_select_admin on public.attendance;

-- Officers need published event choices, but do not receive student, profile,
-- announcement, or attendance tables through the Data API. Check-ins go through
-- the role-checked officer-attendance Edge Function using its service client.
drop policy if exists events_select_published on public.events;
create policy events_select_published_officers on public.events
  for select to authenticated using (
    status = 'published'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'sfc_officer'
        and p.account_status = 'active'
    )
  );

drop policy if exists announcements_select_published on public.announcements;
create policy announcements_select_published_students on public.announcements
  for select to authenticated using (
    status = 'published'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'student'
        and p.account_status = 'active'
    )
  );
revoke insert, update, delete on public.events, public.announcements from authenticated;

-- Allocate a permanent Student ID and issue its QR immediately after self-registration.
create or replace function public.issue_student_id_and_qr(
  p_student_id uuid,
  p_token_hash text,
  p_encrypted_token text
)
returns table (
  student_id uuid,
  profile_id uuid,
  student_number text,
  church_id uuid,
  church_name text,
  branch_code text,
  full_name text,
  issued_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.students%rowtype;
  v_church public.churches%rowtype;
  v_new_number text;
  v_now timestamptz := now();
begin
  if p_token_hash is null or char_length(trim(p_token_hash)) < 32 then
    raise exception 'Invalid QR token hash.';
  end if;
  if p_encrypted_token is null or char_length(trim(p_encrypted_token)) < 16 then
    raise exception 'Invalid encrypted QR token payload.';
  end if;

  select * into v_student
  from public.students s
  where s.id = p_student_id
  for update;
  if not found then
    raise exception 'Student registration not found.' using errcode = 'no_data_found';
  end if;
  if v_student.approval_status <> 'pending' then
    raise exception 'Student registration has already been issued.' using errcode = 'check_violation';
  end if;

  select * into v_church
  from public.churches c
  where c.id = v_student.church_id
  for update;
  if not found then
    raise exception 'Selected church branch was not found.';
  end if;
  if not v_church.is_active then
    raise exception 'Selected church branch is not active.';
  end if;

  v_new_number := v_church.branch_code || '-' || lpad(v_church.next_sequence::text, 5, '0');
  update public.churches
  set next_sequence = v_church.next_sequence + 1,
      has_issued_ids = true
  where id = v_church.id;

  update public.students
  set student_number = v_new_number,
      approval_status = 'approved',
      approved_at = v_now,
      approved_by = null,
      rejection_reason = null
  where id = v_student.id;

  insert into public.qr_credentials (
    student_id, token_hash, encrypted_token, status, issued_at, issued_by
  ) values (
    v_student.id, p_token_hash, p_encrypted_token, 'active', v_now, null
  );

  return query
  select v_student.id, v_student.profile_id, v_new_number, v_church.id,
         v_church.name, v_church.branch_code, p.full_name, v_now
  from public.profiles p
  where p.id = v_student.profile_id;
end;
$$;

revoke all on function public.issue_student_id_and_qr(uuid, text, text) from public, anon, authenticated;
grant execute on function public.issue_student_id_and_qr(uuid, text, text) to service_role;
