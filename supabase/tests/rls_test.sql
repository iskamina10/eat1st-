-- Local test for the auth migration. Run against a plain Postgres (see supabase/README.md).
-- It creates a minimal stand-in for Supabase's `auth` schema, then exercises the rules.
\set ON_ERROR_STOP on
create schema if not exists auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

\i supabase/migrations/20260101000000_auth_profiles.sql
\i supabase/migrations/20260102000000_directory.sql

-- helper: act as a user
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false); end $$;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'donor@t.kz', '{"role":"donor","business_name":"Cafe","business_type":"cafe","address":"Bukhar-Zhyrau 1","contact":"+7 701 111 22 33","district":"center","loc_x":48,"loc_y":35}'),
 ('00000000-0000-0000-0000-00000000000b', 'vol@t.kz',   '{"role":"volunteer","name":"Aida","days":[1,3],"slots":["morning"],"contact":"+7 701 111 22 34","district":"maikuduk"}'),
 ('00000000-0000-0000-0000-00000000000c', 'rcv@t.kz',   '{"role":"receiver","organization_name":"Shelter","organization_type":"shelter","address":"Gogol 5","storage":["cold"],"need_categories":["bakery"],"contact":"+7 701 111 22 35","district":"oktyabr"}'),
 ('00000000-0000-0000-0000-00000000000d', 'oauth@t.kz', '{"full_name":"Google User"}'),
 ('00000000-0000-0000-0000-00000000000e', 'evil@t.kz',  '{"role":"admin","contact":"+7 701 111 22 36","district":"center"}'),
 ('00000000-0000-0000-0000-00000000000f', 'bad@t.kz',   '{"role":"donor","contact":"1"}'),
 ('00000000-0000-0000-0000-000000000010', 'admin@t.kz', '{}');

do $$ declare n int; r public.user_role; begin
  select count(*) into n from public.profiles; assert n = 7, 'profile per auth user';
  select role into r from public.profiles where email = 'donor@t.kz'; assert r = 'donor', 'donor role';
  select count(*) into n from public.donor_profiles; assert n = 1, 'donor details';
  select role into r from public.profiles where email = 'evil@t.kz'; assert r is null, 'metadata cannot grant admin';
  select role into r from public.profiles where email = 'bad@t.kz'; assert r is null, 'invalid metadata leaves role empty';
  select count(*) into n from public.donor_profiles where user_id = '00000000-0000-0000-0000-00000000000f'; assert n = 0, 'no partial rows';
  select count(*) into n from public.profiles where email = 'oauth@t.kz' and display_name = 'Google User' and role is null; assert n = 1, 'oauth profile';
end $$;

-- project owner promotes the admin (SQL editor)
update public.profiles set role = 'admin', verification = 'verified' where email = 'admin@t.kz';

set role authenticated;

-- 1) users see only themselves
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ declare n int; begin
  select count(*) into n from public.profiles; assert n = 1, 'donor sees only own profile, got ' || n;
  select count(*) into n from public.receiver_profiles; assert n = 0, 'donor cannot read receivers';
end $$;

-- 2) cannot self-promote / self-verify
do $$ begin
  begin update public.profiles set role = 'admin' where id = auth.uid(); assert false, 'update must be denied';
  exception when insufficient_privilege then null; end;
  begin update public.profiles set verification = 'verified' where id = auth.uid(); assert false, 'update must be denied';
  exception when insufficient_privilege then null; end;
  begin insert into public.profiles (id, email, role) values (gen_random_uuid(), 'x@x', 'admin'); assert false, 'insert must be denied';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_verification(auth.uid(), 'verified'); assert false, 'must be forbidden';
  exception when insufficient_privilege then null; end;
  begin perform public.apply_profile(auth.uid(), 'donor', '{}'); assert false, 'internal fn must be hidden';
  exception when insufficient_privilege then null; end;
end $$;

-- 3) onboarding: allowed once, only for non-admin roles, only if role is empty
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  begin perform public.complete_onboarding('admin', '{"contact":"+7 701 000 00 00","district":"center"}'); assert false, 'admin role must be rejected';
  exception when invalid_parameter_value then null; end;
  perform public.complete_onboarding('volunteer', '{"name":"Dana","days":[2],"slots":["evening"],"contact":"+7 701 000 00 01","district":"center"}');
  assert (select role from public.profiles where id = auth.uid()) = 'volunteer', 'role set';
  begin perform public.complete_onboarding('donor', '{}'); assert false, 'second onboarding must fail';
  exception when insufficient_privilege then null; end;
end $$;

-- 4) anon sees nothing
reset role; set role anon;
do $$ begin
  begin perform 1 from public.profiles; assert false, 'anon must be denied';
  exception when insufficient_privilege then null; end;
end $$;

-- 5) admin sees everyone and can verify; non-admin cannot
reset role; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000010');
do $$ declare n int; begin
  select count(*) into n from public.profiles; assert n = 7, 'admin sees all, got ' || n;
  perform public.admin_set_verification('00000000-0000-0000-0000-00000000000a', 'verified');
  assert (select verification from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'verified', 'verified';
  begin perform public.admin_set_verification('00000000-0000-0000-0000-000000000010', 'rejected'); assert false, 'admin immutable';
  exception when no_data_found then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin perform public.admin_set_verification('00000000-0000-0000-0000-00000000000a', 'rejected'); assert false, 'non-admin denied';
  exception when insufficient_privilege then null; end;
end $$;

-- 6) directory: collection points readable by all signed-in users, writable by admins only
reset role; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ declare n int; begin
  select count(*) into n from public.collection_points; assert n = 4, 'donor sees the 4 test points, got ' || n;
  begin insert into public.collection_points (name, capacity_kg, lat, lng) values ('x', 1, 49.8, 73.1); assert false, 'non-admin insert must fail';
  exception when insufficient_privilege then null; end;
  update public.collection_points set open = false; get diagnostics n = row_count; assert n = 0, 'non-admin update touches no rows';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000010');
do $$ declare n int; begin
  insert into public.collection_points (name, capacity_kg, lat, lng, is_test) values ('Real point', 100, 49.8, 73.1, false);
  select count(*) into n from public.collection_points; assert n = 5, 'admin can add a point';
end $$;
reset role; set role anon;
do $$ begin
  begin perform 1 from public.collection_points; assert false, 'anon denied';
  exception when insufficient_privilege then null; end;
end $$;

-- 7) receivers_directory: verified viewers only, verified organisations only, no contact data
reset role;
update public.profiles set verification = 'verified' where email in ('rcv@t.kz');            -- receiver verified by admin
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');                              -- volunteer, still pending
do $$ declare n int; begin
  select count(*) into n from public.receivers_directory; assert n = 0, 'pending volunteer sees no organisations, got ' || n;
end $$;
reset role; update public.profiles set verification = 'verified' where email = 'vol@t.kz'; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ declare n int; cols text; begin
  select count(*) into n from public.receivers_directory; assert n = 1, 'verified volunteer sees the verified organisation, got ' || n;
  select string_agg(attname, ',') into cols from pg_attribute where attrelid = 'public.receivers_directory'::regclass and attnum > 0;
  assert cols not like '%contact%' and cols not like '%email%', 'no contact data in the view';
end $$;
reset role; set role anon;
do $$ begin
  begin perform 1 from public.receivers_directory; assert false, 'anon denied';
  exception when insufficient_privilege then null; end;
end $$;
select 'ALL RLS TESTS PASSED' as result;
