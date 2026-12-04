-- SFC Initial Schema: Churches, Profiles, Students, QR Credentials, Audit Logs
-- Phase 1: Registration, Approval, Dynamic Church Branches, and Student ID Login

create extension if not exists pgcrypto with schema extensions;

-- Private schema for internal RLS helpers (not exposed via Data API)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Core Tables
-- ---------------------------------------------------------------------------

create table if not exists public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  branch_code text not null,
  address text,
  is_active boolean not null default true,
  next_sequence bigint not null default 1 check (next_sequence >= 1),
  has_issued_ids boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint churches_branch_code_format check (branch_code ~ '^[A-Z0-9]{2,12}$'),
  constraint churches_branch_code_unique unique (branch_code)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  role text not null default 'student'
    check (role in ('student', 'attendance_staff', 'system_admin')),
  account_status text not null default 'active'
    check (account_status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  church_id uuid not null references public.churches (id) on delete restrict,
  student_number text unique,
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected')),
  privacy_consent_at timestamptz not null,
  branch_confirmed_at timestamptz not null,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  rejection_reason text,
  -- Optional profile fields added by the student after approval and sign-in
  phone_number text,
  birthdate date,
  school_name text,
  year_level text,
  emergency_contact_name text,
  emergency_contact_phone text,
  life_verse text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_number_matches_approval check (
    (approval_status = 'approved' and student_number is not null and approved_at is not null)
    or (approval_status in ('pending', 'rejected') and student_number is null)
  )
);

create table if not exists public.qr_credentials (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  token_hash text not null unique,
  encrypted_token text not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  issued_at timestamptz not null default now(),
  issued_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  revocation_reason text
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------

create index if not exists churches_is_active_idx
  on public.churches (is_active, name);

create index if not exists profiles_role_status_idx
  on public.profiles (role, account_status);

create index if not exists students_church_id_idx
  on public.students (church_id);

create index if not exists students_approval_status_idx
  on public.students (approval_status);

create index if not exists students_approved_by_idx
  on public.students (approved_by);

create index if not exists qr_credentials_student_id_idx
  on public.qr_credentials (student_id);

create unique index if not exists qr_credentials_one_active_per_student_idx
  on public.qr_credentials (student_id)
  where status = 'active';

create index if not exists audit_logs_actor_id_idx
  on public.audit_logs (actor_id, created_at desc);

create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- 3. Trigger Helpers & Integrity Guards
-- ---------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_churches_updated_at
  before update on public.churches
  for each row execute function private.set_updated_at();

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger set_students_updated_at
  before update on public.students
  for each row execute function private.set_updated_at();

-- Lock branch_code once at least one Student ID has been issued for that branch
create or replace function private.guard_church_branch_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.branch_code := upper(trim(new.branch_code));

  if old.branch_code is distinct from new.branch_code then
    if old.has_issued_ids or exists (
      select 1
      from public.students s
      where s.church_id = old.id
        and s.student_number is not null
    ) then
      raise exception 'Branch code "%" is locked because Student IDs have already been issued for this branch.', old.branch_code
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger guard_churches_branch_code
  before update on public.churches
  for each row execute function private.guard_church_branch_code();

-- Prevent ordinary users from escalating role or account_status on profiles
create or replace function private.guard_profile_sensitive_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.role is distinct from old.role then
      raise exception 'Only system administrators via trusted server functions can change user roles.'
        using errcode = 'insufficient_privilege';
    end if;
    if new.account_status is distinct from old.account_status then
      raise exception 'Only system administrators via trusted server functions can change account status.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_profiles_sensitive_fields
  before update on public.profiles
  for each row execute function private.guard_profile_sensitive_fields();

-- Prevent students from modifying trusted student identity/approval columns
create or replace function private.guard_student_trusted_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.profile_id is distinct from old.profile_id
      or new.church_id is distinct from old.church_id
      or new.student_number is distinct from old.student_number
      or new.approval_status is distinct from old.approval_status
      or new.privacy_consent_at is distinct from old.privacy_consent_at
      or new.branch_confirmed_at is distinct from old.branch_confirmed_at
      or new.approved_at is distinct from old.approved_at
      or new.approved_by is distinct from old.approved_by
      or new.rejection_reason is distinct from old.rejection_reason then
      raise exception 'Trusted student identity and approval fields cannot be modified directly.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_students_trusted_fields
  before update on public.students
  for each row execute function private.guard_student_trusted_fields();

-- ---------------------------------------------------------------------------
-- 4. Authorization Helpers (Private Schema)
-- ---------------------------------------------------------------------------

create or replace function private.is_system_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'system_admin'
      and p.account_status = 'active'
  );
$$;

revoke execute on function private.is_system_admin() from public, anon;
grant execute on function private.is_system_admin() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Atomic Student Approval & ID Allocation RPC (service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.approve_student_and_issue_qr(
  p_student_id uuid,
  p_admin_profile_id uuid,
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
  approved_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.students%rowtype;
  v_church public.churches%rowtype;
  v_profile public.profiles%rowtype;
  v_new_number text;
  v_now timestamptz := now();
begin
  if p_token_hash is null or char_length(trim(p_token_hash)) < 32 then
    raise exception 'Invalid QR token hash.';
  end if;

  if p_encrypted_token is null or char_length(trim(p_encrypted_token)) < 16 then
    raise exception 'Invalid encrypted QR token payload.';
  end if;

  -- Verify approving user is an active system_admin
  select *
  into v_profile
  from public.profiles p
  where p.id = p_admin_profile_id
    and p.role = 'system_admin'
    and p.account_status = 'active';

  if not found then
    raise exception 'Caller is not an active system administrator.'
      using errcode = 'insufficient_privilege';
  end if;

  -- Lock the target student row
  select *
  into v_student
  from public.students s
  where s.id = p_student_id
  for update;

  if not found then
    raise exception 'Student registration record not found.'
      using errcode = 'no_data_found';
  end if;

  if v_student.approval_status <> 'pending' then
    raise exception 'Student registration is already %.', v_student.approval_status
      using errcode = 'check_violation';
  end if;

  -- Lock the selected church row to allocate the next sequence atomically
  select *
  into v_church
  from public.churches c
  where c.id = v_student.church_id
  for update;

  if not found then
    raise exception 'Associated church branch was not found.';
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
      approved_by = p_admin_profile_id,
      rejection_reason = null
  where id = v_student.id;

  insert into public.qr_credentials (
    student_id,
    token_hash,
    encrypted_token,
    status,
    issued_at,
    issued_by
  ) values (
    v_student.id,
    p_token_hash,
    p_encrypted_token,
    'active',
    v_now,
    p_admin_profile_id
  );

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_admin_profile_id,
    'student_approved',
    'students',
    v_student.id,
    jsonb_build_object(
      'student_number', v_new_number,
      'church_id', v_church.id,
      'branch_code', v_church.branch_code
    )
  );

  return query
  select
    v_student.id,
    v_student.profile_id,
    v_new_number,
    v_church.id,
    v_church.name,
    v_church.branch_code,
    p.full_name,
    v_now
  from public.profiles p
  where p.id = v_student.profile_id;
end;
$$;

revoke all on function public.approve_student_and_issue_qr(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.approve_student_and_issue_qr(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security (RLS) & Column Privileges
-- ---------------------------------------------------------------------------

alter table public.churches enable row level security;
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.qr_credentials enable row level security;
alter table public.audit_logs enable row level security;

-- Never expose QR token hashes or encrypted payloads directly via Data API
revoke select on public.qr_credentials from anon, authenticated;
grant select (id, student_id, status, issued_at, issued_by, revoked_at, revoked_by, revocation_reason)
  on public.qr_credentials to authenticated;

-- Churches policies
create policy churches_select_active_public
  on public.churches
  for select
  to anon, authenticated
  using (is_active = true);

create policy churches_select_all_admin
  on public.churches
  for select
  to authenticated
  using ((select private.is_system_admin()));

create policy churches_insert_admin
  on public.churches
  for insert
  to authenticated
  with check ((select private.is_system_admin()));

create policy churches_update_admin
  on public.churches
  for update
  to authenticated
  using ((select private.is_system_admin()))
  with check ((select private.is_system_admin()));

-- Profiles policies
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_admin
  on public.profiles
  for select
  to authenticated
  using ((select private.is_system_admin()));

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_update_admin
  on public.profiles
  for update
  to authenticated
  using ((select private.is_system_admin()))
  with check ((select private.is_system_admin()));

-- Students policies
create policy students_select_own
  on public.students
  for select
  to authenticated
  using (profile_id = (select auth.uid()));

create policy students_select_admin
  on public.students
  for select
  to authenticated
  using ((select private.is_system_admin()));

create policy students_update_own_optional_fields
  on public.students
  for update
  to authenticated
  using (profile_id = (select auth.uid()) and approval_status = 'approved')
  with check (profile_id = (select auth.uid()) and approval_status = 'approved');

-- QR credentials policies (metadata only due to column-level grant)
create policy qr_credentials_select_own
  on public.qr_credentials
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.students s
      where s.id = qr_credentials.student_id
        and s.profile_id = (select auth.uid())
    )
  );

create policy qr_credentials_select_admin
  on public.qr_credentials
  for select
  to authenticated
  using ((select private.is_system_admin()));

-- Audit logs policies
create policy audit_logs_select_admin
  on public.audit_logs
  for select
  to authenticated
  using ((select private.is_system_admin()));
