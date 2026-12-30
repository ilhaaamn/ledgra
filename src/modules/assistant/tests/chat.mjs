import assert from "node:assert/strict"
import { z } from "zod"
import { loadLibrary, loadPostingAction } from "../../../../tests/load-library.mjs"

export async function checkChat({ a, b, shared, walletA, walletB, dates, money, all, selected }) {
  const { db } = shared
  const { household_id } = a
  const chat = loadLibrary("../modules/assistant/tools", {
    "./proposal": loadLibrary("../modules/assistant/proposal", { zod: { z }, "@/lib/money": money }),
    ai: { tool: config => config }, zod: { z },
    "@/lib/dates": dates, "@/lib/money": money, ...shared.modules,
    "@/lib/supabase/server": { createClient: () => db },
  })

  // Invoke the actual route with a deterministic stream boundary. No model request.
  const { POST } = loadLibrary("../app/api/chat/route", {
    ...shared.modules,
    "@/lib/money": money,
    "@/modules/assistant/tools": chat,
    "@/lib/wallet-access": loadLibrary("wallet-access"),
    "@/modules/assistant/system-prompt": loadLibrary("../modules/assistant/system-prompt", {
      "@/lib/dates": dates, "@/lib/money": money,
    }),
    "@ai-sdk/openai": { createOpenAI: () => () => "local" },
    ai: {
      convertToModelMessages: messages => messages,
      stepCountIs: count => count,
      streamText: ({ system, tools }) => ({
        async toUIMessageStreamResponse() {
          assert.match(system, /Groceries/)
          assert.match(system, /12\.345/)
          assert.ok(!system.includes(walletB.id))
          const spend = await tools.querySpending.execute({ limit: 1 })
          const status = await tools.getBudgetStatus.execute({})
          return Response.json([spend.summary.count, status.budgets[0].name])
        },
      }),
    },
  })
  const response = await POST(new Request("http://localhost/api/chat", {
    method: "POST", body: JSON.stringify({ householdId: household_id, messages: [{ role: "user", parts: [] }] }),
  }))
  assert.deepEqual(await response.json(), [1, "Groceries"])

  const proposal = chat.createTransactionTool("BHD").inputSchema
  const large = { type: "expense", amount: "9007199254740.991", currency: "BHD" }
  assert.equal(money.parseAmountToMinor(proposal.parse(large).amount, 3), Number.MAX_SAFE_INTEGER)
  assert.equal(proposal.safeParse({ ...large, amount: "1e3" }).success, false)
  // Cross the same proposal → confirmed manual action boundary as the chat card.
  for (const [actor, wallet, currency, amount, minor] of [
    [a, walletA, "BHD", "12.345", 12345], [b, walletB, "USD", "12.34", 1234],
  ]) {
    const input = chat.createTransactionTool(currency).inputSchema.parse({
      type: "expense", amount, currency, walletId: wallet.id, occurredAt: "2026-06-15",
    })
    const paths = []
    const { createTransaction, deleteTransaction } = loadPostingAction("transactions", {
      "@/lib/dates": dates, "@/lib/money": money, ...actor.modules,
      "next/cache": { revalidatePath: path => paths.push(path) },
    })
    const form = new FormData()
    for (const [key, value] of Object.entries({
      household_id: actor.household_id, type: input.type, amount: input.amount,
      currency_code: input.currency, occurred_at: input.occurredAt, wallet_id: input.walletId,
      merchant: "Confirmed proposal",
    })) form.set(key, value)
    const balance = async () => (await actor.readers.getWalletsWithBalance())[0].available_minor
    const before = await balance()
    form.set("wallet_id", actor === a ? walletB.id : walletA.id)
    assert.equal((await createTransaction(form)).ok, false)
    assert.deepEqual(paths, [])
    assert.equal(await balance(), before)
    form.set("wallet_id", input.walletId)
    assert.ok((await createTransaction(form)).ok)
    const matches = async scope => (await actor.readers.getRecentTransactions(50, undefined, scope === undefined ? all : selected(scope)))
      .filter(row => row.merchant === "Confirmed proposal")
    const rows = await matches(actor.household_id)
    assert.equal(rows.length, 1)
    assert.deepEqual(await matches(), rows)
    assert.equal(rows[0].source, "manual")
    assert.equal(rows[0].user_id, actor.user_id)
    assert.equal(rows[0].amount_minor, minor)
    assert.equal(await balance(), before - minor)
    assert.ok((await deleteTransaction(rows[0].id)).ok)
    assert.equal(await balance(), before)
  }
  return chat
}
