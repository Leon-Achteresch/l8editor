export function compareVersions(left: string, right: string): number {
  const other = right.split(".").map(Number);
  const difference = left.split(".").map((part, index) => Number(part) - (other[index] ?? 0)).find((part) => part !== 0);
  return difference ?? 0;
}
