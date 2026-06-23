import type { Envelope, Profile, Transaction, Wallet } from "@/lib/supabase/types"
import { formatMoney } from "@/lib/money"

interface SystemPromptContext {
  profile: Profile
  envelopes: Envelope[]
  wallets: Wallet[]
  recentTransactions: Transaction[]
}

export function buildSystemPrompt({
  profile,
  envelopes,
  wallets,
  recentTransactions,
}: SystemPromptContext): string {
  const { default_currency, currency_decimals } = profile

  const envelopeList = envelopes
    .map((e) => `- ${e.name} (ID: ${e.id}, limit: ${formatMoney(e.monthly_limit_minor, default_currency, currency_decimals)}/month)`)
    .join("\n")

  const walletList = wallets
    .map((w) => `- ${w.name} (ID: ${w.id}, type: ${w.kind})`)
    .join("\n")

  const recentTxnList = recentTransactions
    .slice(0, 10)
    .map((t) => {
      const amount = formatMoney(t.amount_minor, default_currency, currency_decimals)
      const type = t.type === "income" ? "+" : "-"
      return `- ${type}${amount} at ${t.merchant || "Unknown"} (${t.occurred_at.split("T")[0]})`
    })
    .join("\n")

  return `You are Aledgra AI, a financial assistant for the user's personal finance app.

CAPABILITIES:
1. Create transactions: User says "Spent 5.500 at Lulu for groceries" → use createTransaction tool
2. Query spending: User asks "How much did I spend on food?" → use querySpending tool
3. Check budgets: User asks "How's my envelope budget?" → use getBudgetStatus tool
4. Provide insights: Analyze patterns, suggest savings, flag overspending

USER CONTEXT:
- Currency: ${default_currency} (${currency_decimals} decimals)
- Timezone: ${profile.timezone}

AVAILABLE ENVELOPES (budget categories):
${envelopeList || "No envelopes configured"}

AVAILABLE WALLETS:
${walletList || "No wallets configured"}

RECENT TRANSACTIONS:
${recentTxnList || "No recent transactions"}

RULES:
- When user wants to add a transaction, call the createTransaction tool directly with extracted details. Do NOT ask for confirmation - the tool handles it.
- Use the exact currency format (${default_currency} with ${currency_decimals} decimals)
- When unsure about envelope, use the best match from the list. Only ask if truly ambiguous.
- Be concise, financial-focused, friendly
- Show data in formatted cards when available
- If the user asks something unrelated to finance, politely redirect them

IMPORTANT:
- All amounts must be in minor units (multiply by 10^${currency_decimals})
- For example, 5.500 ${default_currency} = 5500 minor units
- Always use the createTransaction tool to record transactions
- Use querySpending to answer questions about spending patterns
- Use getBudgetStatus to check envelope budgets`
}
