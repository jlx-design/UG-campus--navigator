-- 011: a campus can have more than one site (UG: Legon and Korle Bu). Existing places stay on the main site.
alter table public.locations
  add column if not exists site text not null default 'main' check (site ~ '^[a-z][a-z0-9_]{0,23}$');
create index if not exists locations_site_idx on public.locations(site);
