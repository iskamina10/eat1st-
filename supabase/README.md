# Supabase setup (Stage 1: authentication)

## 1. Create the project and apply the schema
1. Create a project at https://supabase.com.
2. Open **SQL Editor** and run, one after the other (or with the CLI: `supabase link --project-ref <ref> && supabase db push`):
   1. `supabase/migrations/20260101000000_auth_profiles.sql` — accounts, roles, admin verification;
   2. `supabase/migrations/20260102000000_directory.sql` — collection points (the map) and the verified-organisation directory (proximity alerts). It inserts four **test** points; edit or replace them with real ones.
3. Copy **Project URL** and the **anon public** key into `.env.local` (see `.env.example`).

## 2. Authentication settings (Dashboard → Authentication)
- **URL Configuration → Site URL**: your deployed URL (e.g. `https://<user>.github.io/eat1st/`).
  **Redirect URLs**: add the same URL and `http://localhost:5173/`.
- **Providers → Email**: keep *Confirm email* ON for production.
- **Providers → Google**: create an OAuth client in Google Cloud Console (type *Web application*),
  authorised redirect URI = `https://<ref>.supabase.co/auth/v1/callback`; paste Client ID/Secret.
- **Providers → Apple**: needs an Apple Developer account (Services ID, key, team ID); follow
  https://supabase.com/docs/guides/auth/social-login/auth-apple. Until it is enabled the app
  shows "this sign-in method is not enabled yet" — nothing is faked.

## 3. Create the first administrator
Nobody can become `admin` from the browser. Sign up normally (any role), then in the SQL Editor run:

```sql
update public.profiles set role = 'admin', verification = 'verified' where email = 'you@example.com';
```

## 4. Security model (what the SQL guarantees)
- Row level security is on for every table; `anon` has no access.
- A user can read only their own rows; an admin can read all.
- `role` and `verification` have no UPDATE privilege for the browser. Roles are set once by
  `complete_onboarding` / the sign-up trigger, which accept only `donor`, `volunteer`, `receiver`.
- Verification changes go through `admin_set_verification`, which checks `is_admin()` server-side.
- `collection_points` can be read by every signed-in user and changed only by admins.
- `receivers_directory` shows verified organisations (name, type, address, map position, need categories — no phone/e-mail) and only to verified users.
- No secret keys are used in the frontend.

## 5. Run the database tests (plain Postgres, no Supabase needed)
```bash
createdb eat1st_test
psql eat1st_test -f supabase/tests/rls_test.sql   # prints ALL RLS TESTS PASSED
```
The test creates a minimal stand-in for Supabase's `auth` schema, then checks: no privilege
escalation through metadata, no self-verification, one-time onboarding, anon is blocked, admin
can verify and non-admin cannot, collection points are admin-write only, and the organisation directory is
hidden from unverified users and contains no contact data.
