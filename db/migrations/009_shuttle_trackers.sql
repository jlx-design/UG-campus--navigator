-- 009: live shuttle tracking with in-vehicle GPS trackers (the bike-share model: each vehicle reports on its own).
-- Additive: no table or row is dropped. Fixes the Legon-only coordinate checks so every campus can store stops and positions.

-- ───── Coordinates: valid anywhere (the server function and the app keep data inside each campus's service area) ─────
alter table public.shuttle_stops     drop constraint if exists shuttle_stops_lat_check;
alter table public.shuttle_stops     drop constraint if exists shuttle_stops_lng_check;
alter table public.shuttle_positions drop constraint if exists shuttle_positions_lat_check;
alter table public.shuttle_positions drop constraint if exists shuttle_positions_lng_check;
alter table public.shuttle_stops     add constraint shuttle_stops_lat_check check (lat between -90 and 90);
alter table public.shuttle_stops     add constraint shuttle_stops_lng_check check (lng between -180 and 180);
alter table public.shuttle_positions add constraint shuttle_positions_lat_check check (lat between -90 and 90);
alter table public.shuttle_positions add constraint shuttle_positions_lng_check check (lng between -180 and 180);

-- ───── Trackers: one secret device id per vehicle; only its SHA-256 hash is stored ─────
alter table public.shuttle_vehicles add column if not exists tracker_hash     text unique check (tracker_hash ~ '^[a-f0-9]{64}$');
alter table public.shuttle_vehicles add column if not exists tracker_added_at timestamptz;
alter table public.shuttle_vehicles add column if not exists tracker_note     text check (char_length(tracker_note) <= 120);

-- Positions now come from a driver's phone (signed in) or from a tracker (no account).
alter table public.shuttle_positions alter column driver_id drop not null;
alter table public.shuttle_positions add column if not exists source      text not null default 'phone' check (source in ('phone','tracker'));
alter table public.shuttle_positions add column if not exists recorded_at timestamptz;          -- when the GPS fix was taken
alter table public.shuttle_positions add column if not exists battery     real check (battery between 0 and 100);

-- ───── Recent trail: real GPS points from the last few minutes, so riders see where a bus has just been ─────
create table if not exists public.shuttle_trail (
  id         bigint generated always as identity primary key,
  vehicle_id uuid not null references public.shuttle_vehicles(id) on delete cascade,
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  at         timestamptz not null default now()
);
create index if not exists shuttle_trail_vehicle_at on public.shuttle_trail(vehicle_id, at desc);
alter table public.shuttle_trail enable row level security;
create policy trail_public on public.shuttle_trail for select to anonymous, authenticated using (at > now() - interval '10 minutes');
grant select on public.shuttle_trail to anonymous, authenticated;

-- ───── Hide tracker secrets' hashes from everyone except through admin-only functions ─────
revoke select on public.shuttle_vehicles from anonymous, authenticated;
grant select (id, label, route_id, is_active, created_at, tracker_added_at, tracker_note) on public.shuttle_vehicles to anonymous, authenticated;
revoke update on public.shuttle_vehicles from authenticated;
grant update (label, route_id, is_active) on public.shuttle_vehicles to authenticated; -- RLS limits to admins
-- Driver phone ids are not public either.
revoke select on public.shuttle_positions from anonymous, authenticated;
grant select (vehicle_id, route_id, lat, lng, heading, speed_mps, accuracy_m, updated_at, source, recorded_at, battery) on public.shuttle_positions to anonymous, authenticated;

-- Admin sets or clears a vehicle's tracker. The app sends only the hash of the id it generated.
create or replace function public.set_vehicle_tracker(p_vehicle uuid, p_hash text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only administrators can link trackers'; end if;
  if p_hash is not null and p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid tracker id hash'; end if;
  update public.shuttle_vehicles
     set tracker_hash = p_hash,
         tracker_added_at = case when p_hash is null then null else now() end,
         tracker_note = case when p_hash is null then null else left(nullif(trim(p_note), ''), 120) end
   where id = p_vehicle;
  if not found then raise exception 'Unknown vehicle'; end if;
end $$;
revoke all on function public.set_vehicle_tracker(uuid, text, text) from public;
grant execute on function public.set_vehicle_tracker(uuid, text, text) to authenticated;

-- Shared by both paths: update the live row and append to the trail (pruning old points).
create or replace function public.store_shuttle_fix(p_vehicle uuid, p_driver uuid, p_source text, p_lat float8, p_lng float8,
  p_heading real, p_speed real, p_accuracy real, p_recorded timestamptz, p_battery real) returns void
language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  select route_id into r from public.shuttle_vehicles where id = p_vehicle and is_active;
  if not found then raise exception 'Unknown or inactive vehicle'; end if;
  insert into public.shuttle_positions(vehicle_id, driver_id, route_id, lat, lng, heading, speed_mps, accuracy_m, updated_at, source, recorded_at, battery)
  values (p_vehicle, p_driver, r, p_lat, p_lng, p_heading, p_speed, p_accuracy, now(), p_source, coalesce(p_recorded, now()), p_battery)
  on conflict (vehicle_id) do update set driver_id = excluded.driver_id, route_id = excluded.route_id, lat = excluded.lat, lng = excluded.lng,
    heading = excluded.heading, speed_mps = excluded.speed_mps, accuracy_m = excluded.accuracy_m, updated_at = now(),
    source = excluded.source, recorded_at = excluded.recorded_at, battery = excluded.battery;
  insert into public.shuttle_trail(vehicle_id, lat, lng) values (p_vehicle, p_lat, p_lng);
  delete from public.shuttle_trail where vehicle_id = p_vehicle and at < now() - interval '15 minutes';
end $$;
revoke all on function public.store_shuttle_fix(uuid, uuid, text, float8, float8, real, real, real, timestamptz, real) from public;

-- Driver phones (signed-in drivers) keep using this function; it now also records the trail.
create or replace function public.report_shuttle_position(p_vehicle uuid, p_lat float8, p_lng float8,
  p_heading real default null, p_speed real default null, p_accuracy real default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.app_role() not in ('driver','admin') then raise exception 'Only authorised drivers can share shuttle positions'; end if;
  perform public.store_shuttle_fix(p_vehicle, auth.uid(), 'phone', p_lat, p_lng, p_heading, p_speed, p_accuracy, now(), null);
end $$;

-- Trackers report through the server function, which looks up the vehicle by the hash of the device id.
create or replace function public.report_tracker_position(p_hash text, p_lat float8, p_lng float8,
  p_heading real default null, p_speed real default null, p_accuracy real default null,
  p_recorded timestamptz default null, p_battery real default null) returns text
language plpgsql security definer set search_path = public as $$
declare v uuid; last timestamptz;
begin
  select id into v from public.shuttle_vehicles where tracker_hash = p_hash and is_active;
  if not found then return 'unknown'; end if;
  select updated_at into last from public.shuttle_positions where vehicle_id = v;
  if last is not null and last > now() - interval '2 seconds' then return 'throttled'; end if;
  perform public.store_shuttle_fix(v, null, 'tracker', p_lat, p_lng, p_heading, p_speed, p_accuracy,
    case when p_recorded between now() - interval '10 minutes' and now() + interval '1 minute' then p_recorded else now() end, p_battery);
  return 'ok';
end $$;
revoke all on function public.report_tracker_position(text, float8, float8, real, real, real, timestamptz, real) from public;
-- Not granted to anonymous/authenticated: only the database owner (the server function) calls it.
