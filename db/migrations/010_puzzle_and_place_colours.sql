-- 010: Campus Puzzle (event flyers, ticket links, saved events) and place colour themes.

-- ── Events: flyer, colour, tickets ──
alter table public.events
  add column if not exists flyer_version bigint,
  add column if not exists accent       text check (accent ~ '^#[0-9a-f]{6}$'),
  add column if not exists ticket_url   text check (ticket_url ~ '^https://' and char_length(ticket_url) <= 500),
  add column if not exists ticket_note  text check (char_length(ticket_note) <= 160),
  add column if not exists price_note   text check (char_length(price_note) <= 160);

-- Flyer images are kept in the database (resized in the browser to about 1080 px wide).
-- Only the server function serves them, at GET /flyer/<event id>?v=<flyer_version>.
create table if not exists public.event_flyers (
  event_id   uuid primary key references public.events(id) on delete cascade,
  mime       text not null check (mime in ('image/jpeg', 'image/webp', 'image/png')),
  data       text not null check (char_length(data) <= 1400000),   -- base64, about 1 MB of image at most
  width      int  check (width between 1 and 4000),
  height     int  check (height between 1 and 6000),
  updated_at timestamptz not null default now()
);
alter table public.event_flyers enable row level security;
create policy flyers_editor on public.event_flyers for all to authenticated
  using (public.is_editor()) with check (public.is_editor());
grant select, insert, update, delete on public.event_flyers to authenticated;

-- The admin screen sets events.flyer_version (unix seconds) after writing a flyer, so image URLs change and caches refresh.

-- ── Saved events ("Snap to plans") ──
create table if not exists public.saved_events (
  user_id    uuid not null default auth.uid() references neon_auth."user"(id) on delete cascade,
  event_id   uuid not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
alter table public.saved_events enable row level security;
create policy saved_events_own on public.saved_events for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.saved_events to authenticated;

-- ── Place colours ──
alter table public.location_categories add column if not exists theme_color text check (theme_color ~ '^#[0-9a-f]{6}$');
alter table public.locations           add column if not exists theme_color text check (theme_color ~ '^#[0-9a-f]{6}$');

update public.location_categories c set theme_color = v.col from (values
  ('academic', '#2563eb'), ('lecture_hall', '#4f46e5'), ('library', '#b4532a'), ('administration', '#475569'),
  ('hall', '#0f766e'), ('student_services', '#0891b2'), ('health', '#dc2626'), ('sports', '#15803d'),
  ('food', '#ea580c'), ('worship', '#7c3aed'), ('bank', '#a16207'), ('transport', '#334155'),
  ('business', '#db2777'), ('other', '#1d4ed8')
) as v(slug, col) where c.slug = v.slug and c.theme_color is null;
