-- Rádio do Filipe (Prompt 4.4): daily audio episode per student. Lives on shard 3 (library shard with free space). Only a dedicated role (radio_rw) can touch these tables.
-- user_id is the Supabase auth user id (text). No question text or personal data beyond the first name used in the greeting.
create table if not exists radio_prefs (
  user_id text primary key,
  enabled boolean not null default true,
  minutes int not null default 10 check (minutes in (5, 10, 15)),
  music boolean not null default false,
  tz text not null default 'America/Sao_Paulo',
  lang text not null default 'pt-BR',
  version_id text,
  voice_commands boolean not null default true,
  name text,
  path_id text,
  updated_at timestamptz not null default now()
);
create table if not exists radio_episodes (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  day date not null,
  minutes int not null,
  status text not null default 'queued' check (status in ('queued','scripting','voicing','ready','failed')),
  title text,
  script jsonb,          -- [{id, kind, text, ref?}] in speaking order
  chapters jsonb,        -- [{kind, title, start_s}]
  duration_s real,
  bytes int,
  cost jsonb,            -- measured: tokens, tts_seconds, estimated_brl
  error text,
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  unique (user_id, day)
);
create index if not exists radio_episodes_user on radio_episodes (user_id, day desc);
create table if not exists radio_segments (
  episode_id uuid not null references radio_episodes(id) on delete cascade,
  idx int not null,
  duration_s real not null,
  mp3 bytea not null,
  primary key (episode_id, idx)
);
create table if not exists radio_feeds (
  token text primary key,
  user_id text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists radio_feeds_user on radio_feeds (user_id);
create table if not exists radio_saves (
  id bigserial primary key,
  user_id text not null,
  episode_id uuid,
  text text not null,
  ref text,
  created_at timestamptz not null default now()
);
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'radio_rw') then create role radio_rw login; end if;
end $$;
grant usage on schema public to radio_rw;
grant select, insert, update, delete on radio_prefs, radio_episodes, radio_segments, radio_feeds, radio_saves to radio_rw;
grant usage, select on sequence radio_saves_id_seq to radio_rw;
