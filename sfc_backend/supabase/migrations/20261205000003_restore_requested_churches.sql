-- Restore the three churches included in the user's complete registration roster.
-- These rows may already have students and consumed sequences; preserve counters.
insert into public.churches (name, branch_code, is_active)
values
  ('San Antonio', 'SANT', true),
  ('San Pablo', 'SPAB', true),
  ('Tuguegarao', 'TPC', true)
on conflict (branch_code) do update
set name = excluded.name,
    is_active = true,
    updated_at = now();
