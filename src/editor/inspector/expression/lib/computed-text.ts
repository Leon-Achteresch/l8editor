const FORMAT = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1, useGrouping: false });

export function computedText(numbers: number[]) {
  return numbers.map((number) => FORMAT.format(number + 0)).join(" · ");
}
