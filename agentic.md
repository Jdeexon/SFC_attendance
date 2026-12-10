# SFC AI Handoff

Updated: 2026-12-09
Working branch: `development1`
Implementation baseline: `7e526d7` — Remove hardcoded data from role dashboards

## Start here

SFC is a church student registration and event-attendance app. The user wants changes made directly in the existing `development1` checkout and pushed to `origin development1`; do not create a separate worktree or branch. Check `git status` first, preserve existing user changes, and keep changes focused. Update this file and relevant product docs when behavior changes.

Frontend: `sfc_frontend/`. Backend: `sfc_backend/`. Read `PRD.md`, `Architecture.md`, `Design-system.md`, and `sfc_backend/README.md` for product, permission, UI, and setup detail.

## Stack and local run

- Frontend: Vue 3, TypeScript, Vite, Vue Router, Pinia, Tailwind CSS 4, Axios, Lucide icons, `@zxing/browser` QR scanning, and `qrcode` generation.
- SFC app icon assets are ready in `sfc_frontend/public/icons/`: `sfc-app-icon.svg`, `sfc-app-icon-192.png`, and `sfc-app-icon-512.png`. They adapt the existing navy/gold shield, cross, and open-book emblem. PWA manifest/service-worker wiring is still pending.
- Hosted backend: Supabase Auth, PostgreSQL, RLS, SQL migrations/RPCs, and Deno Edge Functions.
- Local development backend: Node.js ESM contract server at `http://127.0.0.1:54321`; local data lives in ignored `sfc_backend/.local-dev-db.json`.
- Start backend with `npm run dev` in `sfc_backend/`; start frontend with `npm run dev` in `sfc_frontend/`. Build frontend with `npm run build`.
- Local-only seed account is `admin@sfc.local` / `Admin12345!`. It is a development account, not a production credential. Local registration prints an email preview in the backend terminal; local mode does not send email.
- Hosted student-ID email uses Resend (`RESEND_API_KEY`, authorized `RESEND_FROM_EMAIL`) and QR encryption uses `QR_TOKEN_SECRET`. The hosted Edge Functions/migrations have not been deployed from this checkout; no linked SFC Supabase project, Supabase CLI, or Deno CLI was available during the latest work. Do not claim hosted deployment or delivery is verified.

## Roles and permissions

All roles use `/signin`. Students sign in with Student ID/password; SFC Officers and System Admins use email/password.

- **Student (`student`)** — Self-registration issues a Student ID and QR without Admin approval. Student dashboard route `/student` has a fixed horizontal bottom bar: **My QR**, **Notifications**, **History**, **Profile**. Profile access is restricted to the signed-in student.
- **Notifications** currently displays only published events returned by the student portal. Cards open to show event date/time, category, location, and description. Events are ordered by most recently updated/published (up to 100, including past-start events). Refresh happens on tab entry, manually, and every 60 seconds while Notifications is open. The badge counts events; it is not an unread/read tracker or a browser push notification system. No demo events, announcement cards, or sample profile/attendance data are shown.
- **SFC Officer (`sfc_officer`)** — `/officer`; exactly two bottom-bar tools: **QR Scan** and **Manual Attendance**. Both require a published event. Officers can only record check-ins; they cannot create events or manage accounts.
- **System Admin (`system_admin`)** — Dashboard has exactly **Officer Accounts**, **Events**, **Settings**. Admin creates/views Officer accounts, creates and publishes/drafts/cancels events, views read-only attendance per event, and changes their own password after current-password verification. There is no student approval, student management, event deletion, or attendance editing.

Dashboard operational data is API/database-backed. Student demo login/profile/history have been removed. Student and Officer lists and Admin event/attendance lists start empty and show empty states until server data arrives. The local development seed account is intentional and separate from mock dashboard content.

## Data paths and key rules

- Student registration: `RegisterView.vue` → `sfcApi.registerStudent` → `register-student` Edge Function. It validates name, email syntax, password, active church, confirmation checkbox, and privacy consent. Trusted issuance allocates the branch sequence atomically and creates the QR. Email syntax does not prove mailbox ownership.
- Student sign-in/restore: `login-student` / `account-session`, then `student-portal`. The portal returns the authenticated student's profile, QR, attendance history, and only published events. Local server mirrors the event feed.
- Admin Officer accounts: `/functions/v1/officer-accounts` (Admin-only).
- Admin events: `/functions/v1/admin-events` (Admin-only GET/POST/PATCH). Only published events appear for Officers and Students.
- Admin event attendance: `/functions/v1/admin-event-attendance?eventId=...` (Admin-only, selected event only, read-only). Table contains student name/ID, church, check-in time, Officer checker, and QR/Manual method; search by name/ID/church and sort by student or church.
- Officer event/check-in endpoint: `/functions/v1/officer-attendance`. Validates active Officer, published event, active student or QR, prevents duplicate attendance, stores checker/method/time, and audits check-ins.
- Attendance uniqueness is `(event_id, student_id)`. Do not trust client-supplied role, checker ID, timestamp, or student identity.
- Student IDs are `{branch_code}-{sequence padded to at least five digits}`. QR token is opaque; only its hash is used for scan lookup, while the encrypted token is returned to that student.
- The configured church roster has 40 branches. `20261205000001_confirmed_church_roster.sql` seeds the requested list; `20261205000003_restore_requested_churches.sql` reactivates San Antonio (`SANT`), San Pablo (`SPAB`), and Tuguegarao (`TPC`) while preserving ID counters. Registration shows active churches alphabetically.

## Main files

- Student UI/nav: `sfc_frontend/src/views/StudentDashboardView.vue`, `sfc_frontend/src/components/StudentBottomNav.vue`
- Officer UI: `sfc_frontend/src/views/OfficerDashboardView.vue`
- System Admin UI: `sfc_frontend/src/views/AdminDashboardView.vue`
- Sign-in/registration/routes: `sfc_frontend/src/views/SignInView.vue`, `RegisterView.vue`, `sfc_frontend/src/router/index.ts`
- Shared frontend data/state: `sfc_frontend/src/services/api.ts`, `sfc_frontend/src/stores/sfcStore.ts`, `sfc_frontend/src/types/sfc.ts`
- Local contract backend: `sfc_backend/local-dev-server.mjs`
- Edge Functions: `sfc_backend/supabase/functions/{register-student,login-student,student-portal,account-session,officer-accounts,officer-attendance,admin-events,admin-event-attendance,change-password}/`
- Role/event migrations: `20261205000002_officers_and_automatic_student_ids.sql`, `20261205000004_system_admin_events.sql`

## Latest work and verification

Recent commits on `development1`: `42a0a58` (Admin event attendance), `c8017ac` (Student published-event Notifications), `c906e8d` (remove demo Notifications), `7e526d7` (remove hardcoded role-dashboard data).

At `7e526d7`, `npm run build` passed (`vue-tsc -b` and Vite); Vite reported an advisory that the main JS bundle exceeds 500 kB. `node --check sfc_backend/local-dev-server.mjs` and `git diff --check` passed. No tests were added or run. Deno compilation and hosted deployment were not verified.

## Safe next steps

1. Confirm `git status` and branch before editing; stay on `development1` and push finished changes there.
2. Trace model/schema → Edge Function/local route → API type/service → Pinia store → dashboard before changing data behavior. Preserve Student/Officer/Admin access boundaries.
3. Keep student Notifications limited to published event records. Add any future notification types only after the user requests them; do not reintroduce mock/sample cards.
4. When Supabase access/tooling is available, link the correct project, apply pending migrations, deploy Edge Functions, configure secrets, then verify hosted flows. Local build success does not establish hosted readiness.
5. Run `npm run build` in `sfc_frontend/`, `node --check sfc_backend/local-dev-server.mjs`, and `git diff --check` after relevant edits. Report exactly what ran and any limitations.

## Password recovery and Resend (Dec 10, 2026)

- Sign-in's **Forgot password?** link opens `/forgot-password`, which collects the account email and calls Supabase Auth `POST /auth/v1/recover` with redirect `/reset-password`.
- Supabase's Send Email Auth Hook enforces a 30-day per-account email cooldown on all Auth recovery sends, including requests made outside the SFC UI. It claims a slot through a service-role-only RPC. `password_reset_requests` is RLS-enabled with no client access. Attempts in the cooldown get a generic empty success response and no email.
- The hook sends Auth emails through the Resend API after verifying Supabase's signed webhook. If Resend fails, it releases the cooldown row so the user can retry.
- `/reset-password` reads the one-time recovery token from the URL fragment, removes it from the address bar, and updates the password through Supabase Auth's `/auth/v1/user` endpoint. Password length follows the backend's 8–128 character validation.
- `register-student` already sends Student IDs through Resend's email API. Configure `RESEND_API_KEY` and a verified-domain `RESEND_FROM_EMAIL`; the Auth hook reuses these Edge Function secrets.
- Before deployment, allow the deployed `/reset-password` URL in Supabase Auth URL Configuration, deploy `auth-send-email` with JWT verification disabled, enable it in **Authentication → Hooks → Send Email**, and set the generated `SEND_EMAIL_HOOK_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ALLOWED_ORIGIN`, and `QR_TOKEN_SECRET` secrets. Never put Resend or Supabase service-role keys in frontend `VITE_*` variables.
- Apply `20261210000001_monthly_password_reset_limit.sql`. The local Node contract server does not send recovery emails; the flow requires Supabase Auth and the Send Email Hook.
