import type { StageMedia } from "../../types/stage-messages";
import { dataUrl } from "../html/lib/base64";
import { strictNames } from "../scene/lib/names";

export interface MediaLibrary {
  media: Record<string, StageMedia>;
  embed: (markup: string) => Promise<string>;
}

const ampersands = (url: string) => url.replace(/&/g, "&amp;");

export function createMediaLibrary(list: readonly StageMedia[]): MediaLibrary {
  const embedded = new Map<string, Promise<string>>();

  async function load({ url, name, kind }: StageMedia): Promise<string> {
    if (kind !== "image" && kind !== "svg") throw new Error(`"${name}" ist kein Bild und geht deshalb nicht in HTML. Videos zeigt kit.video, Modelle kit.model.`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Das Medium "${name}" lässt sich nicht laden.`);
    const type = kind === "svg" ? "image/svg+xml" : (response.headers.get("content-type") ?? "image/png").replace("application/octet-stream", "image/png");
    return dataUrl(type, new Uint8Array(await response.arrayBuffer()));
  }

  return {
    media: strictNames(Object.fromEntries(list.map((entry) => [entry.name, Object.assign({ ...entry }, { toString: () => entry.url })])), "media"),
    async embed(markup) {
      let result = markup;
      for (const entry of list) {
        const spelled = [entry.url, ampersands(entry.url)].filter((url) => result.includes(url));
        if (spelled.length === 0) continue;
        const data = embedded.get(entry.url) ?? load(entry);
        embedded.set(entry.url, data);
        const inline = await data;
        spelled.forEach((url) => { result = result.replaceAll(url, inline); });
      }
      return result;
    },
  };
}
