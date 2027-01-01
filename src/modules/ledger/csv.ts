// Quoting protects field boundaries. A separate text prefix prevents formula
// evaluation, including after whitespace, control marks or a byte-order mark.
function cell(value: string) {
  const dangerous = /^[\s\p{Cc}\p{Cf}]*[=+@＠＝＋－-]|^[\t\r\n]/u.test(value)
  return `"${dangerous ? "'" : ""}${value.replaceAll('"', '""')}"`
}

export function csvRow(fields: string[]) {
  return fields.map(cell).join(",") + "\r\n"
}
