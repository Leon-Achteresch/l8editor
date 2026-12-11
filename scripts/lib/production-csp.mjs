export const ALLOWED_CONNECT_SOURCES = ["ipc:", "http://ipc.localhost"];
const UNSAFE_SCRIPT_SOURCES = ["'unsafe-inline'", "'unsafe-eval'", "*", "http:", "https:", "data:", "blob:"];

export function cspDirectives(csp) {
  if (typeof csp === "string") {
    return Object.fromEntries(
      csp
        .split(";")
        .map((directive) => directive.trim().split(/\s+/))
        .filter(([name]) => name)
        .map(([name, ...sources]) => [name, sources]),
    );
  }
  if (csp && typeof csp === "object") {
    return Object.fromEntries(
      Object.entries(csp).map(([name, sources]) => [name, Array.isArray(sources) ? sources : String(sources).split(/\s+/).filter(Boolean)]),
    );
  }
  return null;
}

export function productionCspProblems(config) {
  const directives = cspDirectives(config?.app?.security?.csp);
  if (!directives || Object.keys(directives).length === 0) return ["app.security.csp fehlt."];
  const problems = [];
  if (!directives["default-src"]) problems.push("default-src fehlt.");
  const scripts = directives["script-src"] ?? directives["default-src"] ?? [];
  for (const source of scripts.filter((source) => UNSAFE_SCRIPT_SOURCES.includes(source))) {
    problems.push(`script-src erlaubt ${source}.`);
  }
  const connect = directives["connect-src"];
  if (!connect) problems.push("connect-src fehlt.");
  for (const source of (connect ?? []).filter((source) => !ALLOWED_CONNECT_SOURCES.includes(source))) {
    problems.push(`connect-src erlaubt ${source}.`);
  }
  if (directives["object-src"]?.join(" ") !== "'none'") problems.push("object-src muss 'none' sein.");
  return problems;
}
