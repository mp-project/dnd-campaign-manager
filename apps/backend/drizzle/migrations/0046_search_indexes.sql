-- Hand fix: search needs pg_trgm (similar words, typos) and unaccent (ä = a). Both are trusted
-- extensions, so the database owner may create them (the app user in the cluster).
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
-- unaccent() is only STABLE (its dictionary could change), so an index can't use it directly; this
-- wrapper names the dictionary and is IMMUTABLE. Queries must use the same expression to hit the index.
CREATE OR REPLACE FUNCTION immutable_unaccent(value text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, value) $$;--> statement-breakpoint
CREATE INDEX "assets_title_search_idx" ON "assets" USING gin (lower(immutable_unaccent("title")) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "tags_name_search_idx" ON "tags" USING gin (lower(immutable_unaccent("name")) gin_trgm_ops);
