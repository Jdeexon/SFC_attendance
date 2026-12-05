-- Add the explicitly requested event capability to the narrowly-scoped System Admin role.
-- Admins can list, create, publish, unpublish, and cancel events; deletion is not granted.
create policy events_select_admin
  on public.events for select to authenticated
  using ((select private.is_system_admin()));

create policy events_insert_admin
  on public.events for insert to authenticated
  with check ((select private.is_system_admin()));

create policy events_update_admin
  on public.events for update to authenticated
  using ((select private.is_system_admin()))
  with check ((select private.is_system_admin()));

grant select, insert, update on public.events to authenticated;
