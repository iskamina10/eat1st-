# Eat1st — food redistribution pilot, Karaganda

Platform that connects businesses with surplus packaged food, volunteers and organisations that need it.
**Status: pilot in development.** Authentication and user profiles are real (Supabase). The donation /
task / notification flow is **not yet in the database** (Stage 2) and is stored only in the current
browser, so it is not shared between accounts.

Stack: React 19, TypeScript, Vite, Tailwind CSS v4, Supabase (Auth + Postgres + RLS). RU/KZ interface.

## Run locally
```bash
npm install
cp .env.example .env.local      # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev                     # http://localhost:5173
```
Database and auth provider setup: [`supabase/README.md`](supabase/README.md).
Without the two env variables the app runs, but sign-in and registration show "auth server not connected".

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` / `build` / `preview` | Vite dev server / production build / preview |
| `npm run typecheck` | TypeScript check |
| `npm run test:db` | RLS tests against `$DATABASE_URL` (a throw-away Postgres) |

## Deploy (GitHub Pages)
Push to `main`; `.github/workflows/deploy.yml` builds and publishes. In the repository:
*Settings → Pages → Source: GitHub Actions*, and *Settings → Secrets and variables → Actions* → add
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public keys; never add the service_role key).
Then set the Supabase **Site URL / Redirect URLs** to `https://<user>.github.io/<repo>/`.

## What works
- Email + password sign-up with e-mail confirmation, sign-in, password reset, sign-out, session restore.
- Google and Apple sign-in (once enabled in Supabase) followed by role onboarding.
- Roles: donor, volunteer, receiver (self-service); admin (granted only via SQL).
- Admin screen reads real accounts and approves/rejects them through a server-checked function.
- Real map of Karaganda (OpenStreetMap tiles, no extra library). Donors see collection points; volunteers see
  points and verified organisations. Point positions are test locations until an admin replaces them.
- Volunteer "Nearby" page: with location and notification permission, the browser alerts the volunteer (and adds an
  in-app notification) when they come within 0.5 / 1 / 2 km of a verified organisation. Works while the site is open;
  a push while the site is closed needs a server (Web Push) and is a later stage.
- Server rules tested on Postgres (`supabase/tests/rls_test.sql`).

## Not done yet (next stages)
- Donations, tasks (atomic "first to accept"), transfers, notifications, collection points in Postgres + Realtime.
- Photo upload (Storage), profile editing, real collection-point management by the admin.
- Notifications: in-app and browser notifications while the site is open; no e-mail/SMS/background push yet.
- Map tiles come from the public OpenStreetMap server (attribution shown). For heavy traffic set `VITE_MAP_TILE_URL` to a tile provider.

## Project layout
`src/auth` Supabase auth context · `src/lib/supabase.ts` client · `src/domain` operational logic ·
`src/pages` screens · `supabase/migrations` schema · `supabase/tests` DB tests ·
`scripts/e2e-auth.mjs` browser test against an in-memory Supabase mock
(`EAT1ST_MOCK=1 node scripts/offline-build.mjs && node scripts/e2e-auth.mjs`).
