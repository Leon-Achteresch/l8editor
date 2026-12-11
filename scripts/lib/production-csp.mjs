export const ALLOWED_CONNECT_SOURCES = ["ipc:", "http://ipc.localhost"];
const UNSAFE_SCRIPT_SOURCES = ["'unsafe-inline'", "'unsafe-eval'", "'wasm-unsafe-eval'", "*", "http:", "https:", "data:", "blob:"];
const SCRIPT_DIRECTIVES = ["script-src", "script-src-elem", "script-src-attr", "worker-src"];

function sourceList(sources) {
  const list = Array.isArray(sources) ? sources : String(sources).split(/\s+/);
  return list.filter(Boolean).map((source) => source.toLowerCase());
}

function firstWins(entries) {
  const directives = {};
  for (const [name, sources] of entries) {
    const key = name.toLowerCase();
    if (key && !(key in directives)) directives[key] = sourceList(sources);
  }
  return directives;
}

export function cspDirectives(csp) {
  if (typeof csp === "string") {
    return firstWins(csp.split(";").map((directive) => {
      const [name = "", ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }));
  }
  if (csp && typeof csp === "object") return firstWins(Object.entries(csp));
  return null;
}

export function productionCspProblems(config) {
  const directives = cspDirectives(config?.app?.security?.csp);
  if (!directives || Object.keys(directives).length === 0) return ["app.security.csp fehlt."];
  const problems = [];
  if (!directives["default-src"]) problems.push("default-src fehlt.");
  const fallback = directives["script-src"] ?? directives["default-src"] ?? [];
  for (const directive of SCRIPT_DIRECTIVES) {
    const sources = directives[directive] ?? (directive === "script-src" ? fallback : []);
    for (const source of sources.filter((source) => UNSAFE_SCRIPT_SOURCES.includes(source))) {
      problems.push(`${directive} erlaubt ${source}.`);
    }
  }
  const connect = directives["connect-src"];
  if (!connect) problems.push("connect-src fehlt.");
  for (const source of (connect ?? []).filter((source) => !ALLOWED_CONNECT_SOURCES.includes(source))) {
    problems.push(`connect-src erlaubt ${source}.`);
  }
  if (directives["object-src"]?.join(" ") !== "'none'") problems.push("object-src muss 'none' sein.");
  return problems;
}
