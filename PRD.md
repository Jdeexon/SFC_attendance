# SFC Student Registration & Attendance System

**Product Requirements Document | Version 1.3 | December 4, 2026**

## 1. Product overview

A responsive web application for **Students for Christ (SFC)** to manage student registration, church branches, events, QR-based attendance, and reports in one centralized system. SFC is a Christian student organization/community, not a campus youth ministry.

The system includes a public information website, student portal, staff attendance PWA, and administrator dashboard.

## 2. Goals

- Maintain one reliable student directory across participating churches.
- Give each student a permanent SFC Student ID and reusable QR code.
- Make event check-in fast while preventing duplicate attendance.
- Let students view their own profiles and attendance history.
- Let authorized administrators manage branches, accounts, events, and reports.
- Protect personal information and keep initial operating costs low.

## 3. Users and access roles

There are **three account roles** in version 1 (`Church Administrator` is not included in v1). Public visitors do not need an account.

| Role | Main permissions |
|---|---|
| Student | Register; once approved, sign in with Student ID; view and update permitted profile fields; view/download own QR; view own attendance history and announcements. |
| Attendance Staff | Sign in (email/password); access assigned events; scan QR or search Student ID; record attendance. |
| System Administrator | Approve/reject registrations; manage users, roles, branches, events, staff assignments, attendance (including post-event corrections/voids), announcements, reports, and system settings. |

Enforce every permission in Supabase Auth and PostgreSQL Row Level Security (RLS), not just in the interface. Students must never access another student's private records. Staff must only see the minimum information needed to check attendance.

**User counts:** The system must calculate and display live database counts on the admin dashboard: total registered students (including pending/approved breakdowns), active students, staff accounts, administrator accounts, total authenticated accounts, and active church branches. Counts must come from database queries and must never be hardcoded. Public visitors are not registered users. The actual current account count is unknown until the live Supabase database is queried.

## 4. Main requirements

### 4.1 Public website

- Header/navigation and Home section.
- About SFC, Three-fold motto (Church Centered Life, Bible Centered Life, Christ Centered Life), Vision, Mission, and Location sections.
- Student registration and sign-in links.
- Responsive and accessible on mobile and desktop.
- Current landing page photography, vision/mission copy, and church location details are provisional placeholders and can be updated at any time until SFC officially approves them.

### 4.2 Student registration, approval, and identity

- Registration requires **only**: `Full Name`, `Email`, `Password`, `Church Branch` (selected from **active branches stored in the database**), and a **Data Privacy Notice consent checkbox** (RA 10173).
- Registration must show an explicit **church branch confirmation** step before submission, clearly informing the student that their selected church branch determines their permanent Student ID prefix and church identity.
- Additional optional student profile details are completed by the student inside the Student Portal after approval and sign-in.
- Do not hardcode church names, branch codes, or the branch list in frontend or backend application logic.
- **Approval policy:** New student registrations require **System Administrator approval** (`pending` → `approved` / `rejected`).
- **Student ID allocation:** Generate the Student ID on trusted backend/database logic **upon admin approval**, never in the browser.
- Format: `{BRANCH_CODE}-{SEQUENCE}`, with a minimum five-digit, zero-padded sequence.
- Each branch has its own independent sequence. Example: `ALIB-00001`, `ALIB-00002`, `ROMA-00001`.
- Student ID must be unique, permanent, and never reused.
- Upon approval, notify the student via **email** with their newly assigned Student ID so they can sign in.
- **Student sign-in identifier:** Students sign in using their **Student ID** and password (resolved securely on the backend to their authenticated account; Attendance Staff and System Administrators sign in with email/password).
- Changing a student's branch or editing a branch name must not silently rewrite an already-issued Student ID.
- Generate a permanent QR credential for each approved student. QR content must be an opaque, unpredictable token—not a name, email, branch code, or sequential Student ID. When scanned by staff, the backend resolves and displays the student's name, Student ID, and church branch.
- Students can view and download their QR code. Lost or exposed QR credentials can be revoked and reissued.

### 4.3 Dynamic church branch management

- Store branches in a `churches` database table with a unique internal ID, branch name, unique branch code, active status, and branch-specific sequence/counter.
- Administrators can add, edit, activate, and deactivate branches through the admin dashboard without code changes or redeployment.
- Only active branches appear in new registration forms.
- Deactivating a branch must preserve its students and historical attendance.
- Branch codes must be unique, uppercase, validated, and support letters and leading digits (examples: `ALIB`, `TPC`, `1LAG`, `2LAG`).
- **Branch code immutability:** Once at least one Student ID has been issued under a branch, its `branch_code` is **locked** and cannot be edited (display name and active status remain editable).
- Allocate the next number atomically in a database transaction to prevent duplicate IDs during simultaneous approvals.
- Enforce a database unique constraint on the complete Student ID. Never calculate the next number by reading the largest existing ID and adding one.

Current confirmed church roster (each branch starts at sequence 1; Student IDs use a five-digit minimum):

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
| Sisim | SISM | SISM-00001 |
| 1st Tabuk | 1TABK | 1TABK-00001 |
| 2nd Tabuk | 2TABK | 2TABK-00001 |

### 4.4 Events and attendance

- Administrators create and manage events with name, date/time, location, and status.
- Administrators assign staff to events.
- Staff select an event they are authorized to check.
- Staff scan a student's permanent QR or search by Student ID as a fallback.
- The backend validates the QR, student status, staff authorization, and event before recording attendance.
- Store event, student, staff checker, server timestamp, and check-in method (`qr` or `manual`).
- Allow only one attendance record per student per event. Enforce this with a database unique constraint on `(event_id, student_id)`.
- Show clear outcomes: successful check-in, already checked in, invalid/revoked QR, unauthorized event, or network/server error.
- Do not show attendance as confirmed until the server successfully saves it.
- The same permanent QR must work at different events.
- **Post-event corrections:** System Administrators may manually add, correct, or void attendance records after an event ends, with every change recorded in `audit_logs`.

### 4.5 Student dashboard (portal)

- Dedicated Student Dashboard route (`/student`) with a fixed **horizontal bottom navigation bar** containing four short menu items: **My QR**, **Events**, **History**, and **Profile**.
- **My QR:** View/download own permanent QR code and Student ID (`BRANCHCODE-00001`).
- **Events:** View upcoming SFC events and published SFC announcements.
- **History:** View own attendance history.
- **Profile:** View read-only identity fields (Full Name, Student ID, Church Branch) and complete/update optional profile fields after approval/sign-in.
- No access to other students' records.

### 4.6 Announcements

- System Administrators can create, edit, publish, archive, or delete community announcements.
- Authenticated members (students and staff) can view published announcements inside the portal (and optionally public/general notices if marked public).

### 4.7 Admin dashboard and reports

- Live summary counts for students (pending/approved), staff, administrators, authenticated accounts, active branches, events, announcements, and attendance.
- Review and approve/reject pending student registrations (triggering atomic Student ID allocation, QR issuance, and approval email).
- Create and view Attendance Staff accounts. Staff use email/password on the same sign-in page as students and administrators; the authenticated role controls portal access.
- Search/filter students by name, Student ID, branch, and status.
- Manage accounts, roles, branches, events, staff assignments, announcements, and attendance (including post-event voids/corrections) according to permissions.
- View attendance by event, date, and church branch.
- Export authorized attendance reports to `.xlsx`.
- Keep audit logs for sensitive actions such as registration approval/rejection, role changes, branch edits, QR revocation, and attendance corrections/voids.

## 5. Technical direction

- Frontend: Vue 3, TypeScript, Vite, Tailwind CSS, Pinia, and Vue Router.
- Staff experience: installable Progressive Web App (PWA) within the same Vue application.
- Backend/database/authentication: Supabase Edge Functions/PostgreSQL/Supabase Auth.
- Hosting: Cloudflare Pages for the frontend; Supabase for backend services and database.
- QR scanning: browser camera scanning library compatible with mobile browsers.
- Require HTTPS and camera permission for scanning.
- Cache app assets for PWA usability, but online server confirmation is required for attendance in the first release. Offline attendance queueing is out of scope for version 1.

## 6. Core data entities

- `profiles`: authenticated user profile and role.
- `students`: student record, church reference, Student ID, status.
- `churches`: dynamic branch names, unique codes, active status, and independent counters.
- `events`: event details and status.
- `event_staff`: event-to-staff assignments.
- `attendance`: event, student, checker, timestamp, and method; unique `(event_id, student_id)`.
- `qr_credentials`: token hash, issue/revocation status, and timestamps (or equivalent secure structure).
- `announcements`: community announcements, author, publish status, and timestamps.
- `audit_logs`: important administrative and security actions.

Use foreign keys, indexes, constraints, and migrations. Link application profiles to Supabase Auth user IDs. Do not expose private QR tokens or privileged credentials.

## 7. Security, privacy, and reliability

- Enable and test RLS on every exposed table; default to deny.
- Never place the Supabase `service_role` key in frontend code or `VITE_` variables.
- Keep secrets in server-side environment variables.
- Validate registration, ID allocation, QR check-in, and privileged changes on trusted backend/database logic.
- Use HTTPS, input validation, rate limiting/abuse protection, and least-privilege access.
- Collect only information SFC needs; provide an appropriate privacy notice and consent/notice process.
- Follow applicable Philippine Data Privacy Act requirements (RA 10173), subject to organizational review.
- Paginate large lists, index common filters, and avoid loading the full student database into the browser.
- Define backup, recovery, and retention procedures before production use. Review free-tier limits and inactivity policies.

## 8. First-release acceptance criteria

1. Students can register and select an active branch loaded from the database.
2. Student IDs are generated with the correct branch prefix and independent sequence.
3. Administrators can add a new branch and code without changing application source code.
4. Concurrent registrations cannot receive duplicate Student IDs.
5. Students can sign in and view/download their permanent QR.
6. Staff can access assigned events and check in students by QR or Student ID.
7. Duplicate check-ins for the same event are rejected by the database.
8. A student's QR works at multiple events and can be revoked/reissued.
9. Students can view only their own attendance history.
10. Administrators can view live user counts, manage records, and export attendance reports.
11. Unauthorized access is blocked by backend authorization and RLS.
12. Staff PWA works over HTTPS on supported mobile browsers; attendance is confirmed only after server success.

## 9. Decisions confirmed & remaining items

**Confirmed policies:**
- Required registration fields: Full Name, Email, Password, Church Branch (with explicit confirmation), and Privacy Notice consent; optional info added after sign-in.
- Approval & ID allocation: Admin approval required; `{BRANCH_CODE}-{SEQUENCE}` Student ID allocated upon approval and sent via email.
- Shared sign-in identifier: Student ID + password for students; email + password for Attendance Staff and System Administrators. The backend profile determines the role.
- System Administrators create Attendance Staff accounts; event assignment and attendance scanning remain future work.
- Roles in v1: Student, Attendance Staff, System Administrator (`Church Administrator` removed).
- Branch codes: Locked once any Student ID has been issued for that branch.
- Attendance edits: Admins can void or manually add/correct attendance after an event (audit-logged).
- Announcements: Included in v1.

**Still pending SFC final confirmation (editable anytime):**
- Official SFC logo, vision/mission/motto wording, contact details, and verified church location address (current assets/copy are provisional).
- Data retention period, QR revocation authority rules, and official Data Privacy contact person/email.

## 10. Instructions for AI development tools

Read this PRD together with `Design-system.md` and `Architecture.md`. Inspect the existing repository before changing files. Implement incrementally and use database migrations. Do not hardcode branches, user counts, roles, or other database-managed records. Preserve existing functionality unless a change is required. Test RLS, role access, branch management, concurrent ID generation, QR revocation, and duplicate attendance. Never claim a feature is complete until it has been implemented and tested.
