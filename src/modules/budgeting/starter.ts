export const templates = {
  Personal: ["Groceries", "Transport", "Dining out", "Leisure"],
  Family: ["Groceries", "Childcare", "Health", "Household supplies"],
  "Shared accommodation": ["Rent", "Utilities", "Groceries", "Household supplies"],
  Student: ["Course materials", "Transport", "Groceries", "Leisure"],
}

export function categoryKey(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase()
}

export type Draft = { name: string; limit: string }
