import { canUseWallet } from "@/lib/wallet-access"
import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai"
import { createOpenAI } from "@ai-sdk/openai"

import { requireUser, getProfile } from "@/modules/identity/queries"
import { getHousehold } from "@/modules/households/queries"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { getWallets } from "@/modules/wallets/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"
import { decimalsFor } from "@/lib/money"
import { buildSystemPrompt } from "@/modules/assistant/system-prompt"
import {
  createTransactionTool,
  querySpendingTool,
  getBudgetStatusTool,
} from "@/modules/assistant/tools"

const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY ?? "",
})

const chatModel = process.env.AI_CHAT_MODEL ?? "openai/gpt-4o"

export const maxDuration = 30

export async function POST(request: Request) {
  await requireUser()

  const { messages, householdId }: { messages: UIMessage[]; householdId: string } =
    await request.json()

  if (!messages?.length) {
    return Response.json(
      { error: "Messages are required" },
      { status: 400 },
    )
  }

  if (!householdId) {
    return Response.json(
      { error: "householdId is required" },
      { status: 400 },
    )
  }

  const ledger = await getHousehold(householdId)
  if (!ledger) return Response.json({ error: "Check household currency." }, { status: 400 })
  const [viewer, envelopes, allWallets, recentTransactions] = await Promise.all([
    getProfile(),
    getEnvelopes({ kind: "household", householdId }),
    getWallets(),
    getRecentTransactions(20, undefined, { kind: "household", householdId }),
  ])

  const profile = {
    ...viewer, default_currency: ledger.currency_code,
    currency_decimals: decimalsFor(ledger.currency_code), timezone: ledger.reporting_timezone,
  }
  const wallets = allWallets.filter(w => canUseWallet(w, ledger.id, ledger.currency_code))
  const systemPrompt = buildSystemPrompt({
    profile,
    envelopes,
    wallets,
    recentTransactions,
  })

  const result = streamText({
    model: openrouter(chatModel),
    system: systemPrompt,
    messages: await convertToModelMessages(messages),
    tools: {
      createTransaction: createTransactionTool(ledger.currency_code),
      querySpending: querySpendingTool(
        householdId,
        profile.currency_decimals,
        profile.default_currency,
        profile.timezone,
      ),
      getBudgetStatus: getBudgetStatusTool(
        householdId,
        profile.currency_decimals,
        profile.default_currency,
      ),
    },
    stopWhen: stepCountIs(5),
  })

  return result.toUIMessageStreamResponse()
}
