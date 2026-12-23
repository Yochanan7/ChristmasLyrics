-- Anugraha Choir Songbook Schema for Supabase Postgres
-- Run this once in your Supabase Dashboard -> SQL Editor

create table if not exists public.categories (
  id text primary key,
  name text not null,
  description text not null default '',
  pinned boolean not null default false,
  sort_order integer not null default 0,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.songs (
  id text primary key,
  sn integer not null unique,
  category_id text not null references public.categories(id) on delete cascade,
  number text,
  type text,
  short_label text,
  title text not null,
  artist text not null default '',
  composer text,
  key text not null default '',
  capo text not null default 'None',
  tempo text not null default '',
  beat text not null default '',
  language text not null default 'Nepali',
  lyrics text not null default '',
  chord_notes text not null default '',
  chords jsonb not null default '{}'::jsonb,
  pending_lyrics boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_songs_sn on public.songs(sn);
create index if not exists idx_songs_category_id on public.songs(category_id);

-- Row Level Security: Choir members can read everything; only Netlify Functions (service_role) can write.
alter table public.categories enable row level security;
alter table public.songs enable row level security;

drop policy if exists "Public read categories" on public.categories;
create policy "Public read categories"
  on public.categories
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read songs" on public.songs;
create policy "Public read songs"
  on public.songs
  for select
  to anon, authenticated
  using (true);
