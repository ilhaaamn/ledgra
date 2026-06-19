import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai"
import { createOpenAI } from "@ai-sdk/openai"

import {
  requireUser,
  getProfile,
  getEnvelopes,
  getWallets,
  getRecentTransactions,
} from "@/lib/queries"
import { buildSystemPrompt } from "@/lib/chat/system-prompt"
import {
  createTransactionTool,
  querySpendingTool,
  getBudgetStatusTool,
} from "@/lib/chat/tools"

const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY ?? "",
})

export const maxDuration = 30

export async function POST(request: Request) {
  const { user } = await requireUser()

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

  const [profile, envelopes, wallets, recentTransactions] = await Promise.all([
    getProfile(),
    getEnvelopes(householdId),
    getWallets(),
    getRecentTransactions(20, undefined, householdId),
  ])

  const systemPrompt = buildSystemPrompt({
    profile,
    envelopes,
    wallets,
    recentTransactions,
  })

  const result = streamText({
    model: openrouter("openai/gpt-4o"),
    system: systemPrompt,
    messages: await convertToModelMessages(messages),
    tools: {
      createTransaction: createTransactionTool(
        user.id,
        householdId,
        profile.currency_decimals,
        profile.default_currency,
      ),
      querySpending: querySpendingTool(
        householdId,
        profile.currency_decimals,
        profile.default_currency,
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
