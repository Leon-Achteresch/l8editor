const LINK = /^(?:https:\/\/|(?:www\.)?(?:github\.com|skills\.sh)\/)/i;
const SCHEME = "https:";
const BARE = /^[a-z][a-z.]*\//i;

export function isSkillLink(text: string) {
  return LINK.test(text.trim());
}

export function skillLink(text: string) {
  const link = text.trim();
  return BARE.test(link) ? `${SCHEME}//${link}` : link;
}

export function sourceName(source: string) {
  if (!isSkillLink(source) || !URL.canParse(skillLink(source))) return source.split(/[\\/]/).filter(Boolean).at(-1) ?? source;
  const { hostname, pathname } = new URL(skillLink(source));
  const [owner, repository, ...rest] = pathname.split("/").filter(Boolean);
  const folder = rest.filter((part) => part !== "SKILL.md").at(-1);
  return [owner, repository, rest.length > 2 ? folder : undefined].filter(Boolean).join("/") || hostname;
}

export function skillName(source: string) {
  return sourceName(source).split("/").at(-1) ?? source;
}
