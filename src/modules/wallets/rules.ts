import { parseDay } from "@/lib/dates"
import { parseAmountToMinor } from "@/lib/money"
import type { WalletKind } from "@/lib/supabase/types"

const ALLOWED_COLORS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"]
const ALLOWED_KINDS: WalletKind[] = ["cash", "bank", "credit_card"]

export function readForm(formData: FormData, decimals: number) {
  const name = String(formData.get("name") ?? "").trim()
  const kindRaw = String(formData.get("kind") ?? "cash") as WalletKind
  const kind = ALLOWED_KINDS.includes(kindRaw) ? kindRaw : "cash"
  const colorRaw = String(formData.get("color") ?? "").trim()
  const color = ALLOWED_COLORS.includes(colorRaw) ? colorRaw : null

  if (name.length < 2) throw new Error("Name must be at least 2 characters.")

  if (kind === "credit_card") {
    const credit_limit_minor = parseAmountToMinor(
      String(formData.get("creditLimit") ?? "0"),
      decimals,
    )
    if (credit_limit_minor <= 0)
      throw new Error("Credit limit must be greater than zero.")

    const statement_day = parseDay(String(formData.get("statementDay") ?? ""))
    const due_day = parseDay(String(formData.get("dueDay") ?? ""))
    if (!statement_day || !due_day)
      throw new Error("Statement day and due day must be between 1 and 28.")

    return {
      name,
      kind,
      color,
      balance_minor: 0,
      credit_limit_minor,
      statement_day,
      due_day,
    }
  }

  const balance_minor = parseAmountToMinor(
    String(formData.get("balance") ?? "0"),
    decimals,
  )

  return {
    name,
    kind,
    color,
    balance_minor,
    credit_limit_minor: 0,
    statement_day: null,
    due_day: null,
  }
}
