# SFC handoff for the next AI

## Project

SFC is a Vue 3 + TypeScript + Vite frontend with a Supabase/PostgreSQL backend and a localhost-only Node development server. The product is for Students for Christ across local churches. Read `PRD.md`, `Architecture.md`, and `Design-system.md` before expanding behavior; model permissions and branch rules are defined there.

## What Gemini Hydrogen (`development1`) delivered

- Public SFC landing page and a student sign-in/demo flow.
- Student dashboard at `/student` with a fixed horizontal bottom bar: **My QR**, **Events**, **History**, **Profile**.
- Supabase registration, student-ID login, administrator approval, and QR issuance backend functions; local backend equivalents for registration/login/approval.
- Initial schema, branch seed data, and design/product Markdown.
- It did **not** add a student registration screen or route. Sign-in was the only real member entry screen.

## Work completed in this workspace

- Added student portal API and migration for event, announcement, and attendance records. Portal data is scoped to the authenticated student; the server owns the student identity and only allows optional profile fields to be updated.
- Added session restoration, profile persistence, real portal data loading, and honest empty states. Demo content remains confined to the explicit demo preview.
- Added registration screen at `/register`, active branches loaded from the backend, required branch confirmation, privacy notice/consent, field validation, pending-submission confirmation, and API error feedback.
- Linked registration from the public hero, desktop/mobile navigation, and sign-in page.
- Made sign-in role-aware: students use Student ID; attendance staff and system administrators use email/password on the same sign-in page. Added /admin registration review and protected account administration.
- Updated frontend env example for Supabase URL/publishable key and documented student portal backend coverage.
- Added this handoff file.

## Useful files

- Frontend routes: `sfc_frontend/src/router/index.ts`
- Registration UI: `sfc_frontend/src/views/RegisterView.vue`
- Sign-in UI: `sfc_frontend/src/views/SignInView.vue`
- Public navigation/CTA: `sfc_frontend/src/components/Navbar.vue`, `HeroSection.vue`
- Student dashboard/navigation: `sfc_frontend/src/views/StudentDashboardView.vue`, `StudentBottomNav.vue`
- API and types: `sfc_frontend/src/services/api.ts`, `sfc_frontend/src/types/sfc.ts`
- Store/session: `sfc_frontend/src/stores/sfcStore.ts`
- Local backend: `sfc_backend/local-dev-server.mjs` (`npm run dev` from `sfc_backend`; local admin `admin@sfc.local` / `Admin12345!`)
- Supabase student portal: `sfc_backend/supabase/functions/student-portal/index.ts`
- Supabase schema: `sfc_backend/supabase/migrations/20261204000001_initial_auth_and_registration.sql` and `20261204000002_student_portal_content.sql`
- Product decisions: `PRD.md`, `Architecture.md`, `Design-system.md`

## Contracts and current limits

- Registration submits `fullName`, `email`, `password`, `churchId`, `branchConfirmed`, and `privacyConsent` to `POST /functions/v1/register-student`. Branch options come from active `churches` records (`GET /rest/v1/churches`).
- Admin approval is required before Student ID/QR issuance and student sign-in.
- Student portal endpoint is `GET/PATCH /functions/v1/student-portal`; PATCH accepts optional contact/school/profile fields only.
- Events, announcements, and attendance tables/read policies now exist. The admin page currently covers registration approvals only; event/content management, staff check-in/scanning, and attendance writes are not yet implemented. Do not claim those workflows are complete.
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Supabase. For local work, backend defaults to `http://127.0.0.1:54321`; start it from `sfc_backend` and run the frontend from `sfc_frontend`.
- Frontend dependencies were installed with `npm ci`; `npm run build` passes, including `vue-tsc` and Vite production build (last run after admin sign-in/dashboard changes). Local backend `node --check` and `git diff --check` also passed. No frontend tests were run. npm reported 3 moderate audit findings and warned that install scripts for `esbuild` and `vue-demi` were not approved; inspect these if runtime tooling behaves unexpectedly.

## Handoff caution

There are uncommitted source, migration, and Markdown changes on development1 for the confirmed church roster. The saved local database is gitignored. Inspect Git status and the diff before editing; preserve these changes. Keep registration fields minimal, branch options database-driven, and student read/write access self-scoped.


## Latest update: confirmed church roster

- The user supplied the complete 37-branch roster and codes. The canonical list is recorded in PRD.md and Architecture.md; registration options and Student ID prefixes come from database records.
- Added idempotent Supabase migration sfc_backend/supabase/migrations/20261205000001_confirmed_church_roster.sql and updated sfc_backend/supabase/seed.sql.
- Updated the localhost seed in sfc_backend/local-dev-server.mjs and applied the roster to ignored local database sfc_backend/.local-dev-db.json. Existing rows are retained; former placeholder-only branches SPAB, SANT, and TPC are inactive. No student records were present when updated.
- All listed branches start at sequence 1. The system formats IDs with at least five digits (for example, APPR-00001, although the supplied Aparri example used four digits).
- The migration is ready for the connected Supabase database; apply it with the project migration workflow before the hosted database reflects the roster.


## Registration church picker

- Registration now uses a searchable combobox; options are alphabetically sorted by church name and show names only.
- Selecting a branch still stores its database ID and uses its branch code internally for approval and Student ID generation. The registration confirmation UI does not display the code.
- Keyboard support: Arrow keys move through results, Enter selects, and Escape closes the list.

- Church confirmation is an inline checkbox shown after a branch is selected; changing the search selection clears the check.

## Staff accounts and shared sign-in

- The shared /signin page resolves email account roles from the authenticated backend profile; email login no longer assumes every user is an administrator.
- System administrators can create and view attendance staff accounts from the Admin Dashboard. Creation is enforced by the local admin-only endpoint or protected Supabase staff-accounts Edge Function; the server assigns attendance_staff and never accepts a role from the client.
- Added account-session role lookup, staff login restoration, a role-guarded /staff landing page, and the local backend equivalent.
- Staff use email/password. The admin sets an initial password and shares it securely. Student login remains Student ID/password.
- The staff landing page is informational: event assignments, QR scanning, and attendance writes are still unimplemented.
- The saved local database still has only its seeded System Administrator; no student or staff accounts were created during this change. The frontend build and local backend syntax check passed. Supabase Edge Functions were added to source but not deployed because this checkout has no linked Supabase project, credentials, or Deno CLI.
