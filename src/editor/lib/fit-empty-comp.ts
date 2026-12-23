import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { toast } from "@/lib/toast";
import { useEditorSettings } from "@/stores/editor-settings-store";
import type { Snapshot } from "../types/editor";

const FORMAT_KEYS = ["width", "height", "frameRate"] as const;
const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

export function fitEmptyCompMode() {
  const chosen = useEditorSettings.getState().project;
  return FORMAT_KEYS.every((key) => chosen[key] === DEFAULT_EDITOR_SETTINGS.project[key]) ? "all" : "timing";
}

export function announceFittedComp(before: Snapshot["comp"] | undefined, after: Snapshot["comp"]) {
  if (!before || !after || before.id !== after.id || before.layers.length > 0) return;
  const format = FORMAT_KEYS.some((key) => before[key] !== after[key]) && `${after.width} × ${after.height}, ${number.format(after.frameRate)} fps`;
  const length = before.duration !== after.duration && `${number.format(after.duration)} s lang`;
  const changes = [format, length].filter(Boolean);
  if (changes.length) toast.info(`An dein Video angepasst: ${changes.join(", ")}.`);
}
