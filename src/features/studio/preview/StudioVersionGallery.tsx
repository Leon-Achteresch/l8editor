import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { activeThread } from "../lib/studio-active";
import { versionName } from "../lib/studio-messages";
import { useStudioStore } from "../lib/studio-store";
import { useStudioPanes } from "../shell/hooks/use-studio-panes";
import { StudioHalftone } from "../shell/StudioHalftone";
import { useStudioLayoutStore } from "../shell/lib/studio-layout-store";
import { showVersion } from "./lib/show-version";

const TIME = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function StudioVersionGallery() {
  const { reveal } = useMotionFeedback();
  const { narrow, togglePreview } = useStudioPanes();
  const versions = useStudioStore((state) => activeThread(state)?.versions);
  const show = (id: string) => {
    if (narrow) togglePreview();
    useStudioLayoutStore.setState({ maximized: false });
    requestAnimationFrame(() => showVersion(id));
  };
  if (!versions?.length) return <m.div {...reveal} className="studio-gallery studio-gallery-empty">
    <strong>Noch keine Versionen</strong>
    <p>Nach jeder Antwort legt das Studio hier einen Stand ab.</p>
  </m.div>;
  return <m.ol {...reveal} className="studio-gallery" aria-label="Versionen">
    {versions.toReversed().map(({ id, number, image, createdAt }) => <li key={id}>
      <Button variant="ghost" className="studio-gallery-version" title="Im Gespräch zeigen" onClick={() => show(id)}>
        <span className="studio-gallery-picture">{image ? <img src={image} alt="" /> : <StudioHalftone picture="horizon" />}</span>
        <span className="studio-gallery-text"><strong>{versionName(number)}</strong><time dateTime={new Date(createdAt).toISOString()}>{TIME.format(createdAt)}</time></span>
      </Button>
    </li>)}
  </m.ol>;
}
