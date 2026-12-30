const CLAUDE = /^(?:claude-)?(?:(\d{1,2})(?:-(\d{1,2}))?-)?(sonnet|opus|haiku|fable)(?:-(\d{1,2})(?:-(\d{1,2}))?)?(?:-(?:\d{8}|latest))?$/;
const GPT = /^gpt-(\d[\d.]*o?)((?:-(?:codex|max|mini|nano|pro))*)$/;
const VARIANTS: Readonly<Record<string, string>> = { codex: "Codex", max: "Max", mini: "mini", nano: "nano", pro: "Pro" };

function knownName(id: string) {
  const claude = CLAUDE.exec(id);
  if (claude) {
    const [, major, minor, family, laterMajor, laterMinor] = claude;
    const version = [major ?? laterMajor, minor ?? laterMinor].filter(Boolean).join(".");
    return ["Claude", family.charAt(0).toUpperCase() + family.slice(1), version].filter(Boolean).join(" ");
  }
  const gpt = GPT.exec(id);
  return gpt ? [`GPT-${gpt[1]}`, ...gpt[2].split("-").filter(Boolean).map((variant) => VARIANTS[variant])].join(" ") : id;
}

export function modelName(id: string, all: readonly string[]) {
  const name = knownName(id);
  return all.some((other) => other !== id && knownName(other) === name) ? id : name;
}
