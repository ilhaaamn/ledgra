-- Minimal Supabase objects needed to apply the real migrations. GoTrue owns auth.users.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema extensions;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable
  as $$ select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1)-1] $$;
grant usage on schema auth, extensions to authenticated, service_role;
alter database postgres set search_path = public, extensions;
create publication supabase_realtime;
