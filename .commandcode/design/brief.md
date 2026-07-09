# Ledgra Design Brief

## Register
**Product** — UI is the instrument. Operators who open these screens daily should move without thinking.

## Users & Context
- **Primary**: Individuals managing personal finances via envelope budgeting
- **Collaborative**: Household members sharing budgets, wallets, and debt visibility
- **Context**: Mobile-first PWA, desktop sidebar UX on large screens

## Product Purpose
Ledgra is an envelope budgeting tool with AI receipt capture. The **debt tracking** feature extends this to track liabilities: CC installment plans, flexi payments, and personal debts. Each debt is household-scoped, showing progress toward payoff.

## Voice
Clear, calm, direct — one verb per button, sentence case, no filler, no exclamation points.

## Anti-References
- Spreadsheets, confusing financial dashboards, punitive red numbers
- Generic SaaS cream-purple palette, centered hero by default

## Design Principles
- Progress is the motivator — show advancement clearly on every debt card
- All amounts in integer minor units (consistent with system)
- Follow established patterns: react-hook-form + Zod dialogs, server actions via FormData, revalidatePath
- Household-scoped, RLS-enforced
- Mobile-first: cards collapse, bottom nav, sheets for detail

## Visual Foundation
- Tailwind CSS v4, CSS custom properties, Emerald/Orange themes
- Chart colors: chart-1 (sage), chart-2 (ocean), chart-3 (amber), chart-4 (ember), chart-5 (iris)
- Fonts: Plus Jakarta Sans + JetBrains Mono (tabular nums)
- 1-4-9 rhythm system, Shadcn components, glass morphism

## Component Rules
- Controlled dialogs with react-hook-form + Zod
- Server actions receive FormData, validate, call Supabase, revalidatePath
- Cards show data at a glance with CardAction slot
- Delete dialogs confirm with reassignment option
- Empty states explain content + action to fill
