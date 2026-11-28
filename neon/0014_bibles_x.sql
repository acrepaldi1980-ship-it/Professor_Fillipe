-- shard 2 only (apply with NEON_SHARD=2; the main shard is full). The migrate script skips files that carry this marker.
-- Bible versions hosted on Neon (M25, D-32): the app reads them next to the ones on Supabase (the Supabase service key is not available to the build, and Neon has room).
create table if not exists bible_versions_x (
  id text primary key,
  name text not null,
  abbreviation text not null,
  language text not null,
  audience text not null default 'general',
  license text not null,
  attribution text not null,
  origin_url text,
  pub_year int,
  book_count int not null default 0,
  verse_count int not null default 0,
  source_sha256 text,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists bible_verses_x (
  version_id text not null references bible_versions_x(id) on delete cascade,
  ref text not null,
  book_code text not null,
  chapter int not null,
  verse int not null,
  text text not null,
  primary key (version_id, ref)
);
create index if not exists bible_verses_x_chapter on bible_verses_x (version_id, book_code, chapter, verse);
grant select on bible_versions_x, bible_verses_x to app_reader;
