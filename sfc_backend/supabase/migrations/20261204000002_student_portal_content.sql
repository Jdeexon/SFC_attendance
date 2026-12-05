-- Published content for the student dashboard. Management screens and attendance
-- check-in are delivered in later phases; students receive read-only access here.

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 160),
  description text not null default '',
  category text not null default 'Fellowship',
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled', 'completed')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_end_after_start check (ends_at is null or ends_at >= starts_at)
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 160),
  body text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcement_publish_timestamp check (status <> 'published' or published_at is not null)
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  checker_id uuid references public.profiles(id) on delete set null,
  checked_in_at timestamptz not null default now(),
  method text not null check (method in ('qr', 'manual')),
  status text not null default 'present' check (status in ('present', 'voided')),
  unique (event_id, student_id)
);

create index if not exists events_published_start_idx on public.events(status, starts_at);
create index if not exists announcements_published_idx on public.announcements(status, published_at desc);
create index if not exists attendance_student_history_idx on public.attendance(student_id, checked_in_at desc);

alter table public.events enable row level security;
alter table public.announcements enable row level security;
alter table public.attendance enable row level security;

create policy events_select_published on public.events
  for select to authenticated using (status = 'published');
create policy events_manage_admin on public.events
  for all to authenticated using ((select private.is_system_admin()))
  with check ((select private.is_system_admin()));

create policy announcements_select_published on public.announcements
  for select to authenticated using (status = 'published');
create policy announcements_manage_admin on public.announcements
  for all to authenticated using ((select private.is_system_admin()))
  with check ((select private.is_system_admin()));

create policy attendance_select_own on public.attendance
  for select to authenticated using (
    exists (
      select 1 from public.students s
      where s.id = attendance.student_id and s.profile_id = (select auth.uid())
    )
  );
create policy attendance_select_admin on public.attendance
  for select to authenticated using ((select private.is_system_admin()));

grant select on public.events, public.announcements, public.attendance to authenticated;
grant insert, update, delete on public.events, public.announcements to authenticated;
