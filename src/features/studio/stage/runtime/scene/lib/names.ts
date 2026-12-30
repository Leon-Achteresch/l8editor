const QUIET_NAMES = new Set(["then", "toJSON", "constructor", "prototype", "$$typeof", "nodeType", "valueOf", "toString"]);

const listNames = (names: string[]) => (names.length > 0 ? names.join(", ") : "nichts");

export function strictNames<T extends object>(target: T, label: string): T {
  return new Proxy(target, {
    get(object, key) {
      if (typeof key === "symbol" || key in object || QUIET_NAMES.has(key)) return Reflect.get(object, key);
      throw new Error(`${label}.${key} gibt es nicht. Vorhanden: ${listNames(Object.keys(object))}.`);
    },
  });
}

export function withDefaults<T extends object>(label: string, defaults: T, given: object | undefined): T {
  if (given === undefined) return { ...defaults };
  if (given === null || typeof given !== "object" || Array.isArray(given)) throw new Error(`${label} erwartet ein Objekt mit Einstellungen, etwa { ${Object.keys(defaults)[0]}: … }.`);
  const names = Object.keys(defaults);
  const unknown = Object.keys(given).find((name) => !names.includes(name));
  if (unknown) throw new Error(`${label} kennt "${unknown}" nicht. Vorhanden: ${listNames(names)}.`);
  const set = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined));
  return { ...defaults, ...set };
}

export function pick<T>(label: string, table: Record<string, T>, name: string): T {
  if (Object.hasOwn(table, name)) return table[name];
  throw new Error(`${label} "${name}" gibt es nicht. Vorhanden: ${listNames(Object.keys(table))}.`);
}
