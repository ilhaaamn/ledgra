import { Temporal } from "@js-temporal/polyfill"

export function localDay(timeZone: string, instant = new Date()) {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(timeZone).toPlainDate().toString()
}

export function postingInstant(value: string, timeZone: string) {
  if (!value) return new Date().toISOString()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return Temporal.Instant.from(value).toString()
  }
  const day = Temporal.PlainDate.from(value)
  const start = day.toZonedDateTime(timeZone)
  if (!day.equals(start.toPlainDate())) throw new Error("Skipped calendar date")
  return start.toInstant().toString()
}

export function calendarRange(from: string, to: string, timeZone: string) {
  const first = Temporal.PlainDate.from(from)
  const after = Temporal.PlainDate.from(to).add({ days: 1 })
  return {
    start: first.toZonedDateTime(timeZone).toInstant().toString(),
    end: after.toZonedDateTime(timeZone).toInstant().toString(),
  }
}

export function monthRange(date = new Date(), zone = "UTC") {
  const today = Temporal.PlainDate.from(localDay(zone, date))
  return calendarRange(today.with({ day: 1 }).toString(), today.with({ day: today.daysInMonth }).toString(), zone)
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
  zone = "UTC",
): DateRange {
  const now = parseDateKey(localDay(zone))!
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

export function dayRange(range: DateRange, zone = "UTC") {
  return calendarRange(dateKey(range.from), dateKey(range.to), zone)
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

export function parseDay(raw: string): number | null {
  const n = Number.parseInt(raw, 10)
  if (Number.isNaN(n) || n < 1 || n > 28) return null
  return n
}
