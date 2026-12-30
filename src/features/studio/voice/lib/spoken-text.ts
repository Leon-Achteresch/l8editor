export function withSpokenText(written: string, spoken: string) {
  return !written.trim() ? spoken : /\s$/.test(written) ? written + spoken : `${written} ${spoken}`;
}
