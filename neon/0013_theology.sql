-- shard 2 only (apply with NEON_SHARD=2; the main shard is full). The migrate script skips files that carry this marker.
-- M25 Systematic Theology (public, no personal data). Taxonomy lives in seed/taxonomia/*.json (versioned in the repo); these tables hold what is derived from the library.
-- Topic of each library passage, found by vectors and rules (never invented): source = rule | vector | manual, view = the tradition the passage argues from.
create table if not exists chunk_topics (
  chunk_id text not null,
  topic_id text not null,
  score real not null default 0,
  source text not null default 'rule',
  view text,
  created_at timestamptz not null default now(),
  primary key (chunk_id, topic_id)
);
create index if not exists chunk_topics_topic on chunk_topics (topic_id, score desc);

-- On-demand translations of library passages, kept forever (translate once, serve many).
create table if not exists chunk_translations (
  chunk_id text not null,
  lang text not null check (lang in ('pt-BR','en','es','it')),
  body text not null,
  model text,
  created_at timestamptz not null default now(),
  primary key (chunk_id, lang)
);

-- Fixed theological glossary per language: the same concept always gets the same term.
create table if not exists theology_glossary (
  concept text not null,
  lang text not null check (lang in ('pt-BR','en','es','it')),
  term text not null,
  definition text,
  primary key (concept, lang)
);

-- Checked lessons, one per topic x language x level x lenses x Bible version (spec 8.25).
create table if not exists lesson_cache (
  key text primary key,
  topic_id text not null,
  response jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists lesson_cache_topic on lesson_cache (topic_id);

-- Source catalog and license sheet of each work or Bible version (docs/LICENSES.md model, section 14.8).
create table if not exists source_catalog (
  id text primary key,
  kind text not null,
  title text not null,
  author text,
  year int,
  language text,
  license text not null,
  license_status text not null default 'pending_review' check (license_status in ('approved','pending_review','rejected')),
  origin_url text,
  attribution text,
  is_derivation boolean not null default false,
  notes text,
  updated_at timestamptz not null default now()
);

-- The cache role may read and write only what is shared and holds nothing personal.
grant select, insert, update on lesson_cache, chunk_translations to cache_rw;

alter table source_catalog add column if not exists tradition text;

grant select, insert, update, delete on chunk_topics to cache_rw;
