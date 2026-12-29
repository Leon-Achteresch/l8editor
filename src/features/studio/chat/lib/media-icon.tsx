import { AudioLines, File, Film, Image } from "lucide-react";
import type { StudioMedia } from "../../types/studio-context";

const ICONS = { video: Film, image: Image, audio: AudioLines, other: File };
const KINDS: readonly (readonly [RegExp, StudioMedia["kind"]])[] = [
  [/\.(mp4|mov|m4v|webm|mkv|avi|gif)$/i, "video"], [/\.(png|jpe?g|webp|svg|tiff?|bmp|heic|psd|ai|pdf|exr)$/i, "image"], [/\.(mp3|wav|m4a|aac|flac|ogg|aiff?)$/i, "audio"],
];

export function fileKind(path: string): StudioMedia["kind"] {
  return KINDS.find(([pattern]) => pattern.test(path))?.[1] ?? "other";
}

export function mediaIcon(kind: StudioMedia["kind"]) {
  const Icon = ICONS[kind];
  return <Icon size={12} aria-hidden="true" />;
}
