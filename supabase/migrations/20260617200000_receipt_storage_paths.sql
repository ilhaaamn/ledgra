-- Convert single storage_path (text) to storage_paths (jsonb array)
-- to support long receipts captured as multiple photos.

-- 1. Add new column
alter table public.receipts
  add column storage_paths jsonb not null default '[]'::jsonb;

-- 2. Migrate existing data: wrap single path into a jsonb array
update public.receipts
  set storage_paths = jsonb_build_array(storage_path)
  where storage_path is not null;

-- 3. Drop old column
alter table public.receipts
  drop column storage_path;