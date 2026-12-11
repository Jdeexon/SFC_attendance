# SFC Deployment Summary

## How Deployment Was Performed
- **Not through Git:** Cloudflare Pages was deployed via **Direct Upload** of the local `sfc_frontend/dist` build output (from local branch `development1` working tree, including uncommitted PWA/UI changes and pre-deploy fixes).
- **Supabase** was provisioned and deployed directly via Supabase MCP (migrations + Edge Functions).

---

## 1. Supabase Backend (`sfc-portal`)
- **Project Ref:** `pwfggdnfmxbyduqhfsqq`
- **Region:** `ap-southeast-1`
- **API URL:** `https://pwfggdnfmxbyduqhfsqq.supabase.co`
- **Database Migrations Applied (9):**
  1. `initial_auth_and_registration`
  2. `student_portal_content`
  3. `confirmed_church_roster`
  4. `officers_and_automatic_student_ids`
  5. `restore_requested_churches`
  6. `system_admin_events`
  7. `harden_self_service_access`
  8. `events_updated_at_trigger`
  9. `monthly_password_reset_limit`
- **Edge Functions Deployed (10):**
  - `verify_jwt = false`: `auth-send-email`, `register-student`, `login-student`
  - `verify_jwt = true`: `account-session`, `student-portal`, `officer-accounts`, `officer-attendance`, `admin-events`, `admin-event-attendance`, `change-password`

---

## 2. Cloudflare Pages Frontend (`sfc-portal`)
- **Production URL:** https://sfc-portal-f5f.pages.dev
- **Deployment URL:** https://4aaabc5d.sfc-portal-f5f.pages.dev
- **Build Env Vars Used:**
  - `VITE_SUPABASE_URL=https://pwfggdnfmxbyduqhfsqq.supabase.co`
  - `VITE_SUPABASE_ANON_KEY=<project publishable key>`
- **Uploaded Assets:** 13 static files from `sfc_frontend/dist`.

---

## 3. Code Changes Applied Locally (`development1`, uncommitted)
- `sfc_frontend/src/services/api.ts`: Prevented the Axios request interceptor from overwriting an explicit `Authorization` header (fixes recovery token override on password reset).
- `sfc_frontend/src/views/ResetPasswordView.vue`: Cleared Pinia auth state via `store.logoutStudent()` after reset, added password visibility toggles, upfront `8–128` character hint, and a **Request a new reset link** CTA on invalid/expired links.
- `sfc_frontend/src/views/ForgotPasswordView.vue`: Added admin fallback guidance and a **Return to sign in** CTA on the confirmation screen.
- `sfc_frontend/tsconfig.app.json` & `sfc_frontend/tsconfig.node.json`: Scoped `types` so `vue-tsc -b` ignores stray `@types/*` in parent directories.
- `sfc_backend/supabase/functions/_shared/email.ts`, `register-student/index.ts`, `auth-send-email/index.ts`, `.env.example`: Added Brevo transactional email support (`BREVO_API_KEY` + `BREVO_FROM_EMAIL`) with Resend fallback.

---

## 4. Required Dashboard / Post-Deploy Configuration
- **Supabase Auth → URL Configuration:**
  - Site URL: `https://sfc-portal-f5f.pages.dev`
  - Redirect URLs: `https://sfc-portal-f5f.pages.dev/reset-password`
- **Supabase Auth → Hooks → Send Email:**
  - HTTPS hook pointing to `https://pwfggdnfmxbyduqhfsqq.supabase.co/functions/v1/auth-send-email`
- **Supabase Edge Functions → Secrets:**
  - `QR_TOKEN_SECRET`, `SEND_EMAIL_HOOK_SECRET`, `ALLOWED_ORIGIN=https://sfc-portal-f5f.pages.dev`
  - `BREVO_API_KEY` + `BREVO_FROM_EMAIL` (or `RESEND_API_KEY` + `RESEND_FROM_EMAIL`)
- **Pending Redeploy (after Brevo code update):**
  ```powershell
  cd sfc_backend
  npx supabase login
  npx supabase link --project-ref pwfggdnfmxbyduqhfsqq
  npx supabase functions deploy register-student --no-verify-jwt
  npx supabase functions deploy auth-send-email --no-verify-jwt
  ```
- **Git:** Commit and push local `development1` changes when ready.
---

# SFC Portal Deployment Guide

Short, end-to-end deployment runbook for **Students for Christ (SFC)** (`sfc_frontend/` Vue 3 + Vite PWA, `sfc_backend/` Supabase Postgres + Edge Functions).

---

## 1. Prerequisites

- **Supabase** project (hosted) + [Supabase CLI](https://supabase.com/docs/guides/cli) (`supabase login`)
- **Transactional Email**: **Brevo** (recommended when no custom domain is available; verify sender email in Brevo) or **Resend** (requires verified domain + SPF/DKIM DNS records)
- **Frontend Host**: Any static/SPA host (e.g., Vercel, Netlify, Cloudflare Pages) serving `sfc_frontend/dist/`
- **Node.js** (for building `sfc_frontend/`)

---

## 2. Database Migrations & Seed (`sfc_backend/`)

From `sfc_backend/`:

```bash
supabase link --project-ref <YOUR_PROJECT_REF>
supabase db push
```

- Applies all migrations in `supabase/migrations/` (auth/registration, student portal, 40-church roster, officers & atomic `CODE-00001` Student ID/QR issuance, system admin events, hardened RLS, and 30-day password reset cooldown).
- If the church roster is not yet populated in the target DB, run `supabase/seed.sql` via the Supabase SQL Editor to upsert the 40 active church branches.
- **First System Admin**: Create the initial `system_admin` user in Supabase Auth (Dashboard → Authentication → Users) and set their `profiles.role = 'system_admin'` in SQL (never ship `admin@sfc.local` from local dev).

---

## 3. Edge Function Secrets

Set secrets on the hosted project (never commit real values or put `service_role` keys in `sfc_frontend/`):

```bash
supabase secrets set \
  QR_TOKEN_SECRET="<32-byte-random-base64-or-hex>" \
  BREVO_API_KEY="<your-brevo-api-key>" \
  BREVO_FROM_EMAIL="SFC Portal <your-verified-sender@example.com>" \
  ALLOWED_ORIGIN="https://your-frontend-domain.com"
```

Optional / additional secrets:
- `BREVO_FROM_NAME` — fallback sender name if `BREVO_FROM_EMAIL` is a bare email address (defaults to `SFC Portal`).
- `RESEND_API_KEY` + `RESEND_FROM_EMAIL` — fallback email provider in `supabase/functions/_shared/email.ts` if Brevo is not configured.
- `ALLOWED_ORIGIN` — comma-separated list of allowed frontend origins for CORS (include `http://localhost:5173` only if testing against hosted Supabase locally).
- `SEND_EMAIL_HOOK_SECRET` — added in **Step 5** after enabling the Auth Hook.

---

## 4. Deploy Supabase Edge Functions

From `sfc_backend/`:

```bash
# Public / custom-verified entrypoints (verify_jwt = false in supabase/config.toml)
supabase functions deploy register-student --no-verify-jwt
supabase functions deploy login-student --no-verify-jwt
supabase functions deploy auth-send-email --no-verify-jwt

# Authenticated role endpoints (verify_jwt = true)
supabase functions deploy student-portal
supabase functions deploy account-session
supabase functions deploy officer-accounts
supabase functions deploy officer-attendance
supabase functions deploy admin-events
supabase functions deploy admin-event-attendance
supabase functions deploy change-password
```

> **Note:** Legacy endpoints (`approve-student`, `admin-registrations`, `staff-accounts`) return HTTP `410` and do not need to be deployed.

---

## 5. Supabase Auth & Send Email Hook

In **Supabase Dashboard → Authentication**:

1. **Providers → Email**: Keep public signups disabled (`enable_signup = false` in `config.toml`); students register exclusively via `register-student`.
2. **URL Configuration**:
   - **Site URL**: `https://your-frontend-domain.com`
   - **Redirect URLs**: Add `https://your-frontend-domain.com/reset-password`
3. **Hooks → Send Email**:
   - Enable the **Send Email** hook pointing to the deployed `auth-send-email` Edge Function URL.
   - Copy the generated hook signing secret and set it:
     ```bash
     supabase secrets set SEND_EMAIL_HOOK_SECRET="<generated-hook-secret>"
     ```
   - `auth-send-email` verifies the webhook signature, enforces the 30-day per-account recovery cooldown (`password_reset_requests`), and sends via Brevo/Resend.

---

## 6. Frontend Build & Hosting (`sfc_frontend/`)

Configure build-time environment variables on your host (or `sfc_frontend/.env.production`):

```env
VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
```

> Leave `VITE_API_BASE_URL` unset in production so `src/services/api.ts` targets `VITE_SUPABASE_URL` instead of `http://127.0.0.1:54321`.

Build output:

```bash
cd sfc_frontend
npm ci
npm run build   # runs vue-tsc -b && vite build -> dist/
```

Hosting requirements:
- **Output directory**: `sfc_frontend/dist`
- **SPA Routing**: Configure a rewrite/fallback so all non-file routes (e.g. `/signin`, `/register`, `/reset-password`, `/admin`, `/officer`, `/student`) serve `/index.html`.
- **PWA Assets**: `public/manifest.webmanifest`, `public/sw.js`, and `public/icons/*` are copied to `dist/` automatically; HTTPS is required for Service Worker registration.

---

## 7. Post-Deploy Verification Checklist

- [ ] **Student Registration** (`/register`): Submit a test registration → verify Student ID (`CODE-00001`) email arrives via Brevo/Resend.
- [ ] **Student Sign-In & Portal** (`/signin`): Sign in with the issued Student ID + password → confirm QR code renders and Notifications load published events.
- [ ] **Admin & Officer Flow**: Sign in as `system_admin` → create & publish an event → create an `sfc_officer` → sign in as Officer and check in the test student via QR or Student ID → verify attendance appears in Admin Event Attendance.
- [ ] **Password Recovery** (`/forgot-password` → `/reset-password`): Request reset → verify email arrives and password updates; repeat request to confirm 30-day cooldown behavior.
