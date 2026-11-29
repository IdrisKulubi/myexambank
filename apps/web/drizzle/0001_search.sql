-- Full-text + trigram search for papers.
-- The generated "search" tsvector column and btree indexes are created in 0000_init.sql.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "papers_search_idx" ON "papers" USING gin ("search");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "papers_search_text_trgm_idx" ON "papers" USING gin ("search_text" gin_trgm_ops);
