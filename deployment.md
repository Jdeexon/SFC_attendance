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
