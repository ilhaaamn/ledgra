export function monthRange(date = new Date()): { start: string; end: string } {
  const start = new Date(date.getFullYear(), date.getMonth(), 1)
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 1)
  return { start: start.toISOString(), end: end.toISOString() }
}

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

export type DateRange = { from: Date; to: Date }

export function dateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`
}

function parseDateKey(key?: string | null): Date | null {
  if (!key) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) ? null : date
}

export function parseDateRange(
  from?: string | null,
  to?: string | null,
): DateRange {
  const now = new Date()
  let fromDate = parseDateKey(from)
  let toDate = parseDateKey(to)

  if (!fromDate && !toDate) {
    return {
      from: new Date(now.getFullYear(), now.getMonth(), 1),
      to: now,
    }
  }
  fromDate ??= toDate as Date
  toDate ??= fromDate
  if (fromDate.getTime() > toDate.getTime()) {
    ;[fromDate, toDate] = [toDate, fromDate]
  }
  return { from: fromDate, to: toDate }
}

export function dayRange(range: DateRange): { start: string; end: string } {
  const start = new Date(
    range.from.getFullYear(),
    range.from.getMonth(),
    range.from.getDate(),
  )
  const end = new Date(
    range.to.getFullYear(),
    range.to.getMonth(),
    range.to.getDate() + 1,
  )
  return { start: start.toISOString(), end: end.toISOString() }
}

export function rangeLabel(range: DateRange): string {
  const sameYear = range.from.getFullYear() === range.to.getFullYear()
  const fromLabel = range.from.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  })
  const toLabel = range.to.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
  if (dateKey(range.from) === dateKey(range.to)) return toLabel
  return `${fromLabel} – ${toLabel}`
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
