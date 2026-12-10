# SFC Design System

**Version:** 1.2  
**Status:** Updated to match the current landing page direction and unified CSS tokens; placeholder photography, copy, and address remain editable until SFC approval.

## 1. Purpose and identity

Design a welcoming, trustworthy, Christ-centered experience for **Students for Christ (SFC)**. The product includes a public information website and secure tools for students, SFC Officers, and System Admins. SFC is a Christian student organization/community, not a campus youth ministry.

> **Current role boundary (2026-12-09):** Student registration immediately issues and emails the Student ID without admin approval. The Student bottom bar has My QR, Notifications, History, and Profile. Notifications show only database-published events; students can open a card for details, and the feed refreshes when opened and every 60 seconds while Notifications is active. No sample identity or attendance data is shown on any role dashboard. System Admin has three menus: Officer Accounts, Events, and Settings (change own password). In Events, an Admin can open an event to see its attendance table, including student, church, check-in time, recording Officer, and QR/Manual method; provide name/ID/church search and alphabetical student/church sorting. Officer has exactly two bottom-bar menus: QR Scan and Manual Attendance. Both use published events. These current permissions supersede older screen directions below.

**Three-fold motto**
- Church Centered Life — fellowship, serving the church, and living faith in community.
- Bible Centered Life — studying, understanding, and applying Scripture.
- Christ Centered Life — placing Jesus at the center of decisions and everyday life.

**Brand qualities:** Christ-centered, welcoming, reverent but approachable, community-oriented, youthful without being childish, and clear.

**PWA app icon:** Use the SFC navy shield, gold outline, ivory cross, and gold open-book mark in `sfc_frontend/public/icons/`. The SVG is the vector source; 192×192 and 512×512 PNGs are provided for install icons. Keep the symbol centered with clear space so adaptive icon masks do not clip it.

## 2. Design principles

1. Clarity before decoration; make the next action obvious.
2. Use warm, authentic visuals and generous whitespace.
3. Express faith meaningfully, not through ornamental clutter.
4. Reuse design tokens and components consistently.
5. Design mobile-first for student and SFC Officer workflows.
6. Meet accessibility basics: contrast, keyboard access, visible focus, labels, and semantic structure.
7. Make administrative data easy to scan, search, filter, and act on.

## 3. Visual tokens

The following are our unified design tokens centralized in `sfc_frontend/src/style.css` (`@theme` and `:root` variables) so they can be updated globally.

| Token | Value | Use |
|---|---|---|
| Primary / navy 900 | `#0B162C` | Main brand, headings, primary buttons |
| Primary dark / navy 950 | `#070F1F` | Hero backdrop, dark panels, footer |
| Navy 800 / 700 | `#112240` / `#1B3159` | Hover surfaces, dark dividers |
| Accent gold (`gold-500`) | `#C8A24E` | Restrained highlights, rules, focus |
| Accent gold light (`gold-300`) | `#E4C982` | Dark-surface highlights and badges |
| Accent gold deep (`gold-600`) | `#9F7C30` | Eyebrow labels, links on light surfaces |
| Background (`cream-50`) | `#FDFCF9` | Main page background |
| Surface | `#FFFFFF` | Cards, forms, and panels |
| Soft surface (`cream-100`) | `#FAF7F0` | Secondary warm sections |
| Muted surface (`cream-200`) | `#F3EDE0` | Subtle tinted containers |
| Border (`cream-300`) | `#E7DECB` | Dividers and outlines |
| Text | `#0B162C` / `#3A465E` | Headings and body copy |
| Muted text | `#647087` | Supporting metadata and captions |
| Success | `#287A55` | Successful check-in and approvals |
| Warning | `#A66A18` | Pending approval / warnings |
| Danger | `#B54747` | Errors / destructive actions |
| Info | `#356A9A` | Informational states |

Never communicate status using color alone; include a text label and, where useful, an icon. Build dark mode only after the light theme is consistent and tested.

## 4. Typography, spacing, and shape

- Display / public headings: `Playfair Display` (serif). Use `Plus Jakarta Sans` for dense portal/admin UI headings where crisp tabular readability helps.
- Body/UI: `Plus Jakarta Sans` with system sans-serif fallback.
- Use no more than one display serif family and one UI sans family.
- Type scale: 12px metadata; 14px labels; 16px body; 18px lead text; 20–24px section/page headings; 30–48px landing-page titles.
- Line height: body 1.5–1.7; headings 1.1–1.25.
- Use a 4px spacing base: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96px.
- Main content width: about 1200px; reading width: about 720px.
- Public section spacing: 80–112px desktop and 56–72px mobile.
- Dashboard padding: 24–32px desktop and 16px mobile.
- Controls: 8px radius; cards/panels: 12–16px; large hero surfaces: up to 20–24px when needed.
- Prefer subtle borders and restrained shadows. Avoid excessive gradients, glassmorphism, glow effects, and decorative card grids.

## 5. Shared component rules

- **Navigation:** Public header shows SFC identity, section links, and sign-in. Mobile menu must be keyboard accessible. App navigation must clearly show the active section and role context.
- **Buttons:** Primary, secondary, ghost, and destructive variants. Provide hover, focus, active, disabled, and loading states. Typical heights: 32–36px small, 40–44px medium, 48–52px large.
- **Forms:** Visible labels, clear required/optional indicators, helper text, field-level errors, and mobile-friendly controls. Never use placeholders as the only labels.
- **Cards:** Group related information only; do not put every item in a card.
- **Tables:** Clear headings, pagination, relevant search/filter controls, readable rows, and loading/empty/error states. Use a deliberate mobile card-list or responsive table pattern.
- **Status labels:** Use consistent text for Pending, Approved, Rejected, Active, Checked in, Already recorded, Cancelled, and Completed.
- **Feedback:** Explain what happened and how to recover. Avoid vague error messages.

## 6. Required screen direction

### Public website
Keep this order: Header, Home/Hero, About SFC, Three-fold Motto, Vision, Mission, Location, Footer. Navigation uses `Location` (not `Mother Church`).

Hero:
- Headline: **Your SFC member space.**
- Supporting copy: “Open your event QR code, stay up to date with SFC announcements, and keep track of your attendance.”
- Actions: `Explore member tools` and `Member sign in`.

The current photography in `public/images/`, vision/mission/motto copy, and church location address are temporary placeholders and may be updated anytime once SFC finalizes official wording, approved photography, and location details. Never imply temporary stock/placeholder imagery depicts actual SFC members.

### Registration & Student dashboard
- Use one shared sign-in page: students enter Student ID, while SFC Officers and System Admins enter email; the authenticated role controls the destination.
- Registration collects Full Name, valid Email, Password, Church Branch (with explicit confirmation checkbox), and Privacy Notice consent. Issue the Student ID and QR immediately through the trusted backend, then email the ID; there is no student approval queue.
- Students sign in using their emailed Student ID (`BRANCHCODE-00001`) and password, then redirect to their dedicated Student Dashboard (`/student`).
- **Student Dashboard Navigation:** Fixed **horizontal bottom navigation bar** with four concise items:
  - **My QR** — Permanent QR pass, Student ID, branch badge, and QR download.
  - **Notifications** — Only published SFC events created by System Admin; no demo/sample notifications are shown. Event cards open to show full date, time, location, category, and description.
  - **History** — Personal attendance history and summary stats.
  - **Profile** — Read-only identity fields visually distinct from editable optional profile fields.
- Never show another student's private data, and leave bottom safe-area padding so content and toasts never hide behind the bottom bar.

### SFC Officer attendance dashboard
- Show exactly two menu items in the fixed horizontal bottom bar: **QR Scan** and **Manual Attendance**. Keep Sign out in the header, not as a third menu.
- Require a published event before either attendance method can submit. Show a clear empty state if no published events exist.
- Prioritize selected-event context, a large camera preview, start/stop controls, and a manual Student ID field.
- Clearly distinguish successful check-in, already recorded, invalid/revoked QR, ineligible student, unauthorized event, and network failure.
- Display only the minimum student information needed for identity confirmation (student name, Student ID, and church branch).
- Do not show an offline scan as confirmed attendance before the server accepts it.

### System Admin dashboard
- Provide exactly three clear menus: **Officer Accounts**, **Events**, and **Settings**.
- Officer Accounts creates and lists Officer accounts; do not add a student approval queue or broad account management.
- Events captures title, category, description, start/end, and location. Let the Admin save a draft or publish it for Officer attendance; published status must be obvious.
- Settings changes the signed-in Admin's password with current password, new password, and confirmation fields.
- Do not add attendance editing, reports, or branch management to the Admin dashboard.

## 7. Responsive, accessibility, and motion

- Test at narrow phone, tablet, laptop, and wide desktop sizes.
- Ensure touch targets are comfortably tappable, text remains readable, and tables/forms do not overflow.
- Support keyboard navigation, visible focus, meaningful headings, accessible form labels, and sufficient contrast.
- Use subtle transitions only when they improve orientation or feedback. Respect reduced-motion preferences; avoid distracting animation.

## 8. Implementation rules

- Implement reusable Vue components and centralized design tokens; do not duplicate styling per page.
- Keep visual styling separate from authorization and business logic.
- Use realistic loading, empty, error, success, and disabled states.
- Do not invent official brand assets, member photos, church details, or organizational wording.
- Validate the final UI on actual mobile devices, especially the staff camera workflow.
