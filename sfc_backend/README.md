# SFC Backend (Supabase)

Backend database migrations, seed data, and Edge Functions for **Students for Christ (SFC)**.

## Directory Layout

```text
sfc_backend/
  .env.example
  local-dev-server.mjs   # Localhost-only dev server (no Docker needed)
  package.json
  README.md
  supabase/
    config.toml
    seed.sql
    migrations/
      20261204000001_initial_auth_and_registration.sql
      20261204000002_student_portal_content.sql
      20261205000001_confirmed_church_roster.sql
    functions/
      deno.json
      _shared/
        cors.ts
        crypto.ts
        supabase.ts
      register-student/
        index.ts
      login-student/
        index.ts
      approve-student/
        index.ts
      admin-registrations/
        index.ts
      account-session/
        index.ts
      staff-accounts/
        index.ts
      student-portal/
        index.ts
```

## Localhost Development (Fastest Start — No Docker Required)

Run the local development server from `sfc_backend/`:

```bash
npm run dev
```

It listens on http://127.0.0.1:54321, persists local state in the gitignored .local-dev-db.json, seeds 37 confirmed church branches, and creates the local-only System Administrator account admin@sfc.local / Admin12345!. Admins can approve registrations and create attendance staff accounts.

> **Important:** `local-dev-server.mjs` is strictly for localhost development before connecting to Supabase. Production uses `sfc_backend/supabase/` (PostgreSQL + RLS + Supabase Auth + Edge Functions).

## Current Coverage (Accounts, Registration, Login & Student Portal)

1. **`20261204000001_initial_auth_and_registration.sql`**
   - Creates `churches`, `profiles`, `students`, `qr_credentials`, and `audit_logs`.
   - Enforces three v1 roles: `student`, `attendance_staff`, `system_admin`.
   - Locks `churches.branch_code` once at least one Student ID has been issued for that branch.
   - Enables Row Level Security (RLS) on every exposed table and restricts `qr_credentials` token hashes/encrypted payloads from direct client `SELECT`s.
   - Provides `public.approve_student_and_issue_qr(...)` (callable only by `service_role`) to atomically allocate `{BRANCH_CODE}-{SEQUENCE}` and issue the student's QR credential upon admin approval.
2. **`register-student`** (`POST /functions/v1/register-student`)
   - Validates `fullName`, `email`, `password`, active `churchId`, `branchConfirmed`, and `privacyConsent`.
   - Creates a Supabase Auth user, `profiles` row, and `pending` `students` row (with rollback on failure).
3. **`login-student`** (`POST /functions/v1/login-student`)
   - Accepts `studentId` (`BRANCHCODE-00001`) + `password` for approved, active students.
   - Resolves the student's auth account server-side and returns a standard Supabase Auth session.
   - Note: `attendance_staff` and `system_admin` sign in via standard Supabase Auth email + password.
4. **`approve-student`** (`POST /functions/v1/approve-student`)
   - Requires an active `system_admin` JWT.
   - Approves or rejects a pending student registration; on approval, generates an opaque random QR token, hashes + encrypts it, calls `approve_student_and_issue_qr`, and emails the assigned Student ID via Resend (when `RESEND_API_KEY` is configured).
5. **`admin-registrations`** (`GET /functions/v1/admin-registrations`)
   - Requires an active System Administrator session and returns only pending student registrations for the admin review screen.
6. **`20261204000002_student_portal_content.sql`**
   - Adds events, announcements, and attendance records with student-scoped attendance reads and published-content policies.
7. **`student-portal`** (`GET/PATCH /functions/v1/student-portal`)
   - Returns only the authenticated student's identity, active QR credential, published events and announcements, and own attendance history.
   - Saves only optional profile fields for the authenticated approved student. The local development server supports the same profile update contract.

Event/announcement management, staff event assignments, and the staff attendance check-in workflow are not implemented yet; the student portal shows honest empty states until records are published/recorded.

## Required Edge Function Secrets

Configure these in Supabase (`Dashboard → Edge Functions → Secrets` or `supabase secrets set`):

- `QR_TOKEN_SECRET`: random secret (at least 16 characters; recommended 32+ bytes) used to encrypt permanent QR tokens at rest.
- `RESEND_API_KEY` *(optional)*: API key for sending approval emails containing the assigned Student ID.
- `RESEND_FROM_EMAIL` *(optional)*: verified sender address for Resend.
- `ALLOWED_ORIGIN` *(optional)*: comma-separated frontend origins for CORS (e.g., `http://localhost:5173,https://your-site.pages.dev`).


## Shared sign-in and staff accounts

- GET /functions/v1/account-session resolves the authenticated profile role for email sign-in and session restoration.
- GET/POST /functions/v1/staff-accounts is restricted to active System Administrators. It lists staff accounts or creates an Auth user and attendance_staff profile, then records an audit event.
- Students use Student ID/password; Attendance Staff and System Administrators use email/password on the shared sign-in page.
- The staff portal currently confirms account access only. Event assignment and attendance scanning remain future work.
