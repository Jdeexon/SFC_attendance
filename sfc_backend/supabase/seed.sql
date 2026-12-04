-- Initial example church branches from PRD.md & Architecture.md
-- Administrators can edit, deactivate, or add new branches via the dashboard without code changes.

insert into public.churches (name, branch_code, is_active)
values
  ('Alibago', 'ALIB', true),
  ('Roma', 'ROMA', true),
  ('San Pablo', 'SPAB', true),
  ('San Antonio', 'SANT', true),
  ('Liwan', 'LIWN', true),
  ('Tuguegarao', 'TPC', true),
  ('1st Lagum', '1LAG', true),
  ('2nd Lagum', '2LAG', true)
on conflict (branch_code) do nothing;
