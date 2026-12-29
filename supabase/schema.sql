-- NO TRACE — optional cloud save sync (Supabase / PostgREST).
-- Run this in the Supabase SQL editor, then set VITE_SUPABASE_URL and
-- VITE_SUPABASE_ANON_KEY in your .env file (and in your host's env settings).
--
-- Saves are keyed by a player-chosen "sync phrase" (sync_code) plus a slot.
-- This is a simple shared-secret scheme for a single-player game: anyone who
-- knows a sync phrase can read and overwrite those slots. Do not store secrets
-- in the save. The game is fully playable with local saves only.

create table if not exists public.no_trace_saves (
  id text primary key,
  sync_code text not null,
  slot text not null,
  meta jsonb not null default '{}'::jsonb,
  save jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists no_trace_saves_sync_code_idx on public.no_trace_saves (sync_code);

alter table public.no_trace_saves enable row level security;

-- The game uses the anon key, so allow anonymous read/write on this table.
-- If you want tighter rules later, replace these with policies you control.
drop policy if exists "no_trace_saves_select" on public.no_trace_saves;
drop policy if exists "no_trace_saves_insert" on public.no_trace_saves;
drop policy if exists "no_trace_saves_update" on public.no_trace_saves;
drop policy if exists "no_trace_saves_delete" on public.no_trace_saves;

create policy "no_trace_saves_select" on public.no_trace_saves for select to anon using (true);
create policy "no_trace_saves_insert" on public.no_trace_saves for insert to anon with check (true);
create policy "no_trace_saves_update" on public.no_trace_saves for update to anon using (true) with check (true);
create policy "no_trace_saves_delete" on public.no_trace_saves for delete to anon using (true);
