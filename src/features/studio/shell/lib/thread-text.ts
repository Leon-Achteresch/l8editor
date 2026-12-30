import { finishedTurns, turnChunks } from "../../chat/lib/studio-turns";
import { versionName } from "../../lib/studio-messages";
import type { StudioThread } from "../../types/studio-thread";

export function threadText(thread: StudioThread): string {
  const turns = finishedTurns(thread, turnChunks(thread.transcript.messages)).map(({ request, items, versions }) => [
    request?.text && `## Du\n\n${request.text}`,
    ...[items.flatMap((item) => item.kind === "text" ? [item.text] : [])].filter((texts) => texts.length > 0).map((texts) => `## KI\n\n${texts.join("\n\n")}`),
    ...versions.map((version) => `_${versionName(version.number)}_`),
  ].filter(Boolean).join("\n\n"));
  return `# ${thread.title}\n\n${turns.filter(Boolean).join("\n\n")}\n`;
}
