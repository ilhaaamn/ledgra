export function monthRange(date = new Date()): { start: string; end: string } {
  const start = new Date(date.getFullYear(), date.getMonth(), 1)
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 1)
  return { start: start.toISOString(), end: end.toISOString() }
}

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

export function monthLabel(date = new Date()): string {
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" })
}

export function creditCardDueDate(
  statementDay: number,
  dueDay: number,
  charge = new Date(),
): Date {
  const y = charge.getFullYear()
  const m = charge.getMonth()
  const statementCloseMonth = charge.getDate() <= statementDay ? m : m + 1
  const dueMonth =
    dueDay > statementDay ? statementCloseMonth : statementCloseMonth + 1
  return new Date(y, dueMonth, dueDay)
}
