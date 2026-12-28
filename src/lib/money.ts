export type Currency = {
  code: string
  decimals: number
}

export const CURRENCIES: Record<string, Currency> = {
  BHD: { code: "BHD", decimals: 3 },
  KWD: { code: "KWD", decimals: 3 },
  OMR: { code: "OMR", decimals: 3 },
  USD: { code: "USD", decimals: 2 },
  EUR: { code: "EUR", decimals: 2 },
  GBP: { code: "GBP", decimals: 2 },
  SAR: { code: "SAR", decimals: 2 },
  AED: { code: "AED", decimals: 2 },
}

export function decimalsFor(code: string): number {
  return CURRENCIES[code]?.decimals ?? 2
}

export function toMinor(amount: number, decimals: number): number {
  return Math.round(amount * 10 ** decimals)
}

export function fromMinor(minor: number, decimals: number): number {
  return minor / 10 ** decimals
}

// Preserve every minor digit in form values and Intl's decimal-string input.
export function decimalAmount(minor: number, decimals: number): `${number}` {
  const digits = String(Math.abs(minor)).padStart(decimals + 1, "0")
  const sign = minor < 0 ? "-" : ""
  return `${sign}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` as `${number}`
}

export function formatMoney(
  minor: number,
  code = "BHD",
  decimals = decimalsFor(code),
): string {
  const value = decimalAmount(minor, decimals)
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value)
  } catch {
    return `${value} ${code}`
  }
}

// Convert decimal digits directly. Never strip punctuation or round user input.
export function parseAmountToMinor(input: string, decimals: number): number {
  const value = input.trim()
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value)
  if (!match || ![2, 3].includes(decimals) || (match[3]?.length ?? 0) > decimals) {
    throw new Error("Enter a plain decimal amount within the currency precision.")
  }
  const minor = Number(match[1] + match[2] + (match[3] ?? "").padEnd(decimals, "0"))
  if (!Number.isSafeInteger(minor)) throw new Error("Amount is too large.")
  return minor
}

export function groupByCurrency<T extends { currency_code: string | null }>(rows: T[]) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const code = row.currency_code
    if (!code) continue
    const group = groups.get(code) ?? []
    group.push(row)
    groups.set(code, group)
  }
  return Array.from(groups.entries())
}
