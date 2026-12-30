import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Switch } from "@/components/ui/switch";
import { estimatedTokens } from "./lib/reference-format";
import { sentSheet } from "./lib/reference-message";
import type { ReferenceContentsProps } from "./types/reference-panel";

export function ReferenceContents({ video, wish, cost, onImagesChange }: ReferenceContentsProps) {
  const tokens = estimatedTokens(video, wish).toLocaleString("de-DE");
  const sheet = sentSheet(video, wish);
  return <MotionDisclosure className="ai-reference-contents" lazy title={cost ? `Das wird gesendet · etwa ${tokens} Tokens` : "Das wird gesendet"}>
    <label className="ai-reference-switch"><span>Bilder mitsenden</span><Switch size="sm" checked={wish.images} onCheckedChange={onImagesChange} /></label>
    {sheet && <img src={`data:${sheet.mediaType};base64,${sheet.data}`} width={sheet.width} height={sheet.height} alt={`Kontaktbogen mit ${sheet.times.length} Einzelbildern`} />}
    <pre aria-label="Stilprofil">{video.profile}</pre>
    <p>{video.still && sheet ? "Gesendet wird eine verkleinerte Fassung, nicht die Datei." : "Die Datei selbst bleibt auf deinem Gerät."}</p>
  </MotionDisclosure>;
}
