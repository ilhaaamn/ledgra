type Named = { id: string; name: string }

// Signup commonly leaves an invited member with two households named Personal.
// Use the same short identifier as guided setup, never an invitation code.
export function householdLabel(household: Named, options: Named[]) {
  const matches = options.filter(h => h.name === household.name)
  if (matches.length < 2) return household.name
  const short = household.id.slice(0, 8)
  const unique = matches.every(h => h.id === household.id || !h.id.startsWith(short))
  return `${unique ? short : household.id} · ${household.name}`
}
