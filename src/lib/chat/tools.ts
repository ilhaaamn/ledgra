import { tool } from "ai"
import { z } from "zod"

import { createClient } from "@/lib/supabase/server"
import { getEnvelopesWithSpend } from "@/lib/queries"
import { formatMoney } from "@/lib/money"

export function createTransactionTool(
  userId: string,
  householdId: string,
  decimals: number,
  currencyCode: string,
) {
  return tool({
    description: "Create a new financial transaction (income or expense)",
    inputSchema: z.object({
      type: z.enum(["income", "expense"]).describe("Transaction type"),
      amount: z.number().positive().describe("Amount in major units (e.g., 5.500)"),
      merchant: z.string().optional().describe("Merchant or vendor name"),
      note: z.string().optional().describe("Additional note or description"),
      envelopeId: z.string().uuid().optional().describe("Envelope/category ID"),
      walletId: z.string().uuid().optional().describe("Wallet ID"),
      occurredAt: z
        .string()
        .datetime()
        .optional()
        .describe("Transaction date (ISO format)"),
    }),
    execute: async ({
      type,
      amount,
      merchant,
      note,
      envelopeId,
      walletId,
      occurredAt,
    }) => {
      const supabase = await createClient()
      const amount_minor = Math.round(amount * 10 ** decimals)

      const { data, error } = await supabase
        .from("transactions")
        .insert({
          user_id: userId,
          household_id: householdId,
          type,
          amount_minor,
          merchant: merchant || null,
          note: note || null,
          envelope_id: envelopeId || null,
          wallet_id: walletId || null,
          occurred_at: occurredAt || new Date().toISOString(),
          source: "manual",
        })
        .select("id, amount_minor, type, merchant, occurred_at")
        .single()

      if (error) {
        return { success: false, error: error.message }
      }

      return {
        success: true,
        transaction: {
          id: data.id,
          type: data.type,
          amount: formatMoney(data.amount_minor, currencyCode, decimals),
          merchant: data.merchant,
          occurred_at: data.occurred_at,
        },
      }
    },
  })
}

export function querySpendingTool(
  householdId: string,
  decimals: number,
  currencyCode: string,
) {
  return tool({
    description: "Query spending data with optional filters",
    inputSchema: z.object({
      dateRange: z
        .object({
          from: z.string().describe("Start date (YYYY-MM-DD)"),
          to: z.string().describe("End date (YYYY-MM-DD)"),
        })
        .optional()
        .describe("Date range filter"),
      envelopeId: z
        .string()
        .uuid()
        .optional()
        .describe("Filter by specific envelope/category"),
      limit: z
        .number()
        .int()
        .positive()
        .max(100)
        .optional()
        .describe("Max transactions to return"),
    }),
    execute: async ({ dateRange, envelopeId, limit }) => {
      const supabase = await createClient()

      let query = supabase
        .from("transactions")
        .select("id, type, amount_minor, merchant, note, occurred_at, envelope_id")
        .eq("household_id", householdId)
        .order("occurred_at", { ascending: false })
        .limit(limit || 50)

      if (dateRange) {
        query = query
          .gte("occurred_at", dateRange.from)
          .lt("occurred_at", dateRange.to + "T23:59:59")
      }

      if (envelopeId) {
        query = query.eq("envelope_id", envelopeId)
      }

      const { data: transactions, error } = await query

      if (error) {
        return { success: false, error: error.message }
      }

      const totalExpense = transactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount_minor, 0)

      const totalIncome = transactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount_minor, 0)

      return {
        success: true,
        summary: {
          totalExpense: formatMoney(totalExpense, currencyCode, decimals),
          totalIncome: formatMoney(totalIncome, currencyCode, decimals),
          net: formatMoney(totalIncome - totalExpense, currencyCode, decimals),
          count: transactions.length,
        },
        transactions: transactions.map((t) => ({
          id: t.id,
          type: t.type,
          amount: formatMoney(t.amount_minor, currencyCode, decimals),
          merchant: t.merchant,
          note: t.note,
          occurred_at: t.occurred_at,
        })),
      }
    },
  })
}

export function getBudgetStatusTool(
  householdId: string,
  decimals: number,
  currencyCode: string,
) {
  return tool({
    description: "Get current budget/envelope status showing spent vs limit",
    inputSchema: z.object({}),
    execute: async () => {
      const envelopesWithSpend = await getEnvelopesWithSpend(undefined, householdId)

      const budgets = envelopesWithSpend.map((e) => ({
        name: e.name,
        limit: formatMoney(e.monthly_limit_minor, currencyCode, decimals),
        spent: formatMoney(e.spent_minor, currencyCode, decimals),
        remaining: formatMoney(
          e.monthly_limit_minor - e.spent_minor,
          currencyCode,
          decimals,
        ),
        percentUsed:
          e.monthly_limit_minor > 0
            ? Math.round((e.spent_minor / e.monthly_limit_minor) * 100)
            : 0,
        isOverBudget: e.spent_minor > e.monthly_limit_minor,
      }))

      const totalBudgetMinor = envelopesWithSpend.reduce(
        (sum, e) => sum + e.monthly_limit_minor,
        0,
      )
      const totalSpentMinor = envelopesWithSpend.reduce(
        (sum, e) => sum + e.spent_minor,
        0,
      )

      return {
        success: true,
        budgets,
        summary: {
          totalBudget: formatMoney(totalBudgetMinor, currencyCode, decimals),
          totalSpent: formatMoney(totalSpentMinor, currencyCode, decimals),
          overBudgetCount: budgets.filter((b) => b.isOverBudget).length,
        },
      }
    },
  })
}
