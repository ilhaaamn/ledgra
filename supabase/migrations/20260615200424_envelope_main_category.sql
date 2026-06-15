-- Add fixed main categories to envelopes.
-- Main categories are system-defined budgeting buckets; envelopes are user-created
-- sub-categories that belong to one main category.

do $$ begin
  create type public.envelope_main_category as enum (
    'income',
    'spending',
    'bills',
    'savings',
    'debt',
    'investments'
  );
exception when duplicate_object then null; end $$;

alter table public.envelopes
  add column if not exists main_category public.envelope_main_category
  not null default 'spending';
