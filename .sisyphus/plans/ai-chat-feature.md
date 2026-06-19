# AI Chat Interface - Technical Specification

## Overview

Add an AI-powered chat interface to Ledgra that allows users to:
1. Create transactions via natural language
2. Query their financial data (spending, budgets, goals)
3. Get intelligent insights and suggestions

---

## Architecture Decisions

### AI Provider: Vercel AI SDK (Provider-Agnostic)
Using **Vercel AI SDK** (`ai` package) which supports:
- OpenAI (GPT-4, GPT-4o)
- Anthropic (Claude)
- Google (Gemini)
- Any OpenAI-compatible API

**Why**: The existing receipt processing uses a custom endpoint (`SUMOPOD_BASE_URL`). Vercel AI SDK provides:
- Streaming responses out of the box
- Function calling / tool use for transaction creation
- Provider switching via env vars only
- Built-in React hooks for chat UI

**Decision needed**: Which provider to use for production (OpenAI, Anthropic, or keep SUMOPOD)

### Chat Storage: Supabase
- New `chat_conversations` table for conversation threads
- New `chat_messages` table for individual messages
- RLS policies for per-user isolation
- Household-aware (messages scoped to household context)

### UI: Floating Slide-Over + Keyboard Shortcut
- Floating button (bottom-right) opens slide-over panel
- Keyboard shortcut `Cmd+K` / `Ctrl+K` to toggle
- Responsive: full-screen on mobile, 400px panel on desktop
- Persists across page navigation

---

## Database Schema

### chat_conversations
```sql
CREATE TABLE public.chat_conversations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  household_id  uuid REFERENCES public.households(id) ON DELETE CASCADE,
  title         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
```

### chat_messages
```sql
CREATE TABLE public.chat_messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role            text NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content         text NOT NULL,
  tool_calls      jsonb,           -- For function calling results
  tool_call_id    text,            -- For tool response messages
  metadata        jsonb DEFAULT '{}',  -- Transaction IDs created, etc.
  created_at      timestamptz NOT NULL DEFAULT now()
);
```

### Indexes
```sql
CREATE INDEX idx_chat_conversations_user ON chat_conversations(user_id);
CREATE INDEX idx_chat_conversations_household ON chat_conversations(household_id);
CREATE INDEX idx_chat_messages_conversation ON chat_messages(conversation_id);
CREATE INDEX idx_chat_messages_created ON chat_messages(created_at);
```

### RLS Policies
```sql
ALTER TABLE chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "conversations_all_own" ON chat_conversations
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "messages_all_own" ON chat_messages
  FOR ALL TO authenticated
  USING (
    conversation_id IN (
      SELECT id FROM chat_conversations WHERE user_id = (select auth.uid())
    )
  );
```

---

## API Routes

### POST /api/chat
Streaming chat endpoint using Vercel AI SDK.

```typescript
// src/app/api/chat/route.ts
import { streamText, tool } from 'ai'
import { z } from 'zod'

export async function POST(req: Request) {
  const { messages, conversationId, householdId } = await req.json()
  
  // Authenticate user
  const { supabase, user } = await requireUser()
  
  // Get financial context for AI
  const [envelopes, wallets, recentTxns] = await Promise.all([
    getEnvelopes(householdId),
    getWallets(),
    getRecentTransactions(20, undefined, householdId),
  ])
  
  const result = streamText({
    model: openai('gpt-4o'),  // or anthropic('claude-3-5-sonnet')
    system: buildSystemPrompt({ user, envelopes, wallets, recentTxns }),
    messages,
    tools: {
      createTransaction: tool({
        description: 'Create a new financial transaction',
        parameters: z.object({
          type: z.enum(['income', 'expense']),
          amount: z.number(),
          merchant: z.string().optional(),
          note: z.string().optional(),
          envelopeId: z.string().uuid().optional(),
          walletId: z.string().uuid().optional(),
          occurredAt: z.string().datetime().optional(),
        }),
        execute: async (params) => {
          // Create transaction in Supabase
          const txn = await createTransactionFromChat(user.id, householdId, params)
          return { success: true, transactionId: txn.id }
        },
      }),
      querySpending: tool({
        description: 'Query spending data with filters',
        parameters: z.object({
          dateRange: z.object({ from: z.string(), to: z.string() }).optional(),
          envelopeId: z.string().uuid().optional(),
          groupBy: z.enum(['day', 'week', 'month', 'envelope']).optional(),
        }),
        execute: async (params) => {
          return await querySpendingData(user.id, householdId, params)
        },
      }),
      getBudgetStatus: tool({
        description: 'Get current budget/envelope status',
        parameters: z.object({}),
        execute: async () => {
          return await getEnvelopesWithSpend(undefined, householdId)
        },
      }),
    },
  })
  
  return result.toDataStreamResponse()
}
```

---

## UI Components

### ChatPanel (Slide-Over)
```
src/components/chat/
├── chat-panel.tsx          # Main slide-over container
├── chat-messages.tsx       # Message list with auto-scroll
├── chat-message.tsx        # Individual message bubble
├── chat-input.tsx          # Textarea with send button
├── chat-trigger.tsx        # Floating action button
├── transaction-card.tsx    # Inline transaction preview
└── budget-card.tsx         # Inline budget status card
```

### Component Structure
```tsx
// chat-panel.tsx
<Sheet>
  <SheetContent side="right" className="w-full sm:max-w-md">
    <SheetHeader>
      <SheetTitle>Ledgra AI</SheetTitle>
    </SheetHeader>
    <ChatMessages messages={messages} />
    <ChatInput onSend={handleSend} disabled={isLoading} />
  </SheetContent>
</Sheet>
```

---

## System Prompt

```
You are Ledgra AI, a financial assistant for the user's personal finance app.

CAPABILITIES:
1. Create transactions: "Spent 5.500 at Lulu for groceries" → createTransaction
2. Query spending: "How much did I spend on food?" → querySpending
3. Check budgets: "How's my envelope budget?" → getBudgetStatus
4. Provide insights: Analyze patterns, suggest savings, flag overspending

CONTEXT:
- User's currency: {currency} (decimals: {decimals})
- Available envelopes: {envelopes_list}
- Available wallets: {wallets_list}
- Recent transactions: {recent_transactions}

RULES:
- Always confirm before creating transactions
- Use the exact currency format (e.g., BHD with 3 decimals)
- When unsure about envelope, suggest options and ask
- Be concise, financial-focused
- Show data in formatted cards when available

TOOLS:
- createTransaction: Record new income/expense
- querySpending: Get filtered spending data
- getBudgetStatus: Check envelope budgets
```

---

## Features (Phased)

### Phase 1 - Core (Implement Now)
1. ✅ Transaction creation via natural language
2. ✅ Spending queries with date/category filters
3. ✅ Budget status checks
4. ✅ Chat history persistence

### Phase 2 - Enhanced (After Approval)
5. Smart envelope suggestions based on merchant
6. Goal tracking ("Am I on track to save X?")
7. Recurring transaction management
8. Receipt search via chat

### Phase 3 - Advanced (Future)
9. Spending alerts/notifications
10. Multi-language support
11. Voice input
12. Export chat summaries

---

## Environment Variables

```env
# AI Provider (choose one)
OPENAI_API_KEY=sk-...
# or
ANTHROPIC_API_KEY=sk-ant-...
# or keep existing
SUMOPOD_BASE_URL=...
SUMOPOD_API_KEY=...
```

---

## File Changes Required

### New Files
1. `supabase/migrations/20260619120000_chat.sql` - Schema
2. `src/app/api/chat/route.ts` - Streaming endpoint
3. `src/components/chat/chat-panel.tsx` - Main container
4. `src/components/chat/chat-messages.tsx` - Message list
5. `src/components/chat/chat-message.tsx` - Message bubble
6. `src/components/chat/chat-input.tsx` - Input component
7. `src/components/chat/chat-trigger.tsx` - FAB trigger
8. `src/components/chat/transaction-card.tsx` - Inline txn card
9. `src/lib/chat/system-prompt.ts` - AI prompt builder
10. `src/lib/chat/tools.ts` - AI tool definitions
11. `src/lib/chat/queries.ts` - Chat-specific queries

### Modified Files
1. `src/app/(app)/layout.tsx` - Add ChatPanel provider
2. `src/lib/queries.ts` - Add chat query functions
3. `package.json` - Add `ai` and provider SDK

---

## Dependencies to Add

```json
{
  "ai": "^4.0.0",
  "@ai-sdk/openai": "^1.0.0",
  "@ai-sdk/anthropic": "^1.0.0"
}
```

---

## Questions for User

1. **AI Provider**: OpenAI, Anthropic, or keep SUMOPOD?
2. **Chat History**: Persist conversations (recommended) or ephemeral?
3. **UI Placement**: Floating slide-over only, or also dedicated /chat page?
4. **Features**: Which phases to include? (Phase 1 is default)
5. **Household**: Should AI have access to all household data or just user's?
