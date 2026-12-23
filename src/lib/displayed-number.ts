const DECIMALS = 3;
const SMALL_DECIMALS = 4;

export function displayedNumber(value: number) {
  return Number(value.toFixed(Math.abs(value) < 1 ? SMALL_DECIMALS : DECIMALS)) + 0;
}

export function exactNumber(stored: unknown, typed: number) {
  return typeof stored === "number" && displayedNumber(stored) === typed ? stored : typed;
}
