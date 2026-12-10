# SFC Backend

Supabase/PostgreSQL migrations, Edge Functions, and a localhost-only Node development server for Students for Christ.

## Local development

Run `npm run dev` from `sfc_backend/`. The contract server listens at `http://127.0.0.1:54321`, stores data in ignored `.local-dev-db.json`, seeds 40 church branches, and creates the dev-only System Admin `admin@sfc.local` / `Admin12345!`.

The local server does not send email. It prints an email preview containing the newly issued Student ID to its terminal and tells the registrant that this is a local preview. It is not suitable for production.

## Current roles and permissions

- `student`: self-registers, receives an automatically issued Student ID and QR token, signs in with Student ID/password, and accesses only their own student portal data.
- `sfc_officer`: signs in with email/password and can only load published events and record attendance by QR or Student ID.
- `system_admin`: signs in with email/password and has three dashboard menus: Officer Accounts, Events, and Settings. Admin can create/view Officers, create/publish/cancel events, and change their own password.

All three roles share `/signin`. There is no student approval/rejection screen. Legacy `approve-student`, `admin-registrations`, and `staff-accounts` Edge Function endpoints return HTTP 410.

## Edge Functions and migrations

- `register-student`: validates name, email syntax, password, active church, church checkbox, and privacy consent; creates the account; allocates an ID; issues QR credentials; sends the ID using Resend.
- `login-student`: resolves Student ID/password into an Auth session.
- `account-session`: returns role-aware session identity for Officer/Admin email login and restoration.
- `student-portal`: returns the authenticated student's own profile, QR, up to 100 published events, and attendance history. Only these published events feed the student's **Notifications** menu and include details to open; demo/sample events and announcements are not returned. Students can open event details; the feed refreshes on entry and every 60 seconds while Notifications is open.
- `officer-accounts`: System Admin-only list/create endpoint for Officer accounts.
- `admin-events`: System Admin-only event listing, creation (draft or published), and status changes; only published events appear to Officers.
- `admin-event-attendance`: System Admin-only, read-only attendance for one selected event, including student/church details, checking Officer, timestamp, and QR/manual method.
- `change-password`: System Admin-only password update that verifies the current password first.
- `officer-attendance`: Officer-only published event listing and QR/manual check-in endpoint. It validates role/event/student, rejects duplicate attendance, records the checker and method, and writes an audit entry.
- `20261205000002_officers_and_automatic_student_ids.sql`: converts prior `attendance_staff` profiles, constrains roles, removes broad System Admin RLS policies, scopes published-content reads, and adds service-role-only atomic Student ID/QR issuance.
- `20261205000003_restore_requested_churches.sql`: reactivates San Antonio (`SANT`), San Pablo (`SPAB`), and Tuguegarao (`TPC`) while preserving any existing ID counters.
- `20261205000004_system_admin_events.sql`: grants System Admin read/create/update event policies while retaining Officer-only published event reads and no event delete permission.

The existing schema keeps `approval_status`; self-registered students are marked approved by the trusted issuance RPC, with no administrator review. Student IDs use `{BRANCH_CODE}-{SEQUENCE}` with a minimum five-digit sequence.

Officer tools require an event created by System Admin with `status = 'published'`; without one, the dashboard shows an empty state.

## Hosted registration requirements

Set these in Supabase Edge Function secrets before deploying registration:

- `QR_TOKEN_SECRET`: random secret, at least 16 characters (32+ random bytes recommended), used to encrypt QR tokens at rest.
- `RESEND_API_KEY`: Resend API key for sending the Student ID email.
- `RESEND_FROM_EMAIL`: a sender address on a domain verified by Resend.
- `ALLOWED_ORIGIN`: comma-separated frontend origins for CORS.
- `SEND_EMAIL_HOOK_SECRET`: signing secret generated when configuring Supabase Auth's Send Email Hook.

If email or QR secrets are missing, registration fails explicitly. Deploy the SQL migrations and Edge Functions before connecting the hosted frontend; source changes alone do not update Supabase.

Supabase Auth manages password hashing; the application does not store passwords in its own tables. Student ID login allows four failed password attempts, then applies a 15-minute cooldown for that Student ID; a successful login clears the failed-attempt state. Hosted Supabase Auth rate limits remain a separate defense-in-depth control.

## Password recovery and Resend Auth hook

- Students, SFC Officers, and System Administrators can request recovery using the email address on their account.
- The frontend calls Supabase Auth's recovery endpoint directly. A Supabase Send Email Auth Hook enforces the cooldown when Auth tries to send the email, including requests made outside the SFC UI.
- The private `password_reset_requests` table and service-role-only SQL functions allow one recovery email per account every 30 days. The hook returns a generic success without sending for unknown/cooldown attempts; if Resend fails, it releases the cooldown so the user can retry.
- Recovery links redirect to `/reset-password`. That page accepts the Supabase recovery token, updates the password through Supabase Auth, then removes the token from the address bar.
- The existing `register-student` Edge Function sends Student IDs through the Resend email API. Set `RESEND_API_KEY` and use a `RESEND_FROM_EMAIL` sender on a domain verified with Resend.
- In **Supabase Dashboard → Authentication → URL Configuration**, set the production Site URL and allow the exact deployed `/reset-password` redirect.
- Deploy `auth-send-email` without JWT verification, then select it under **Supabase Dashboard → Authentication → Hooks → Send Email**. Use its deployed function URL and the generated hook signing secret. Set `SEND_EMAIL_HOOK_SECRET`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL` as Edge Function secrets. The hook verifies Supabase's signed webhook before processing it.
- Resend requires a verified sending domain to deliver to real students. Add its SPF/DKIM DNS records. Set the production frontend origin in `ALLOWED_ORIGIN` for the other Edge Functions. Never put Resend or service-role keys in Vite variables.
- The local Node contract server does not send Supabase recovery emails; test this flow against a Supabase project with the Auth Hook configured.

## Local verification

From `sfc_backend/`, run `node --check local-dev-server.mjs` for syntax validation. From `sfc_frontend/`, run `npm run build`. The frontend uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for hosted Supabase, or defaults to the local server when absent.
