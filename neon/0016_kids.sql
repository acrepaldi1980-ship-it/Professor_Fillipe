-- Filipe Kids (Prompt 4.6). Neon shard 3, own role kids_rw (KIDS_DATABASE_URL). See docs/KIDS_COMPLIANCE.md.
-- A child profile holds ONLY a nickname and an age band. No e-mail, phone, photo, location, birth date or real-name field exists.
create table if not exists kids_guardians (
  user_id text primary key,                 -- the adult's account id
  pin_hash text not null,                   -- scrypt, never the PIN
  pin_salt text not null,
  failed int not null default 0,
  locked_until timestamptz,
  consent_at timestamptz not null,          -- the adult confirmed being the legal guardian and accepted the kids terms
  consent_version text not null,
  daily_limit_min int not null default 30 check (daily_limit_min between 5 and 240),
  tz text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now()
);
create table if not exists kids_profiles (
  id uuid primary key default gen_random_uuid(),
  guardian_id text not null references kids_guardians(user_id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  age_band text not null check (age_band in ('3-5','6-8','9-11')),
  created_at timestamptz not null default now()
);
create index if not exists kids_profiles_guardian on kids_profiles (guardian_id);
create table if not exists kids_content (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('story','lesson')),
  band text not null check (band in ('3-5','6-8','9-11')),
  lang text not null default 'pt-BR',
  slug text not null,
  title text not null,
  body jsonb not null,                      -- see lib/kids/schema.ts
  bedtime boolean not null default false,
  status text not null default 'draft' check (status in ('draft','reviewed','published')),
  educator_by text, educator_at timestamptz,         -- first human approval (educator)
  theology_by text, theology_at timestamptz,         -- second human approval (theological council); must be a different person
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (slug, band, lang)
);
create index if not exists kids_content_list on kids_content (status, band, lang, kind);
create table if not exists kids_audio (
  content_id uuid primary key references kids_content(id) on delete cascade,
  duration_s real not null,
  mp3 bytea not null
);
create table if not exists kids_activity (   -- kept 90 days, then only weekly counters; deleted with the profile
  id bigserial primary key,
  profile_id uuid not null references kids_profiles(id) on delete cascade,
  content_id uuid references kids_content(id) on delete set null,
  day date not null default current_date,
  seconds int not null default 0,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists kids_activity_profile on kids_activity (profile_id, day);
create table if not exists kids_verses (       -- verses the child learned (a verse is "learned" after the choice game)
  profile_id uuid not null references kids_profiles(id) on delete cascade,
  ref text not null,
  learned_at timestamptz not null default now(),
  primary key (profile_id, ref)
);
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'kids_rw') then create role kids_rw login; end if;
end $$;
grant usage on schema public to kids_rw;
grant select, insert, update, delete on kids_guardians, kids_profiles, kids_content, kids_audio, kids_activity, kids_verses to kids_rw;
grant usage, select on sequence kids_activity_id_seq to kids_rw;
