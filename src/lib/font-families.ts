const GENERIC = /^(?:system-ui|ui-monospace|sans-serif|serif|monospace)$/i;

export function fontFamilies(text: string): string | null {
  const names = text.split(",").map((name) => name.replace(/["'\\;{}<>]/g, "").trim()).filter(Boolean);
  return names.length ? names.map((name) => GENERIC.test(name) ? name : `"${name}"`).join(", ") : null;
}
