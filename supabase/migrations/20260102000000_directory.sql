-- Eat1st · Stage 1b: shared directory (collection points + verified organisations)
-- * collection_points: readable by every signed-in user (donors see the map), written only by admins.
-- * receivers_directory: a narrow view for VERIFIED users only (volunteers use it for "you are near an
--   organisation" alerts). It exposes name, type, address, approximate map position and need categories;
--   never phone numbers or e-mail.

create table public.collection_points (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  district    text,
  address     text,
  capacity_kg numeric(8, 1) not null check (capacity_kg > 0),
  storage     text[] not null default '{ambient}',
  open        boolean not null default true,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  is_test     boolean not null default true,       -- true = illustrative location, not a real facility
  created_at  timestamptz not null default now()
);

alter table public.collection_points enable row level security;
revoke all on public.collection_points from anon, authenticated;
grant select on public.collection_points to authenticated;
grant insert, update, delete on public.collection_points to authenticated;   -- narrowed by the policies below

create policy points_select on public.collection_points for select to authenticated using (true);
create policy points_insert on public.collection_points for insert to authenticated with check (public.is_admin());
create policy points_update on public.collection_points for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy points_delete on public.collection_points for delete to authenticated using (public.is_admin());

-- Four clearly marked TEST locations around Karaganda. Replace them with real points in the admin panel / SQL.
insert into public.collection_points (name, district, address, capacity_kg, storage, lat, lng) values
  ('Тестовая точка «Центр»',        'Центр',        'Тестовая локация (адрес не задан)', 400, '{ambient,cold}',        49.8032, 73.1094),
  ('Тестовая точка «Майкудук»',     'Майкудук',     'Тестовая локация (адрес не задан)', 300, '{ambient,cold,frozen}', 49.8280, 73.0215),
  ('Тестовая точка «Юго-Восток»',   'Юго-Восток',   'Тестовая локация (адрес не задан)', 250, '{ambient}',             49.7872, 73.1460),
  ('Тестовая точка «Пришахтинск»',  'Пришахтинск',  'Тестовая локация (адрес не задан)', 350, '{ambient,cold}',        49.8208, 73.1688);

-- Verified organisations, visible only to verified signed-in users.
create view public.receivers_directory as
select p.id, r.organization_name, r.organization_type, r.address, p.loc_x, p.loc_y, r.need_categories
  from public.profiles p
  join public.receiver_profiles r on r.user_id = p.id
 where p.verification = 'verified'
   and exists (select 1 from public.profiles me where me.id = auth.uid() and me.verification = 'verified');

revoke all on public.receivers_directory from anon, authenticated;
grant select on public.receivers_directory to authenticated;
