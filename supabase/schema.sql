-- Lecturade Supabase Postgres Schema

create extension if not exists pgcrypto;

create table if not exists public.lectures (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  graph_json jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.rooms (
  code text primary key,
  lecture_id uuid not null references public.lectures(id) on delete cascade,
  host_id uuid not null,
  status text not null default 'lobby',
  created_at timestamptz not null default now()
);

create index if not exists idx_rooms_lecture_id on public.rooms(lecture_id);

-- Row Level Security
alter table public.lectures enable row level security;
alter table public.rooms enable row level security;

-- Open hackathon policies for anon and authenticated roles
drop policy if exists "lectures_select_public" on public.lectures;
create policy "lectures_select_public"
  on public.lectures
  for select
  to anon, authenticated
  using (true);

drop policy if exists "lectures_insert_public" on public.lectures;
create policy "lectures_insert_public"
  on public.lectures
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "rooms_select_public" on public.rooms;
create policy "rooms_select_public"
  on public.rooms
  for select
  to anon, authenticated
  using (true);

drop policy if exists "rooms_insert_public" on public.rooms;
create policy "rooms_insert_public"
  on public.rooms
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "rooms_update_public" on public.rooms;
create policy "rooms_update_public"
  on public.rooms
  for update
  to anon, authenticated
  using (true)
  with check (true);
