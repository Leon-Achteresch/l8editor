export function compactNumber(text: string, length: number) {
  const value = Number(text);
  if (text.length <= length || !text.trim() || !Number.isFinite(value)) return text;
  const whole = `${value < 0 ? "-" : ""}${Math.abs(Math.trunc(value))}`.length;
  return String(Number(value.toFixed(Math.max(0, length - whole - 1))));
}
