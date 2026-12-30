import { z } from "zod"
import { decimalsFor, parseAmountToMinor } from "@/lib/money"

export function transactionProposal(code: string) {
  return z.object({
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
  })
}
