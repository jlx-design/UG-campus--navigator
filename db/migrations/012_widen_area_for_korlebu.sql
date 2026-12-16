-- Widen the allowed coordinate area so the Korle Bu site (centre 5.5378, -0.2274) fits alongside Legon.
alter table public.locations drop constraint locations_lat_check, add constraint locations_lat_check check (lat >= 5.52 and lat <= 5.70);
alter table public.locations drop constraint locations_lng_check, add constraint locations_lng_check check (lng >= -0.25 and lng <= -0.15);
