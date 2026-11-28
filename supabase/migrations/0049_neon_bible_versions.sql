-- M25 (D-32): some Bible versions are hosted on Neon (Italian Bibles, Tradução para Tradutores, deuterocanonical books), so they have no row in bible_versions.
-- A student's main version may therefore be an id that only exists on Neon: drop the foreign key (the app validates the id against both catalogs).
alter table preferences drop constraint if exists preferences_main_version_id_fkey;
