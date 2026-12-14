-- ============================================================================
-- 003_grant_table_privileges.sql
-- Fixes "permission denied for table ..." (PostgREST error 42501).
--
-- Supabase normally grants table privileges to the `anon` / `authenticated`
-- / `service_role` roles automatically. Tables created by a raw SQL migration
-- can miss those grants, so the API returns 401 "permission denied for table"
-- *before* RLS is even evaluated.
--
-- This restores the standard Supabase privileges. Row-Level Security (RLS)
-- stays enabled, so users can only read/write their own household's data.
-- Safe to run more than once.
-- ============================================================================

-- Schema access
grant usage on schema public to anon, authenticated, service_role;

-- Existing tables
grant all on all tables in schema public to anon, authenticated, service_role;

-- Sequences (needed if any table uses serial/identity columns)
grant all on all sequences in schema public to anon, authenticated, service_role;

-- Functions / RPCs
grant all on all functions in schema public to anon, authenticated, service_role;

-- Future objects created in this schema
alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on functions to anon, authenticated, service_role;
