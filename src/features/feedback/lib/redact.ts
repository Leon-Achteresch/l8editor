import { GLOSSARY, GLOSSARY_IDS } from "@/components/glossary/lib/glossary";
import labels from "@/editor/inspector/lib/property-labels.json";
import { EDITOR_COMMAND_LABELS } from "@/editor/lib/editor-command-labels";
import { redactKeys, redactPaths } from "@/lib/redact-secrets";
import { AREAS } from "./areas";
import type { PrivateData } from "../types/private-data";

export const NAME_MARK = "[Name]";
export const PROJECT_MARK = "[Projektinhalt]";
const MIN_NAME_LENGTH = 3;
const MIN_WORD_LENGTH = 4;
const MIN_NUMBER_DIGITS = 6;
const SHARED_NAMES = new Set(["admin", "administrator", "user", "root", "runner", "test", "home", "public"]);
const EVERYDAY = "titel text untertitel überschrift hintergrund vordergrund logo intro outro musik ton video videos bild bilder foto clip clips fläche farbfläche form formebene rechteck ellipse kreis stern licht kamera null objekt einstellungsebene neue neuer neues kopie szene hauptkomposition unterkomposition demo projekt unbenannt video audio adjustment solid shape light camera title background comp copy white black red green blue weiß schwarz rot grün blau dunkel hell flächen ordner spur zoom hallo hello neu jetzt start ende anfang";

const WORD = /[\p{L}\p{N}]+/gu;
const LEADING_SIGNS = /^[^\p{L}\p{N}]+/u;
const STARTS_WITH_WORD = /^[\p{L}\p{N}]/u;
const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
const VOCABULARY = new Set([
  ...words(EVERYDAY),
  ...AREAS.flatMap(words),
  ...Object.values(labels).flatMap((group) => Object.entries(group).flat().flatMap(words)),
  ...Object.values(EDITOR_COMMAND_LABELS).flatMap(words),
  ...GLOSSARY_IDS.flatMap((id) => [GLOSSARY[id].term, GLOSSARY[id].english, ...GLOSSARY[id].keywords].flatMap(words)),
]);

function isGeneric(name: string) {
  const digits = name.match(/\d/g)?.length ?? 0;
  return digits < MIN_NUMBER_DIGITS && words(name).every((word) => VOCABULARY.has(word));
}

function nameFilter(names: string[], mark: string) {
  const key = (word: string) => word.toLowerCase();
  const byFirstWord = new Map<string, string[]>();
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    const start = name.replace(LEADING_SIGNS, "");
    const first = key(start.match(WORD)?.[0] ?? "");
    if (first) byFirstWord.set(first, [...byFirstWord.get(first) ?? [], key(start)]);
  }
  return (text: string) => {
    const comparable = key(text);
    const searched = comparable.length === text.length ? comparable : text;
    let clean = "";
    let end = 0;
    for (const { 0: word, index } of searched.matchAll(WORD)) {
      if (index < end) continue;
      const found = byFirstWord.get(word)?.find((name) => searched.startsWith(name, index) && !STARTS_WITH_WORD.test(searched.slice(index + name.length, index + name.length + 2)));
      if (!found) continue;
      clean += text.slice(end, index) + mark;
      end = index + found.length;
    }
    return clean + text.slice(end);
  };
}

export function createRedactor({ userName, privateWords }: PrivateData): (text: string) => string {
  const withoutProject = nameFilter(privateWords.filter((name) => name.length >= MIN_WORD_LENGTH && !isGeneric(name)), PROJECT_MARK);
  const personal = userName && userName.length >= MIN_NAME_LENGTH && !SHARED_NAMES.has(userName.toLowerCase()) ? [userName] : [];
  const withoutUser = nameFilter(personal, NAME_MARK);
  const withoutNames = (text: string) => withoutUser(withoutProject(text));
  return (text) => withoutNames(redactPaths(withoutNames(redactKeys(text))));
}
