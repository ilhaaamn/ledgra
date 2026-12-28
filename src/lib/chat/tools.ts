import { tool } from "ai"
import { z } from "zod"

import { createClient } from "@/lib/supabase/server"
import { calendarRange, parseDateRange } from "@/lib/dates"
import { getHouseholds, getMonthlyTotals, getEnvelopesWithSpend } from "@/lib/queries"
import { formatMoney, groupByCurrency, parseAmountToMinor, decimalsFor } from "@/lib/money"

export function createTransactionTool(code: string) {
  return tool({
    description: "Extract and prepare a new financial transaction (income or expense) for user confirmation",
    inputSchema: z.object({
      type: z.enum(["income", "expense"]).describe("Transaction type"),
      currency: z.literal(code),
      amount: z.string().refine(value => {
        try { return parseAmountToMinor(String(value), decimalsFor(code)) > 0 }
        catch { return false }
      }).describe("Plain decimal string in major units (e.g., 5.500)"),
      merchant: z.string().optional().describe("Merchant or vendor name"),
      note: z.string().optional().describe("Additional note or description"),
      envelopeId: z.string().uuid().optional().describe("Envelope/category ID"),
      walletId: z.string().uuid().optional().describe("Wallet ID"),
      occurredAt: z.union([z.iso.date(), z.iso.datetime({ offset: true })])
        .optional()
        .describe("Transaction date (ISO format)"),
    }),
  })
}

export function querySpendingTool(
  householdId: string,
  decimals: number,
  currencyCode: string,
  zone: string,
) {
  return tool({
    description: "Query spending data with optional filters",
    inputSchema: z.object({
      allHouseholds: z.boolean().optional().describe("Only for explicit all-household summaries"),
      dateRange: z
        .object({
          from: z.iso.date().describe("Start date (YYYY-MM-DD)"),
          to: z.iso.date().describe("End date (YYYY-MM-DD)"),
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
    execute: async ({ dateRange, envelopeId, limit, allHouseholds }) => {
      if (allHouseholds) {
        const groups = groupByCurrency(await getHouseholds())
        const summaries = await Promise.all(groups.map(async ([currency, ledgers]) => {
          const totals = await Promise.all(ledgers.map(h => getMonthlyTotals(
            parseDateRange(dateRange?.from, dateRange?.to, h.reporting_timezone), h.id,
          )))
          const income = totals.reduce((n, row) => n + row.income, 0)
          const expense = totals.reduce((n, row) => n + row.expense, 0)
          return { currency, income: formatMoney(income, currency), expense: formatMoney(expense, currency),
            net: formatMoney(income - expense, currency) }
        }))
        return { success: true, summaries }
      }
      const supabase = await createClient()

      let query = supabase
        .from("transactions")
        .select("id, type, amount_minor, merchant, note, occurred_at, envelope_id")
        .eq("household_id", householdId)
        .eq("currency_code", currencyCode)
        .order("occurred_at", { ascending: false })
        .limit(limit || 50)

      if (dateRange) {
        const { start, end } = calendarRange(dateRange.from, dateRange.to, zone)
        query = query.gte("occurred_at", start).lt("occurred_at", end)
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
