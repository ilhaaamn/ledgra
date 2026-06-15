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

export function formatMoney(
  minor: number,
  code = "BHD",
  decimals = decimalsFor(code),
): string {
  const value = fromMinor(minor, decimals)
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value)
  } catch {
    return `${value.toFixed(decimals)} ${code}`
  }
}

export function parseAmountToMinor(input: string, decimals: number): number {
  const cleaned = input.replace(/[^0-9.-]/g, "")
  const value = Number.parseFloat(cleaned)
  if (Number.isNaN(value)) return 0
  return toMinor(value, decimals)
}
