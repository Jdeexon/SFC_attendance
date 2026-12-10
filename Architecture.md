# SFC System Architecture

**Version:** 1.2  
**Status:** Updated with confirmed v1 policies; provisional copy, photography, and church location details remain editable pending SFC approval.

> **Implemented scope (2026-12-09):** Roles are Student, SFC Officer (`sfc_officer`), and System Admin (`system_admin`). Students self-register, receive an emailed Student ID and QR without admin review. The System Admin has Officer Accounts, Events, and Settings menus: create Officers, create/publish events, inspect attendance by event, and change their own password. The Student bottom menu's Events item is now Notifications, showing only published events with clickable details and refreshing on entry and every 60 seconds while Notifications is open. Dashboard user/event/attendance data comes from authenticated API/database responses; demo profile and attendance content were removed. Officers have only QR Scan and Manual Attendance for published events. Older broader role plans below are superseded.

## 1. System overview

Build one responsive web application for **Students for Christ (SFC)** with four role-aware areas:
1. Public SFC website.
2. Student registration and portal.
3. SFC Officer attendance dashboard.
4. Restricted System Admin Officer-account dashboard.

SFC is a Christian student organization/community, not a campus youth ministry. The system manages students, dynamic church branches, permanent QR identities, events, attendance, announcements, and reports.

## 2. Recommended stack

| Layer | Technology | Responsibility |
|---|---|---|
| Development | Google Antigravity + VS Code | AI-assisted development and local coding |
| Source control | GitHub | Version history and collaboration |
| Frontend | Vue 3, TypeScript, Vite | Single web application |
| UI | Tailwind CSS + shared components | Responsive interface and design tokens |
| Client state/routing | Pinia, Vue Router | Shared state and role-aware routes |
| Backend/database | Supabase PostgreSQL | Relational data and transactional logic |
| Authentication | Supabase Auth | Account sign-in and identity |
| Authorization | PostgreSQL RLS | Row-level data access control |
| Server logic | Supabase Edge Functions / secure SQL functions | QR validation, ID allocation, attendance, privileged actions |
| Frontend hosting | Cloudflare Pages | Static Vue application over HTTPS |
| QR scanning | Browser camera API with a maintained QR library | Scan permanent student QR codes |
| PWA | `vite-plugin-pwa` | Installable staff experience and app-shell caching |

Cloudflare Pages hosts the frontend; Supabase hosts the database and backend services. Do not add Django, Firebase, or a VPS unless a specific requirement justifies the extra system.

## 3. Application structure

Repository layout:

```text
sfc_backend/
  .env.example
  local-dev-server.mjs   # localhost-only dev server mirroring Supabase contracts (non-production)
  package.json
  README.md
  supabase/
    config.toml
    seed.sql
    migrations/          # versioned SQL schema, RLS, triggers, and RPCs
    functions/           # Supabase Edge Functions (Deno / TypeScript)
      _shared/
      register-student/
      login-student/
      officer-accounts/
      officer-attendance/
sfc_frontend/
  src/
    assets/
    components/          # shared UI components
    layouts/             # public, student, staff, admin layouts
    router/              # routes and navigation guards
    stores/              # Pinia stores
    services/            # Supabase client and API wrappers
    features/
      public/
      auth/
      students/            # dedicated Student Dashboard (/student) with horizontal bottom navbar (My QR, Notifications, History, Profile)
      churches/
      events/
      attendance/
      staff/
      admin/
      announcements/
      reports/
    styles/              # design tokens and global styles
    types/
```

Use route guards for navigation convenience, but enforce all permissions again in Supabase RLS and trusted server functions. A hidden button or route is not a security boundary.

## 4. Core data model

Use UUID primary keys and foreign keys. Add timestamps and appropriate indexes. Names and fields below are a logical starting point; create migrations and refine them against approved registration requirements.

| Table | Key fields / purpose |
|---|---|
| `profiles` | `id` references `auth.users.id`; full name, role, account status |
| `churches` | `id`, name, unique branch code, active status, optional address |
| `students` | `id`, `profile_id`, nullable-until-approved unique `student_number`, `church_id`, `approval_status`, optional profile fields |
| `qr_credentials` | Student reference, token hash, issued/revoked timestamps and status |
| `events` | Name, description, start/end, location, status, creator |
| `event_staff` | Reserved for a future per-event assignment feature; not used by the current Officer workflow |
| `attendance` | Event, student, checker, server timestamp, method, optional notes, void/correction metadata |
| `announcements` | Title, body, published status, author profile reference, timestamps |
| `audit_logs` | Actor, action, affected record, timestamp, minimal change metadata |

Important constraints:
- `churches.branch_code` must be unique.
- `students.student_number` must be unique.
- If per-event assignment is added later, `event_staff(event_id, staff_profile_id)` must be unique. Current Officers can use any published event.
- `attendance(event_id, student_id)` must be unique to prevent repeat check-ins.
- Use indexes for student number, church, event date/status, and attendance lookups.
- Avoid storing duplicate profile details in multiple tables without a clear reason.

## 5. Dynamic church branches and Student ID generation

Church branches must be database records, **never a hardcoded list or code mapping** in frontend or backend application logic.

Each church record has an administrator-managed name and unique branch code. The confirmed current roster is:

Current confirmed roster (each branch starts at sequence 1; IDs use a five-digit minimum):

| Church branch | Branch code | First Student ID |
|---|---|---|
| 1st LPC | 1LAG | 1LAG-00001 |
| 2nd LPC | 2LAG | 2LAG-00001 |
| 3rd LPC | 3LAG | 3LAG-00001 |
| 4th LPC | 4LAG | 4LAG-00001 |
| 5th LPC | 5LAG | 5LAG-00001 |
| 6th LPC | 6LAG | 6LAG-00001 |
| 7th LPC | 7LAG | 7LAG-00001 |
| 8th LPC | 8LAG | 8LAG-00001 |
| 9th LPC | 9LAG | 9LAG-00001 |
| 10th LPC | 10LAG | 10LAG-00001 |
| 11th LPC | 11LAG | 11LAG-00001 |
| 12th LPC | 12LAG | 12LAG-00001 |
| 13th LPC | 13LAG | 13LAG-00001 |
| 14th LPC | 14LAG | 14LAG-00001 |
| Alibago | ALIB | ALIB-00001 |
| Aparri | APPR | APPR-00001 |
| Bayan | BAYN | BAYN-00001 |
| Baliuag | BALG | BALG-00001 |
| Basi | BASI | BASI-00001 |
| Bugatay | BUGY | BUGY-00001 |
| Cadaanan | CADA | CADA-00001 |
| Callao | CALL | CALL-00001 |
| Capstone | CAPS | CAPS-00001 |
| Cabasan | CABA | CABA-00001 |
| Cordova | CORV | CORV-00001 |
| Cunig | CUNG | CUNG-00001 |
| Dassun | DASS | DASS-00001 |
| Iraga | IRGA | IRGA-00001 |
| Lanna | LANA | LANA-00001 |
| Lannig | LANN | LANN-00001 |
| Liwan | LIWN | LIWN-00001 |
| Natappian | NATP | NATP-00001 |
| Parabba | PARB | PARB-00001 |
| Roma | ROMA | ROMA-00001 |
| San Antonio | SANT | SANT-00001 |
| San Pablo | SPAB | SPAB-00001 |
| Sisim | SISM | SISM-00001 |
| Tuguegarao | TPC | TPC-00001 |
| 1st Tabuk | 1TABK | 1TABK-00001 |
| 2nd Tabuk | 2TABK | 2TABK-00001 |

This is the complete 40-branch roster supplied for the current setup. Branches remain database-managed; future additions require the authorized database workflow.

ID allocation requirements:
1. Registration requires only `Full Name`, `Email`, `Password`, `Church Branch` (loaded from active `churches` records), and a Data Privacy consent checkbox, with an explicit branch confirmation step before submission.
2. Registration does not wait for System Admin review. A valid email is required because the ID is sent to it.
3. During registration, a trusted service-role SQL function atomically allocates the next sequence, assigns `BRANCHCODE-00001` formatting (five-digit minimum), marks the student approved, and issues the QR credential. The Edge Function then emails the ID.
4. Each branch has an independent sequence.
5. Use a database sequence/counter row with row locking or another atomic allocation method; never calculate `MAX(student_number) + 1` in the browser.
6. Enforce uniqueness at database level and handle concurrent registrations safely.
7. Issued Student IDs are permanent. Once at least one Student ID has been issued for a branch, lock `churches.branch_code` against edits (display name, address, and active status may still be updated without rewriting existing IDs).
8. Deactivating a branch prevents new selections but preserves existing student records and attendance history.

## 6. Authentication, roles, and security

Use Supabase Auth and link each account to one application profile. Never store plaintext passwords.
- **Students** sign in using **Student ID + password** (resolved server-side via a trusted Edge Function / secure RPC to their Supabase Auth email).
- Students, SFC Officers, and System Admins use the same `/signin` page. Students enter Student ID + password; Officers and Admins enter email + password. The authenticated profile determines the role and destination.

Current roles:
- **Student:** own profile (including completing optional profile details after sign-in), QR credential actions permitted to the student, own attendance history, and published event notifications with read-only event detail view. The portal returns only published events for this feed.
- **SFC Officer:** only two dashboard menus: QR Scan and Manual Attendance. Can view published events and submit attendance for those events. No event management or other staff features.
- **System Admin:** create/view SFC Officer accounts; create, publish, unpublish, and cancel events; change own password. No student approvals, branch management, broad account management, reports, announcements, or attendance editing.
- **Public visitor:** public pages and registration entry point only; no private data access.

Security requirements:
- Enable and test RLS for every exposed table; default to deny.
- Students can never read another student's private profile or attendance.
- Disabled accounts cannot read or update private records through the Data API; profile identity fields remain read-only.
- Student ID login applies a 15-minute cooldown after four failed password attempts for that Student ID; successful login clears the counter.
- Officers can only check in students for events whose status is published.
- Users cannot grant themselves roles or change trusted ownership fields.
- Validate authenticated caller, role, published-event status, and input inside Edge Functions/secure database functions.
- Generate trusted timestamps on the server.
- The Supabase publishable/anon key may be in the frontend only with correct RLS. Never expose `service_role`, database passwords, or private secrets in frontend code, `VITE_` variables, or GitHub.
- Keep secrets in Supabase Edge Function secrets or the relevant secure provider configuration.
- Restrict storage access if file uploads are introduced.

## 7. QR credential lifecycle

**Issuance**
1. Triggered by successful self-registration after the student selects an active church and confirms it.
2. Generate a cryptographically random, opaque token on the trusted backend.
3. Store only a secure hash of the token in `qr_credentials`.
4. Return the raw token only through the authorized issuance/portal flow and create the downloadable QR image.
5. QR data must not contain the student's name, contact details, branch code, or sequential Student ID as a secret. When scanned by authorized staff, the backend resolves and displays the student's name, Student ID, and church branch.

**Revocation/reissue**
- An authorized administrator revokes a lost or exposed QR token.
- Generate a new random token and store its hash.
- Reject the old token immediately.
- Keep the student's Student ID and attendance history unchanged.
- Record the action in the audit log.

## 8. Attendance workflow

1. SFC Officer signs in and selects any published event; there is no assignment table in this release.
2. Officer scans the student's permanent QR code.
3. The frontend sends the opaque token and event context to a trusted Edge Function.
4. The function verifies Officer identity/role, published event, token hash, QR status, and student eligibility.
5. The function inserts attendance using the authenticated staff profile and server timestamp.
6. Database uniqueness on `(event_id, student_id)` prevents duplicates, including simultaneous scans.
7. Return a minimal outcome: checked in, already recorded, invalid/revoked QR, ineligible student, unauthorized event, or retryable server/network error.

Manual fallback: Officer enters an SFC Student ID. It uses the same server-side role, eligibility, event, and duplicate checks. Store `method` as `qr` or `manual`. System Admin has no attendance editing controls.

Never trust a client-supplied checker ID, role, timestamp, or student identity without server verification. A failed network request must not be shown as confirmed attendance. Offline queue/synchronization is out of scope for the first release.

## 9. Staff PWA and camera

Build the PWA inside the existing Vue application; do not create a separate native app for the first release.
- SFC app-icon artwork exists at `sfc_frontend/public/icons/sfc-app-icon.svg` with 192×192 and 512×512 PNG exports. Manifest/service-worker integration remains to be implemented.
- Add a web app manifest, icons, service worker, and installable standalone display using `vite-plugin-pwa`.
- Use a maintained browser QR scanning library and request camera permission only when the staff member starts scanning.
- Camera access requires HTTPS and user permission. Cloudflare Pages provides HTTPS for deployed sites; test on actual staff devices and browsers.
- Cache app-shell assets where appropriate, but do not cache sensitive student records unnecessarily.
- Online server confirmation is required before displaying attendance as successful. Offline attendance is a later enhancement requiring a deliberate conflict-safe sync design.

## 10. System Admin dashboard

The dashboard has exactly three menus: **Officer Accounts**, **Events**, and **Settings**. Officer creation is enforced server-side and assigns `sfc_officer`; the client cannot choose a role. Events can be saved as drafts or published immediately. Selecting **View attendance** opens the selected event's read-only attendance table with student name/ID, church, check-in time, recording Officer, and QR/Manual method. Search supports student name, ID, and church; records sort alphabetically by student name or church. `/functions/v1/admin-event-attendance?eventId=...` verifies an active `system_admin` and returns only that event's records using the service role. Only published events appear in Officer attendance; Admin event changes are also protected by active-role checks and matching RLS policies. Settings requires the current password before updating the signed-in Admin password. No student approvals, branch management, broad account management, reports, announcements, attendance editing, or event deletion are exposed.

Do not hardcode counts or treat all authentication accounts as students. Define whether each metric includes pending, disabled, or archived records. Restrict sensitive account-level metrics to authorized administrators. Example account count query for a trusted admin context:

```sql
SELECT COUNT(*) AS total_registered_accounts
FROM auth.users;
```

Do not expose unrestricted `auth.users` access to the browser. Provide counts through a secure admin-only function/view or an appropriately protected server-side query.

## 11. Reports and audit

- Future reporting may provide authorized searchable/filterable event and attendance lists.
- Any future `.xlsx` export must limit data to the requesting role's permissions.
- For large or cross-church exports, generate the file in a trusted server-side function; do not send all records to the browser just to export them.
- Keep audit logs for Officer creation and attendance check-in. There is no student approval/rejection flow or Admin attendance correction UI.
- Ordinary application users must not edit or delete audit records.

## 12. Deployment and environment

**Frontend:** GitHub repository connected to Cloudflare Pages; typical Vite build command `npm run build`, output directory `dist`. Configure SPA fallback for Vue Router, custom domain/DNS if available, and verify HTTPS.

**Supabase:** hosts PostgreSQL, Auth, RLS, and Edge Functions. Keep schema changes in versioned SQL migrations.

Frontend `.env.example`:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Use the current Supabase publishable key format if applicable. These are public client configuration values, not secrets. Never put service-role keys or database credentials in `VITE_` variables. Add local `.env`, secrets, and database dumps to `.gitignore`; commit only empty placeholders.

## 13. Free-tier and operational limits

This architecture can start on free tiers but does not promise unlimited or production-grade availability. Before launch, review current Cloudflare and Supabase quotas, project inactivity/pause behavior, storage, bandwidth, function limits, and backup options. Monitor usage, keep independent backups/exports of important records, and test realistic attendance traffic. Upgrade managed plans if actual usage or reliability needs exceed free-tier limits.

## 14. Privacy and verification

- Collect only information SFC needs.
- Publish a privacy notice and define data retention, correction, and deletion processes.
- Do not encode personal information in QR codes or expose student lists publicly.
- Restrict records by role and church/event scope.
- Review obligations under the Philippine Data Privacy Act of 2012 (RA 10173).

Minimum tests:
- Student cannot access another student's profile or attendance.
- Staff cannot access unassigned events.
- Anonymous users cannot read private data; students cannot create attendance directly.
- Users cannot promote themselves or change trusted role fields.
- Branches can be added without code changes; branch sequences are independent and safe under concurrent registration.
- Existing Student IDs remain unchanged after branch edits/deactivation.
- Valid QR check-in succeeds once; duplicate and simultaneous scans produce only one record.
- Same QR works for separate events; revoked/invalid tokens and unauthorized staff are rejected.
- Manual check-in follows the same controls.
- Camera denial has a manual fallback; mobile layouts and HTTPS camera access are tested.
- Admin metrics reflect database values and distinguish account types.
- Service-role key is absent from frontend build output and repository.

## 15. Delivery phases

Current implementation includes student self-registration/email ID, Student portal, System Admin Officer account creation, event publishing, own-password change, and the Officer two-menu check-in dashboard. Announcements management, broad reports, account metrics, attendance editing, and PWA packaging remain out of the current Admin/Officer scope.

1. **Foundation:** inspect repository, configure Vue app, shared layouts, design tokens, public website.
2. **Database/security:** Supabase schema/migrations, Auth, profile/role model, RLS tests.
3. **Churches and students:** dynamic branch management, registration, branch-specific ID allocation, approval policy, student portal.
4. **System Admin:** create Officers; create/publish events; change own password through verified-current-password endpoint.
5. **Events and attendance:** published event selection, scanner, manual fallback, duplicate protection.
6. **Administration:** dashboard, live account metrics, student/staff/branch management, reports, Excel export, audit logs.
7. **Launch:** security and mobile testing, backup rehearsal, Cloudflare deployment, HTTPS and production verification.

## 16. Confirmed policies & remaining decisions

**Current implemented policy (2026-12-05; supersedes conflicting older roadmap text):**
- Required registration fields: Full Name, Email, Password, Church Branch (with explicit confirmation), and Privacy Notice consent; optional info added post-login.
- Registration approval: none. Student ID/QR are allocated automatically during registration and the ID is emailed.
- Shared sign-in: Student ID + password for students; email + password for SFC Officers and System Admins.
- System Admin menu includes Officer Accounts, Events, and Settings; Officer menu remains QR Scan and Manual Attendance for published events.
- Roles: Student, SFC Officer (`sfc_officer`), System Admin (`system_admin`).
- Branch codes: Locked once any Student ID has been issued for that branch.
- Attendance edits: no Admin attendance correction controls are exposed.
- Announcements: Included in v1.

**Still pending SFC confirmation (editable anytime):**
- Official logo, vision/mission/motto wording, contact details, and verified church location (current assets/copy are provisional placeholders).
- Record retention period, privacy contact person, and QR revocation authority rules.

## 17. Instructions for AI coding tools

Read this document, `PRD.md`, and `Design-system.md` before implementation. Inspect the current repository and preserve working features. Implement in small phases with migrations and tests. Never hardcode church branches or account counts. Enforce permissions in the database/backend, not only the UI. Do not invent SFC policies or claim completion without testing. Report assumptions, changed files, tests run, and unresolved decisions.
