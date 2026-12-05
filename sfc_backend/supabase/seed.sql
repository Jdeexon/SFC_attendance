-- Confirmed SFC church roster. Each branch starts Student IDs at sequence 1.
-- Student IDs use the system format CODE-00001 (five-digit minimum).
insert into public.churches (name, branch_code, is_active)
values
  ('1st LPC', '1LAG', true),
  ('2nd LPC', '2LAG', true),
  ('3rd LPC', '3LAG', true),
  ('4th LPC', '4LAG', true),
  ('5th LPC', '5LAG', true),
  ('6th LPC', '6LAG', true),
  ('7th LPC', '7LAG', true),
  ('8th LPC', '8LAG', true),
  ('9th LPC', '9LAG', true),
  ('10th LPC', '10LAG', true),
  ('11th LPC', '11LAG', true),
  ('12th LPC', '12LAG', true),
  ('13th LPC', '13LAG', true),
  ('14th LPC', '14LAG', true),
  ('Alibago', 'ALIB', true),
  ('Aparri', 'APPR', true),
  ('Bayan', 'BAYN', true),
  ('Baliuag', 'BALG', true),
  ('Basi', 'BASI', true),
  ('Bugatay', 'BUGY', true),
  ('Cadaanan', 'CADA', true),
  ('Callao', 'CALL', true),
  ('Capstone', 'CAPS', true),
  ('Cabasan', 'CABA', true),
  ('Cordova', 'CORV', true),
  ('Cunig', 'CUNG', true),
  ('Dassun', 'DASS', true),
  ('Iraga', 'IRGA', true),
  ('Lanna', 'LANA', true),
  ('Lannig', 'LANN', true),
  ('Liwan', 'LIWN', true),
  ('Natappian', 'NATP', true),
  ('Parabba', 'PARB', true),
  ('Roma', 'ROMA', true),
  ('Sisim', 'SISM', true),
  ('1st Tabuk', '1TABK', true),
  ('2nd Tabuk', '2TABK', true)
on conflict (branch_code) do update
set name = excluded.name,
    is_active = true,
    updated_at = now();

-- Retire former sample-only branches omitted from the confirmed roster.
-- Existing student records and branch rows are preserved.
update public.churches
set is_active = false, updated_at = now()
where branch_code in ('SPAB', 'SANT', 'TPC');
