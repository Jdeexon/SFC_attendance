-- Ensure events and announcements maintain updated_at automatically on direct Data API updates.
create trigger set_events_updated_at
  before update on public.events
  for each row execute function private.set_updated_at();

create trigger set_announcements_updated_at
  before update on public.announcements
  for each row execute function private.set_updated_at();
