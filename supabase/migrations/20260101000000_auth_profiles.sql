-- Eat1st · Stage 1: authentication data
-- Users live in Supabase Auth (auth.users). This migration adds the application profile
-- tables, row level security and the server-side functions that keep roles safe.
--
-- Security model
--   * Nobody can write `role` or `verification` from the browser. Roles are assigned once,
--     by a SECURITY DEFINER function that only accepts donor / volunteer / receiver.
--   * `admin` can only be granted by running SQL as the project owner (see supabase/README.md).
--   * Verification is changed only through admin_set_verification(), which checks is_admin().

create type public.user_role as enum ('donor', 'volunteer', 'receiver', 'admin');
create type public.verification_status as enum ('pending', 'verified', 'rejected');

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  role          public.user_role,                        -- null until the person picks a role
  display_name  text not null default '',
  verification  public.verification_status not null default 'pending',
  contact       text,
  district      text,
  loc_x         numeric(5, 2),
  loc_y         numeric(5, 2),
  created_at    timestamptz not null default now()
);

create table public.donor_profiles (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  business_name  text not null,
  business_type  text not null check (business_type in ('restaurant', 'bakery', 'supermarket', 'cafe', 'other')),
  address        text not null
);

create table public.volunteer_profiles (
  user_id             uuid primary key references public.profiles (id) on delete cascade,
  availability_days   smallint[] not null,
  availability_slots  text[] not null
);

create table public.receiver_profiles (
  user_id            uuid primary key references public.profiles (id) on delete cascade,
  organization_name  text not null,
  organization_type  text not null check (organization_type in ('orphanage', 'community', 'foundation', 'shelter', 'other')),
  address            text not null,
  storage            text[] not null,
  need_categories    text[] not null default '{}'
);

-- ---------------------------------------------------------------- helpers

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Validates the role details and writes them. Raises on bad input.
create or replace function public.apply_profile(p_uid uuid, p_role text, p_meta jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_contact  text := btrim(coalesce(p_meta ->> 'contact', ''));
  v_district text := p_meta ->> 'district';
  v_x        numeric := least(100, greatest(0, coalesce((p_meta ->> 'loc_x')::numeric, 50)));
  v_y        numeric := least(70,  greatest(0, coalesce((p_meta ->> 'loc_y')::numeric, 35)));
  v_name     text;
begin
  if p_role is null or p_role not in ('donor', 'volunteer', 'receiver') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if length(regexp_replace(v_contact, '[^0-9]', '', 'g')) < 7 then
    raise exception 'invalid contact' using errcode = '22023';
  end if;
  if v_district is null or v_district not in ('center', 'maikuduk', 'southeast', 'prishakhtinsk', 'sortirovka', 'oktyabr') then
    raise exception 'invalid district' using errcode = '22023';
  end if;

  if p_role = 'donor' then
    v_name := btrim(coalesce(p_meta ->> 'business_name', ''));
    if v_name = '' or btrim(coalesce(p_meta ->> 'address', '')) = '' then raise exception 'missing donor fields' using errcode = '22023'; end if;
    insert into public.donor_profiles (user_id, business_name, business_type, address)
    values (p_uid, v_name, coalesce(p_meta ->> 'business_type', 'other'), btrim(p_meta ->> 'address'));
  elsif p_role = 'volunteer' then
    v_name := btrim(coalesce(p_meta ->> 'name', ''));
    if v_name = '' then raise exception 'missing name' using errcode = '22023'; end if;
    insert into public.volunteer_profiles (user_id, availability_days, availability_slots)
    values (
      p_uid,
      array(select (jsonb_array_elements_text(coalesce(p_meta -> 'days', '[]'::jsonb)))::smallint),
      array(select jsonb_array_elements_text(coalesce(p_meta -> 'slots', '[]'::jsonb)))
    );
  else
    v_name := btrim(coalesce(p_meta ->> 'organization_name', ''));
    if v_name = '' or btrim(coalesce(p_meta ->> 'address', '')) = '' then raise exception 'missing organization fields' using errcode = '22023'; end if;
    insert into public.receiver_profiles (user_id, organization_name, organization_type, address, storage, need_categories)
    values (
      p_uid, v_name, coalesce(p_meta ->> 'organization_type', 'other'), btrim(p_meta ->> 'address'),
      array(select jsonb_array_elements_text(coalesce(p_meta -> 'storage', '[]'::jsonb))),
      array(select jsonb_array_elements_text(coalesce(p_meta -> 'need_categories', '[]'::jsonb)))
    );
  end if;

  update public.profiles
     set role = p_role::public.user_role, display_name = v_name, contact = v_contact,
         district = v_district, loc_x = v_x, loc_y = v_y
   where id = p_uid;
end;
$$;

-- ---------------------------------------------------------------- signup trigger
-- Runs for every new auth user (email or OAuth). If the sign-up form sent valid role data in
-- user metadata it is applied right away; otherwise the person finishes in the app (onboarding).
-- It never raises: a failure must not block account creation.

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), coalesce(nullif(btrim(v_meta ->> 'full_name'), ''), nullif(btrim(v_meta ->> 'name'), ''), ''));

  if (v_meta ->> 'role') in ('donor', 'volunteer', 'receiver') then
    begin
      perform public.apply_profile(new.id, v_meta ->> 'role', v_meta);
    exception when others then
      null; -- leave role empty; the person completes onboarding after sign-in
    end;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- RPC for the browser

-- Used after OAuth sign-in (Google / Apple) or when the sign-up metadata was incomplete.
create or replace function public.complete_onboarding(p_role text, p_meta jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_current public.user_role;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select role into v_current from public.profiles where id = auth.uid();
  if not found then raise exception 'profile missing' using errcode = 'P0002'; end if;
  if v_current is not null then raise exception 'role already set' using errcode = '42501'; end if;
  perform public.apply_profile(auth.uid(), p_role, coalesce(p_meta, '{}'::jsonb));
end;
$$;

create or replace function public.admin_set_verification(p_user uuid, p_status public.verification_status)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set verification = p_status
   where id = p_user and role is distinct from 'admin';
  if not found then raise exception 'user not found' using errcode = 'P0002'; end if;
end;
$$;

-- ---------------------------------------------------------------- privileges + RLS

alter table public.profiles           enable row level security;
alter table public.donor_profiles     enable row level security;
alter table public.volunteer_profiles enable row level security;
alter table public.receiver_profiles  enable row level security;

revoke all on public.profiles, public.donor_profiles, public.volunteer_profiles, public.receiver_profiles from anon, authenticated;
grant select on public.profiles, public.donor_profiles, public.volunteer_profiles, public.receiver_profiles to authenticated;
-- Role details (not role / verification) may be edited by their owner.
grant update on public.donor_profiles, public.volunteer_profiles, public.receiver_profiles to authenticated;

create policy profiles_select on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

create policy donor_select on public.donor_profiles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy donor_update on public.donor_profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy volunteer_select on public.volunteer_profiles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy volunteer_update on public.volunteer_profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy receiver_select on public.receiver_profiles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy receiver_update on public.receiver_profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Functions: callable only by signed-in users; internal ones by nobody from the API.
revoke all on function public.apply_profile(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.complete_onboarding(text, jsonb) from public, anon;
revoke all on function public.admin_set_verification(uuid, public.verification_status) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.complete_onboarding(text, jsonb) to authenticated;
grant execute on function public.admin_set_verification(uuid, public.verification_status) to authenticated;
