# SFC Project Handoff

Updated: 2026-12-05
Branch: `development1`

## Project and current state

SFC is a Vue 3 + TypeScript + Vite frontend backed by Supabase/PostgreSQL, with a localhost-only Node contract server for development. The frontend is in `sfc_frontend`; Supabase migrations, Edge Functions, and the local server are in `sfc_backend`.

Current account roles are **student**, **sfc_officer**, and **system_admin**. All sign in from `/signin`: students use Student ID/password; Officers and System Admins use email/password. The local-only seeded System Admin is `admin@sfc.local` / `Admin12345!`. No student or Officer accounts were present in the saved local DB when this handoff was written.

## Implemented role workflows

- Replaced the broad `attendance_staff` concept with `sfc_officer`; old Supabase profiles are converted by migration `20261205000002_officers_and_automatic_student_ids.sql`, then the role constraint allows only the three roles above.
- System Admin dashboard has exactly three menus: **Officer Accounts**, **Events**, and **Settings**. It can create/list Officers, create/publish/unpublish/cancel events, view each event's attendance, and change its own password after current-password verification. **View attendance** shows student name/ID, church, check-in timestamp, recording Officer, and QR or Manual method. Search matches student name, ID, or church; sorting is alphabetical by student name or church. The selected-event endpoint is System Admin-only and read-only. Admin still cannot edit attendance or delete events. Legacy `approve-student`, `admin-registrations`, and `staff-accounts` Edge Function URLs return HTTP 410; do not use them.
- Student bottom navigation labels the former Events tab **Notifications**. Published events appear as clickable cards; selecting one opens its schedule, category, location, and description. The feed refreshes on entry and every 60 seconds while Notifications is open, with a manual refresh button and a badge counting only published events. The student portal endpoint returns up to 100 published events (including already-started/past events), most recently published/updated first; no demo or announcement notifications are returned; local development server follows the same behavior. Event publication still occurs through System Admin Events.
- Student, SFC Officer, and System Admin dashboard account/event/attendance data comes from the authenticated API/database. The hardcoded demo student profile, attendance history, and Demo Preview login path were removed. Empty lists show empty states; no sample users, events, or attendance records should be added to dashboards.
- Student self-registration requires full name, syntactically valid email, password (8+ characters), active church, church-confirmation checkbox, and privacy consent. The backend creates the account, allocates the church sequence atomically, marks the student approved, and issues an opaque QR credential without admin review.
- Hosted registration emails the permanent Student ID to the registration email using Resend. Students then sign in with that ID and their registration password. The email must be accessible; syntax validation cannot prove mailbox ownership.
- Student QR passes are generated as real QR images with `qrcode`; PNG download uses the same opaque token scanned by Officers.
- The SFC Officer dashboard is `/officer` and has exactly two bottom navigation items: **QR Scan** and **Manual Attendance**. Both require a published event. QR Scan uses the browser camera; Manual Attendance accepts Student ID. The backend checks the Officer role, published event, active student/QR, prevents duplicate attendance, records checker/method/time, and audits successful check-ins.
- Admin account creation/listing uses protected `/functions/v1/officer-accounts`; Officer event listing and attendance use `/functions/v1/officer-attendance`.
- Admin event management uses `/functions/v1/admin-events` (GET/POST/PATCH); changing the Admin password uses `/functions/v1/change-password` (POST) and requires re-entering the current password.
- Migration `20261205000004_system_admin_events.sql` restores narrowly scoped System Admin RLS permissions for event read/insert/update, with no delete permission. Event endpoint also enforces role server-side and logs event creation/status changes.
- Updated route guards, API types, Pinia auth restoration, registration copy, QR image download, local development endpoints, Supabase function config, and product/backend docs.

## Church roster verification (2026-12-05)

- The registration picker loads active church rows from `/rest/v1/churches` and sorts names alphabetically in the UI.
- Your latest list has 40 churches. All 40 database rows existed locally, but San Antonio (`SANT`), San Pablo (`SPAB`), and Tuguegarao (`TPC`) were inactive, so registration was hiding them.
- Reactivated all three in the ignored local DB while preserving their counters; added them to fresh local/Supabase seed data and added migration `20261205000003_restore_requested_churches.sql` to reactivate them in an existing hosted DB without resetting counters.
- Supabase CLI is not installed, and the connected Supabase account exposes no SFC project (only unrelated inactive projects); apply the new migration to the hosted DB when the correct project is connected.

## Data and implementation notes

- Existing initial schema keeps `students.approval_status`; auto-issued students are marked `approved` immediately because login and student portal logic rely on that status. `approved_by` is null for self-registration.
- Student ID format is `{branch_code}-{sequence padded to at least five digits}`. Branch sequence allocation and QR insert happen in the service-role-only SQL RPC. The email is sent after issuance. If sending fails, registration cleanup deletes the auth user (and cascaded student/profile); a consumed branch sequence can leave a harmless gap.
- The QR value is opaque. The database stores its SHA-256 hash for scan lookup and an encrypted value for the student portal to render their pass.
- Attendance is unique per `(event_id, student_id)`. A second check-in returns `already_present` or a conflict, depending on a concurrent request.
- Officer event selection reads only `events.status = 'published'`. System Admin creates an event and chooses whether to publish it immediately; drafts are hidden from Officers. The Admin can publish a draft later, move it back to draft, or cancel it. If there is no published event, Officer UI shows an empty state.
- Local backend does not send email. It prints a clearly labeled email preview, including the ID, in the server console and says this in the registration success message. Hosted Supabase requires `RESEND_API_KEY`, an allowed `RESEND_FROM_EMAIL`, and `QR_TOKEN_SECRET` (at least 16 characters; use a random 32+ byte secret). Without hosted secrets, the Edge Function intentionally rejects registration rather than falsely claiming delivery.
- Supabase Edge Function source and migration are prepared but were not deployed to a hosted project: this checkout has no linked Supabase project credentials, `.env`, Supabase CLI, or Deno CLI.

## Useful files

- Product requirements: `PRD.md`
- System/data/auth design: `Architecture.md`
- UI conventions: `Design-system.md`
- Backend setup/contracts: `sfc_backend/README.md`
- Student registration: `sfc_frontend/src/views/RegisterView.vue`
- Shared sign-in and role redirect: `sfc_frontend/src/views/SignInView.vue`, `sfc_frontend/src/router/index.ts`
- Student dashboard and notifications bottom navigation: `sfc_frontend/src/views/StudentDashboardView.vue`, `sfc_frontend/src/components/StudentBottomNav.vue`
- Officer dashboard: `sfc_frontend/src/views/OfficerDashboardView.vue`
- Admin dashboard (Officer Accounts, Events, Settings): `sfc_frontend/src/views/AdminDashboardView.vue`
- Frontend types/API/store: `sfc_frontend/src/types/sfc.ts`, `sfc_frontend/src/services/api.ts`, `sfc_frontend/src/stores/sfcStore.ts`
- Local backend: `sfc_backend/local-dev-server.mjs`
- Registration / login / portal: `sfc_backend/supabase/functions/register-student/`, `login-student/`, `student-portal/`
- Officer endpoints: `sfc_backend/supabase/functions/officer-accounts/`, `officer-attendance/`
- Admin endpoints: `sfc_backend/supabase/functions/admin-events/`, `admin-event-attendance/` (selected event's read-only attendance and checker/method details), `change-password/`
- Role and immediate ID migration: `sfc_backend/supabase/migrations/20261205000002_officers_and_automatic_student_ids.sql`
- System Admin event RLS migration: `sfc_backend/supabase/migrations/20261205000004_system_admin_events.sql`

## Verification and next steps

- `npm run build` in `sfc_frontend` passed after the Admin dashboard changes (`vue-tsc -b` and Vite production build). Vite reports a bundle-size advisory (>500 kB); build succeeds.
- Supabase Edge Functions were not compiled or deployed here because Deno/linked Supabase access is unavailable. Apply migrations and deploy functions before using hosted Supabase.
- Configure Supabase secrets above and verify Resend sender/domain setup to deliver Student IDs.
- Create and publish an event from the Admin Events menu before attempting Officer check-in.
- Use local `admin@sfc.local` / `Admin12345!` to create an Officer locally; local registration email preview appears in the backend terminal.
- Don't restore student approval UI or broaden Admin permissions without a new explicit product decision. Keep student portal data scoped to the authenticated student and Officer capabilities limited to attendance entry.
