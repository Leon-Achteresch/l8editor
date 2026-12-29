export function formatReleaseDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("de-DE", { dateStyle: "medium" });
}
