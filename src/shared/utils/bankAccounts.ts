export function formatMaskedAccountNumber(value?: string | null) {
  if (!value) return ''
  const digits = value.replace(/\D/g, '')
  return digits ? `•••• ${digits.slice(-4)}` : value
}
