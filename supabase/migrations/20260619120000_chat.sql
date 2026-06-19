-- AI Chat feature: conversational interface for financial management
-- Users can create transactions, query spending, and get insights via chat

-- ============================================================
-- New tables
-- ============================================================

-- Chat conversations (threads)
create table if not exists public.chat_conversations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  household_id  uuid not null references public.households (id) on delete cascade,
  title         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Chat messages within conversations
create table if not exists public.chat_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content         text not null,
  tool_calls      jsonb,
  tool_call_id    text,
  metadata        jsonb default '{}',
  created_at      timestamptz not null default now()
);

-- Indexes for performance
create index if not exists chat_conversations_user_id_idx on public.chat_conversations (user_id);
create index if not exists chat_conversations_household_id_idx on public.chat_conversations (household_id);
create index if not exists chat_messages_conversation_id_idx on public.chat_messages (conversation_id);
create index if not exists chat_messages_created_at_idx on public.chat_messages (created_at);

-- ============================================================
-- updated_at trigger for chat_conversations
-- ============================================================

drop trigger if exists chat_conversations_set_updated_at on public.chat_conversations;
create trigger chat_conversations_set_updated_at before update on public.chat_conversations
  for each row execute function public.set_updated_at();

-- ============================================================
-- RLS policies
-- ============================================================

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

-- Conversations: user can access their own conversations
create policy "conversations_all_own" on public.chat_conversations
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Messages: user can access messages in their conversations
create policy "messages_select_own" on public.chat_messages
  for select to authenticated
  using (
    conversation_id in (
      select id from public.chat_conversations
      where user_id = (select auth.uid())
    )
  );

create policy "messages_insert_own" on public.chat_messages
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and conversation_id in (
      select id from public.chat_conversations
      where user_id = (select auth.uid())
    )
  );

create policy "messages_delete_own" on public.chat_messages
  for delete to authenticated
  using (
    conversation_id in (
      select id from public.chat_conversations
      where user_id = (select auth.uid())
    )
  );

-- ============================================================
-- Realtime: publish chat tables for live updates
-- ============================================================

do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; end $$;
