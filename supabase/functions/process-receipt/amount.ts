export function toMinor(value: unknown, decimals: number): number | null {
  if (value == null) return null
  const parts = /^(\d+)(?:\.(\d+))?$/.exec(String(value))
  if (!parts || (parts[2]?.length ?? 0) > decimals) throw new Error("Invalid receipt amount")
  const minor = Number(parts[1] + (parts[2] ?? "").padEnd(decimals, "0"))
  if (!Number.isSafeInteger(minor)) throw new Error("Unsafe receipt amount")
  return minor
}
