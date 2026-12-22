/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";

const SOURCE_ROOT = new URL("../../", import.meta.url);

export function sourceStyles(): Record<string, string> {
  return Object.fromEntries(readdirSync(SOURCE_ROOT, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".css"))
    .map((name) => name.replaceAll("\\", "/"))
    .map((name) => [`/src/${name}`, readFileSync(new URL(name, SOURCE_ROOT), "utf8")]));
}
