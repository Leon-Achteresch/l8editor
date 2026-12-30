export const versionAnchor = (id: string) => `studio-version-${id}`;

export function showVersion(id: string) {
  const card = document.getElementById(versionAnchor(id));
  card?.scrollIntoView({ block: "center" });
  card?.focus({ preventScroll: true });
}
