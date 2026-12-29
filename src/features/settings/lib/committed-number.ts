export function committedNumber(text: string, { min, max, step }: { min: number; max: number; step: number }) {
  const value = Number(text.trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(value)) return null;
  const rounded = Number.isInteger(step) && Number.isInteger(min) ? Math.round(value) : value;
  return Math.min(max, Math.max(min, rounded));
}
