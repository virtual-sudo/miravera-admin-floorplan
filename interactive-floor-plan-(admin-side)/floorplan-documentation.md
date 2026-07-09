# VSPH Interactive Floor Plan Platform — Documentation

This document describes the complete system: the **Admin App** (property companies manage floor plans) and the **Client Viewer** (public, read-only site for brokers/tenants). Both apps share a single Supabase backend and together form one multi-tenant SaaS platform.

- **Admin App repo:** `interactive-floor-plan-(admin-side)`
- **Client Viewer repo:** `interactive-floor-plan-(client-side)`
- **Backend:** Supabase (Postgres + Auth + Realtime + Storage), shared by both apps

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture](#2-architecture)
3. [Multi-Tenant Data Model](#3-multi-tenant-data-model)
4. [Admin App](#4-admin-app)
5. [Client Viewer App](#5-client-viewer-app)
6. [Database Schema](#6-database-schema)
7. [Security Model (RLS)](#7-security-model-rls)
8. [Authentication Flows](#8-authentication-flows)
9. [Publishing Pipeline](#9-publishing-pipeline)
10. [Realtime Sync](#10-realtime-sync)
11. [Export & Reporting](#11-export--reporting)
12. [Environment Variables](#12-environment-variables)
13. [Local Development](#13-local-development)
14. [Deployment](#14-deployment)
15. [Known Limitations](#15-known-limitations)

---

## 1. System Overview

The platform lets a property/leasing company:

1. Sign up and get approved as a tenant.
2. Draw an interactive floor plan on top of an uploaded blueprint image.
3. Manage units (leasing status, rent, tenant info, utilities).
4. Publish a public, read-only viewer link (`/v/:slug`) for that company only.
5. Share that link with brokers or tenants, who can search, filter, compare units, and export reports — with live, always-current data.

```mermaid
flowchart LR
  Admin["Admin App\n(company staff)"] -->|"draw / edit / save"| DB[(Supabase\nPostgres + Auth + Storage)]
  Admin -->|"publish"| DB
  DB -->|"realtime"| Admin
  Visitor["Client Viewer visitor\n(broker / tenant)"] -->|"/v/:slug"| Viewer["Client Viewer App"]
  Viewer -->|"read-only fetch"| DB
  DB -->|"realtime"| Viewer
```

**One admin per company.** Each company has a single owning auth user (`companies.auth_user_id`). There is no team/role system — this is an intentional simplification.

---

## 2. Architecture

Both apps are independent Vite + React 19 + TypeScript single-page apps that share the same Supabase project and a similar "luxury" design system (ink/cream dark UI, cream/light canvas for the map).

| | Admin App | Client Viewer |
|---|---|---|
| **Purpose** | Internal editor for property companies | Public read-only viewer |
| **Auth** | Full (email/password + Google OAuth + approval gate) | None — public access via slug |
| **Hosting** | Express server (`server.ts`) serving Vite build | Static SPA (Firebase Hosting) |
| **Entry route** | `/` (protected), `/login`, `/register`, etc. | `/v/:slug`, `/` (landing) |
| **Writes to DB** | Yes (bays, units, floors, company) | No — read-only |
| **Dev port** | `3000` | `3001` |
| **Preview port** | `4174` | `4175` |

### Tech stack (shared)

- **React 19** + **TypeScript** + **Vite 6**
- **Tailwind CSS 4** with a custom "luxury" token set (`ink`, `ink-elevated`, `cream`, `cream-muted`, `ink-border`, `canvas`)
- **motion** (Framer Motion successor) for animation
- **@supabase/supabase-js** for all DB/auth/realtime/storage access
- **jsPDF** for branded PDF report generation (`src/utils/pdfReportTheme.ts` in both apps)
- **xlsx** for Excel export
- **lucide-react** for icons

### Repository layout (Admin)

```
interactive-floor-plan-(admin-side)/
├── server.ts                        # Express host (dev: Vite middleware, prod: static + security headers)
├── src/
│   ├── main.tsx                     # AuthProvider + BrowserRouter entry
│   ├── AppRouter.tsx                # All auth + app routes
│   ├── App.tsx                      # Data orchestration: load/save/publish/realtime
│   ├── contexts/AuthContext.tsx     # Session, company, hierarchy bootstrap
│   ├── components/
│   │   ├── InteractiveMap.tsx       # Core SVG map editor (draw, inspector, PDF, heatmaps)
│   │   ├── FloatingComparisonPanel.tsx
│   │   ├── LiveActivityFeed.tsx
│   │   ├── OverallMetrics.tsx
│   │   ├── TableSetupGuide.tsx
│   │   ├── ui/ (LuxuryButton, LuxuryCard, LuxuryInput, LuxuryPill)
│   │   └── auth/ (LoginPage, RegisterPage, ForgotPasswordPage, PendingApprovalPage,
│   │              RejectedPage, ProtectedRoute, OAuthButtons, AuthCallbackPage, OAuthCompletePage)
│   └── utils/
│       ├── companyAuth.ts           # Register / sign-in / sign-out / OAuth
│       ├── companyHierarchy.ts      # Fetch/seed property → building → floors
│       ├── supabaseQueries.ts       # Fetch/delete bays & units
│       ├── supabaseSaveAdvanced.ts  # Chunked upsert + orphan deletes
│       ├── floorStorage.ts / floorSave.ts  # Supabase Storage for blueprint images
│       ├── publishViewer.ts         # Slug generation + publish flag update
│       ├── supabaseRealtime.ts      # Realtime channel subscriptions
│       ├── authErrors.ts            # Friendly error mapping, email validation
│       ├── sessionValidation.ts     # Detects/handles stale JWTs
│       ├── pdfReportTheme.ts        # Shared ink/cream PDF theme
│       └── excelExport.ts
└── supabase/                        # SQL migrations + edge function (see §6)
```

### Repository layout (Client Viewer)

```
interactive-floor-plan-(client-side)/
├── src/
│   ├── main.tsx                     # Router entry: /v/:slug and catch-all HomePage
│   ├── ViewerApp.tsx                # Main viewer shell (company-scoped)
│   ├── pages/
│   │   ├── ViewerRoute.tsx          # Resolves slug → company → renders ViewerApp
│   │   └── HomePage.tsx             # Landing page for bare domain visits
│   ├── components/
│   │   ├── InteractiveMap.tsx       # Read-only SVG map (zoom/pan, heatmaps, tooltips)
│   │   ├── AppToolbar.tsx           # Search + type/status filters
│   │   ├── FloatingComparisonPanel.tsx  # Up to 3-unit comparison
│   │   ├── OnboardingTour.tsx / HelpGuideModal.tsx / ErrorBanner.tsx
│   │   └── ui/ (Luxury* design system, shared visual language with Admin)
│   └── utils/
│       ├── companyResolver.ts       # Slug → published company lookup
│       ├── companyQueries.ts        # Company-scoped fetch of bays/units/floors
│       ├── bayFilters.ts, roomSpecs.ts, bayGeometry.ts
│       ├── excelExport.ts, pdfReportTheme.ts
│       ├── vistaEmbed.ts            # 3DVista iframe embed bridge
│       └── useSupabaseRealtime.ts
└── public/vista-panorama-bridge.js  # postMessage bridge script for 3D tour embeds
```

---

## 3. Multi-Tenant Data Model

Every company is an isolated tenant sharing the same database and codebase — no per-customer deployment is required.

```mermaid
erDiagram
  COMPANIES ||--|| PROPERTIES : owns
  PROPERTIES ||--o{ BUILDINGS : contains
  BUILDINGS ||--o{ FLOORS : contains
  COMPANIES ||--o{ BAYS : "scopes (company_id)"
  COMPANIES ||--o{ COMMERCIAL_UNITS : "scopes (company_id)"
  FLOORS ||--o{ BAYS : "floor_id"
  BAYS ||--o| COMMERCIAL_UNITS : "matched by id/code"
```

- **`companies`** — tenant root. One row per signed-up company, one `auth_user_id` per company (single admin).
- **`properties`** — one property per company (current UI assumes a single property/building; schema allows more).
- **`buildings`** — belongs to a property.
- **`floors`** — belongs to a building; stores the uploaded blueprint image URL and canvas dimensions.
- **`bays`** — the drawn polygon/rectangle shapes on a floor (geometry + leasing status).
- **`commercial_units`** — the CRM-style record for a unit (rent, tenant, lease dates, utilities), matched to a bay by `id` or `code`.

Adding a new tenant company requires **zero infrastructure changes** — it's simply new rows scoped by `company_id`.

---

## 4. Admin App

### 4.1 Authentication & tenancy

- **Sign-up methods:** Email/password or Google OAuth (`src/components/auth/RegisterPage.tsx`, `OAuthButtons.tsx`).
- **Approval gate:** New companies start as `status = 'pending'`. Routing sends them to `/pending` until an operator manually sets `status = 'approved'` in the Supabase Table Editor (`supabase/company_auth_migration.sql`, line 241). Rejected companies see `/rejected`.
- **Realtime status page:** `PendingApprovalPage.tsx` subscribes to the company row so approval reflects instantly without a page refresh.
- **Session hardening:** `sessionValidation.ts` checks the JWT against the live Supabase user and force-signs-out on stale/invalid sessions.
- **One admin per company:** `companies.auth_user_id` is `UNIQUE` — there is exactly one login per tenant. No team invites or role-based access.

### 4.2 Signup data flow

```mermaid
sequenceDiagram
  participant U as User
  participant App as Admin App
  participant Auth as Supabase Auth
  participant DB as Postgres (trigger)
  U->>App: Fill registration form
  App->>Auth: signUp(email, password, metadata)
  Auth-->>DB: auth.users INSERT
  DB->>DB: company_signup_trigger.sql fires
  DB->>DB: Creates companies, properties, buildings row
  Auth-->>App: session (or "check your email" if confirmation required)
  App->>App: Route to /pending
```

If email confirmation is enabled, the client falls back to inserting the `companies` row itself once a session exists (`companyAuth.ts`), but the trigger-based approach (`supabase/company_signup_trigger.sql`) is the primary, RLS-safe path.

### 4.3 Interactive Map Editor (`src/components/InteractiveMap.tsx`)

This is the technical core of the Admin App — a large (~2,100 line) component rendering an SVG-based CAD-style editor:

- **Floor management:** Multiple floors per building, tabbed switching, per-floor blueprint image upload (stored as data URL locally, uploaded to Supabase Storage on save).
- **Drawing tools:**
  - **Select** — move/inspect existing shapes.
  - **Draw Pen** — manual polygon vertex placement; click intermediate "+" markers to insert points, double-click a vertex to remove it.
  - **Rect Creator** — quick rectangle spawn.
- **Editing:** Drag vertices, rotate (slider + ±5° buttons), resize (width/height sliders for rect bays), clone, delete.
- **Undo/redo:** Ctrl+Z / Ctrl+Y (or toolbar buttons) — bay-level history stack.
- **Leasing status toggle:** Left-click cycles occupied/available; right-click toggles "under negotiation" — reflected as color-coded fills on the map.
- **Side Inspector** (`#cad-cms-inspector-sidebar`, fixed 380px width): shown when a bay is selected. Contains:
  - CMS metadata: unit code, title, tenant name, sector category, occupancy status.
  - Utilities & leasing specs: area (m²), rent rate (₱/m²) with an auto-computed monthly rent readout, ceiling height, water/gas utility toggles, description.
  - CAD coordinate sliders: X/Y position, width/height (for rects), rotation control — visible only in Edit Mode.
  - "Export Layout Coordinates JSON" — copies a simplified bay array to clipboard.
- **Heatmap overlays:** Toggle between status, category, and price-based color visualization across all units on a floor.
- **Hover tooltips:** Real unit specs when a match exists, or synthesized placeholder specs otherwise (`getRoomSpecs()`).

### 4.4 Data persistence

- **Manual save** — an explicit "Save" action (in `App.tsx`) upserts bays, units, and floors together via `supabaseSaveAdvanced.ts`, including orphan-row cleanup for deleted shapes.
- Floor blueprint images are only pushed to Supabase Storage (`floor-plans` bucket) at save time (`floorSave.ts` / `floorStorage.ts`).
- There is currently **no autosave** — unsaved changes exist only in local React state until Save is pressed.

### 4.5 Export & reporting

- **Excel export** — full bay registry export (`src/utils/excelExport.ts`), triggered from the app header.
- **Branded PDF report** — generated per floor from within the map view using the shared ink/cream theme (`src/utils/pdfReportTheme.ts`): status pills, formatted tables, page footers.
- **JSON clipboard export** — simplified bay geometry array, useful for debugging/backup.

### 4.6 Publishing

The "Publish" action (`src/utils/publishViewer.ts`):

1. Generates a unique slug from the company name (`slugify(companyName) + random suffix`, retried up to 8 times against existing slugs).
2. Updates the company row: `viewer_slug`, `is_published = true`, `published_at`.
3. Returns a shareable URL: `{VITE_VIEWER_BASE_URL}/v/{slug}` (falls back to `window.location.origin` if unset).
4. Re-publishing an already-published company is idempotent — it returns the existing slug/URL without regenerating.

### 4.7 Realtime

`supabaseRealtime.ts` subscribes to `postgres_changes` on `bays` and `commercial_units`. Incoming events are merged into local state, but are **paused while the user has unsaved local edits** to avoid clobbering in-progress work.

### 4.8 Operational tooling

- `TableSetupGuide.tsx` — detects missing database tables and shows the required SQL to run, for initial environment setup.
- `supabaseDiagnostics.ts` — dev-only diagnostic write tests (disabled outside development).
- `server.ts` — minimal Express host: serves the Vite dev middleware locally, serves the static build in production, applies security headers, and exposes a `/api/security-checks` endpoint. It does **not** host any business API — all data access goes directly from the browser to Supabase.

---

## 5. Client Viewer App

### 5.1 Routing & access

- **`/v/:slug`** — the only functional route. `ViewerRoute.tsx` resolves the slug via `companyResolver.ts`, which queries `companies` for a row matching `viewer_slug`, `is_published = true`, and `status = 'approved'`. If no match, an error state with a "contact property manager" style message is shown.
- **`/*` (catch-all)** — `HomePage.tsx`, a simple landing page instructing visitors to use their `/v/slug` link.
- **No authentication** — anyone with a valid slug sees the full published floor plan and unit data for that company.

### 5.2 Viewer experience (`ViewerApp.tsx` + `InteractiveMap.tsx`)

- Company-scoped fetch of floors, bays, and units (`companyQueries.ts`) — always filtered by the resolved `company_id`.
- **Interactive SVG map:** zoom, pan, multi-floor tabs, color-coded leasing status, rent/density heatmaps, hover tooltips — read-only (no drawing/editing tools).
- **Search & filters** (`AppToolbar.tsx`, `bayFilters.ts`): by keyword, unit category/type, and leasing status.
- **Comparison panel** (`FloatingComparisonPanel.tsx`): select up to 3 units for a side-by-side spec comparison.
- **Deep linking:** `?unit=UNIT%20101` query param auto-selects and focuses a specific unit on load — useful for sharing a direct link to one space.
- **Onboarding tour & help modal:** first-visit guided walkthrough (`OnboardingTour.tsx`, `HelpGuideModal.tsx`).

### 5.3 Embedding in 3D virtual tours

- `vistaEmbed.ts` + `public/vista-panorama-bridge.js` implement a `postMessage`-based bridge so the viewer can run inside a 3DVista panorama iframe (`?embed=1` mode), letting a 3D virtual tour and the 2D floor plan stay in sync.

### 5.4 Export from the viewer

Visitors have the same export capabilities as admins for the published data:

- **Excel export** — full portfolio export with a summary sheet.
- **Branded PDF report** — per-floor registry report matching the same visual theme used in the Admin App.

### 5.5 Realtime

The viewer subscribes to Supabase Realtime filtered by `company_id`, so any change saved in the Admin App (e.g. a unit leasing) appears in an already-open viewer session within seconds — no refresh required.

---

## 6. Database Schema

All schema lives in `interactive-floor-plan-(admin-side)/supabase/`. Apply in this order:

| Order | File | Purpose |
|---|---|---|
| 1 | `company_auth_migration.sql` | Core tables (`companies`, `properties`, `buildings`, `floors`, `bays`, `commercial_units`), RLS helper functions, and base RLS policies |
| 2 | `company_signup_trigger.sql` | `auth.users` trigger that auto-creates `companies` + `properties` + `buildings` on signup |
| 3 | `publish_viewer_migration.sql` | Adds `viewer_slug` / `is_published` / `published_at` to `companies`, anon read policies, `floor-plans` storage bucket + policies |
| 4 | `company_email_trigger.sql` | Trigger wiring for status-change email notifications |
| 5 | `approval_email_migration.sql` | Supporting schema for the approval email flow |
| — | `fix_pending_hierarchy_rls.sql` | Patch for an RLS bug affecting pending-status hierarchy inserts |

### Core tables

```
companies (id, auth_user_id UNIQUE, company_name, email UNIQUE, contact_name, phone,
           status['pending'|'approved'|'rejected'], viewer_slug UNIQUE, is_published,
           published_at, approved_at, created_at, updated_at)

properties (id, company_id UNIQUE FK, name, address)

buildings (id, company_id FK, property_id FK, name)

floors (id TEXT, company_id FK, building_id FK, name, image_url, width, height,
        sort_order, PRIMARY KEY(building_id, id))

bays (id TEXT PK, code, name, x, y, w, h, status['available'|'sold'|'negotiation'],
      areasqm, floor, floor_id, points TEXT, company_id FK)

commercial_units (id TEXT PK, code, name, type, status['available'|'occupied'|'reserved'],
                   area, pricepersqm, ceilingheight, powercapacity, watersupply, gassupply,
                   description, tenantname, leasestart, leaseend, points, center, history,
                   company_id FK, floor_id)
```

Both `bays` and `commercial_units` have `REPLICA IDENTITY FULL` enabled for Realtime change payloads to include full row data.

### Edge function

- `supabase/functions/notify-company-status/index.ts` — sends email notifications (via Resend) when a company's approval status changes. Deployed separately via `supabase/deploy-notify-function.ps1`.

---

## 7. Security Model (RLS)

Security is enforced at the **database layer** via Postgres Row Level Security, not just in application code.

| Policy pattern | Applies to | Rule |
|---|---|---|
| `*_select_own` | companies | `auth_user_id = auth.uid()` |
| `*_insert_pending` | companies | Can only insert own row with `status = 'pending'` |
| `*_select_approved` / `*_insert_approved` / `*_update_approved` / `*_delete_approved` | properties, buildings, floors, bays, commercial_units | Scoped via `get_my_approved_company_id()` — only works once `status = 'approved'` |
| `companies_update_own_publish` | companies | Approved owner can update their own row (used for publish) |
| `companies_select_published` (anon) | companies | `is_published = true AND status = 'approved'` |
| `floors/bays/units_select_published` (anon) | floors, bays, commercial_units | Via `is_published_company(company_id)` helper |
| `floor_plans_*` (storage) | `floor-plans` bucket | Authenticated: own-company folder only; anon: only for published companies |

Two `SECURITY DEFINER` SQL helper functions back these policies:

- `get_my_company_id()` — the caller's company row regardless of approval status (used during onboarding).
- `get_my_approved_company_id()` — only returns a company id if `status = 'approved'` (used for all editing operations).
- `is_published_company(cid)` — used exclusively by anon-facing read policies for the Client Viewer.

**Key security properties:**
- A company can never read or write another company's data — enforced by Postgres itself, not just UI logic.
- Anonymous (Client Viewer) access is strictly read-only, and only for companies that are both `approved` and `is_published`.
- The `floor-plans` Storage bucket is `public = true` (required for the anon viewer to load images), so any published company's blueprint images are technically world-readable by direct URL — this is an accepted trade-off of the current publish model (see §15).

---

## 8. Authentication Flows

### 8.1 Email/password registration

`RegisterPage.tsx` → `companyAuth.ts`:
- Normalizes and validates email format before submission (`utils/authErrors.ts`).
- Calls `supabase.auth.signUp()` with `company_name`, `contact_name`, `phone` as user metadata.
- If a session is returned immediately (email confirmation disabled), the app relies on `company_signup_trigger.sql` having created the `companies` row; if not found, it inserts client-side (RLS allows `status = 'pending'` self-insert).
- If no session is returned (confirmation email required), the user is told to check their email; the trigger creates their company row when `auth.users` receives the confirmed insert.

### 8.2 Google OAuth

- `OAuthButtons.tsx` initiates `supabase.auth.signInWithOAuth({ provider: 'google' })`.
- `AuthCallbackPage.tsx` handles the redirect back from Supabase.
- If the OAuth profile has no company yet, `OAuthCompletePage.tsx` collects the missing company/contact details before creating the `companies` row.
- **Apple sign-in was removed** from the product (previously in `OAuthButtons.tsx`, `companyAuth.ts`, `LoginPage.tsx`).

### 8.3 Login / logout / forgot password

- Standard Supabase email/password sign-in with friendly error mapping for common failure cases (invalid credentials, unconfirmed email, rate limiting).
- `ForgotPasswordPage.tsx` sends a Supabase password-reset email.
- A client-side cooldown (~30s) is applied after a `429` rate-limit response on Register/Login/Forgot Password to reduce repeat-request abuse.

### 8.4 Route protection

`ProtectedRoute.tsx` + `AppRouter.tsx` gate access by combining session presence and `company.status`:

| Status | Route |
|---|---|
| No session | `/login` |
| Session, no company yet | Onboarding/complete flow |
| `pending` | `/pending` (realtime-updated) |
| `rejected` | `/rejected` |
| `approved` | `/` (full editor) |

---

## 9. Publishing Pipeline

End-to-end path from an admin's edit to a visitor seeing it:

```mermaid
sequenceDiagram
  participant Admin
  participant AdminApp as Admin App
  participant DB as Supabase
  participant Viewer as Client Viewer
  participant Visitor
  Admin->>AdminApp: Draw/edit unit
  AdminApp->>AdminApp: Local state update
  Admin->>AdminApp: Click Save
  AdminApp->>DB: Upsert bays/units/floors
  Admin->>AdminApp: Click Publish
  AdminApp->>DB: Set viewer_slug, is_published=true
  DB-->>AdminApp: slug + shareable URL
  Admin->>Visitor: Share /v/:slug link
  Visitor->>Viewer: Open /v/:slug
  Viewer->>DB: resolvePublishedCompany(slug)
  DB-->>Viewer: company_id (only if published+approved)
  Viewer->>DB: fetch floors/bays/units (RLS anon policies)
  DB-->>Viewer: data
  DB-->>Viewer: realtime push on future changes
```

There is no manual export/import step between the two apps — saving and publishing in the Admin App is the only action needed to make data live on the public viewer.

---

## 10. Realtime Sync

Both apps use Supabase Realtime (`postgres_changes`) subscriptions:

- **Admin App** (`supabaseRealtime.ts`) — listens for changes to `bays` and `commercial_units`; merges remote changes into local state, but suppresses merging while the admin has unsaved local edits (to avoid overwriting in-progress work).
- **Client Viewer** (`useSupabaseRealtime.ts`) — subscribes filtered by `company_id`, so a visitor's open tab reflects leasing/rent changes made by the admin within seconds, with no page reload.

---

## 11. Export & Reporting

Both apps share equivalent export capabilities, built from common utility patterns (`excelExport.ts`, `pdfReportTheme.ts`):

| Export | Admin App | Client Viewer |
|---|---|---|
| Excel (full registry / portfolio) | ✅ | ✅ |
| Branded PDF per-floor report | ✅ | ✅ (with page footers) |
| JSON clipboard export (raw bay geometry) | ✅ | — |

PDF reports use a shared ink/cream visual theme (`pdfReportTheme.ts`) — status pills, formatted tables with fixed column widths, and consistent typography — so exported documents visually match the in-app UI.

---

## 12. Environment Variables

### Admin App (`.env` / `.env.local`)

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key |
| `VITE_VIEWER_BASE_URL` | Base URL of the deployed Client Viewer (used to build published share links) |
| `GEMINI_API_KEY` | Present from AI Studio scaffold; **not currently used** in application code |
| `APP_URL` | Self-referential URL, used for OAuth callback base in some environments |

### Client Viewer App (`.env` / `.env.local`)

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Same Supabase project URL as Admin App |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Same Supabase anon key as Admin App |
| `GEMINI_API_KEY` | Unused (AI Studio scaffold leftover) |
| `APP_URL` | Unused in current routing |

> **Note:** both apps point at the **same Supabase project** — this is what makes the shared multi-tenant backend work. Never point the two apps at different Supabase projects.

---

## 13. Local Development

### Admin App

```bash
cd "interactive-floor-plan-(admin-side)"
npm install
npm run dev        # tsx server.ts → http://localhost:3000
npm run lint        # tsc --noEmit
npm run build       # vite build + bundle server.ts → dist/server.cjs
npm run preview     # serve production build → http://localhost:4174
```

### Client Viewer App

```bash
cd "interactive-floor-plan-(client-side)"
npm install
npm run dev        # vite → http://localhost:3001
npm run lint        # tsc --noEmit
npm run build       # vite build
npm run preview     # serve production build → http://localhost:4175
```

Both apps require a `.env.local` populated with the shared Supabase credentials (see §12) before `npm run dev` will function against real data.

**Windows/PowerShell note:** use `;` instead of `&&` to chain commands. If port `3000` (or Vite's HMR port `24678`) is already bound by a stale process, find and stop it before restarting:

```powershell
netstat -ano | findstr ":3000"
Stop-Process -Id <PID> -Force
```

---

## 14. Deployment

| App | Hosting model |
|---|---|
| Admin App | Node server (`server.ts` compiled to `dist/server.cjs` via esbuild) — run with `npm run start` behind any Node-capable host |
| Client Viewer | Static SPA — deployed to Firebase Hosting (`firebase.json` handles SPA rewrites so `/v/:slug` resolves client-side) |

Both apps must be deployed against the **same Supabase project**, and the Admin App's `VITE_VIEWER_BASE_URL` must point at the deployed Client Viewer's public domain so published share links resolve correctly.

---

## 15. Known Limitations

These are intentional simplifications or acknowledged gaps in the current build:

- **One admin per company** — no team accounts, invites, or per-seat roles. `companies.auth_user_id` is unique.
- **No billing/plans** — every approved company has full, unrestricted access; no Stripe integration.
- **Manual tenant approval** — an operator must set `companies.status = 'approved'` directly in the Supabase Table Editor; there is no in-app super-admin console yet.
- **No autosave** — the Admin App requires an explicit Save action; unsaved edits are only in local state.
- **Single building/property assumption** — the schema supports multiple properties/buildings per company, but the current UI only loads and displays the first one.
- **Public `floor-plans` storage bucket** — required for the anon Client Viewer to load images; blueprint images for published companies are technically reachable by direct URL, not just through the app.
- **Some built components are not fully wired in the Admin App** — `FloatingComparisonPanel`, `LiveActivityFeed`, `OverallMetrics`, and the search/filter props in `App.tsx` exist in code but are either partially used or connected to no-op handlers. They are fully wired and functional in the Client Viewer.
- **`@google/genai` dependency is unused** in both apps' `src/` — leftover from the original AI Studio project scaffold.
- **No automated test suite** in either app.

For the forward-looking roadmap addressing these items (super-admin console, viewer branding, lead capture, autosave, etc.), see the project's `standalone_saas_roadmap` plan document.
