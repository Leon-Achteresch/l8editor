import { Bookmark, BookOpenText, Layers, ListChecks, Palette, Settings2, SquarePen, Upload } from "lucide-react";
import { foldCommandText } from "@/lib/fold-command-text";
import { useStudioStore } from "../../lib/studio-store";
import { useStudioChat } from "../lib/studio-pane";
import { useStudioStyles } from "../../lib/studio-styles-store";
import { mediaIcon } from "../lib/media-icon";
import { withStyle } from "../lib/toggled-style";
import type { ComposerOption, ComposerToken } from "../types/composer-menu";
import { useStudioSkills } from "../../skills/lib/skills-store";
import { useProjectMentions } from "./use-project-mentions";

const SHOWN = 40;
const EXPORT_REQUEST = "Exportiere das Video.";
const STYLE_REQUEST = "Speichere den Look dieses Videos als Stil.";

export function useComposerOptions(token: ComposerToken | null, onManageStyles: () => void): ComposerOption[] {
  const draft = useStudioChat((state) => state.draft);
  const change = useStudioChat((state) => state.changeDraft);
  const newThread = useStudioChat((state) => state.newThread);
  const project = useStudioChat((state) => state.activeThreadId === null ? state.newThreadProject : state.threads[state.activeThreadId]?.project ?? null);
  const styles = useStudioStyles((state) => state.styles);
  const skills = useStudioSkills((state) => state.skills);
  const mentions = useProjectMentions(token?.trigger === "@", project);
  if (!token) return [];
  const write = (request: string) => {
    const rest = useStudioStore.getState().draft.text.trim();
    change({ text: rest ? `${rest}\n${request}` : request });
  };
  const skillOffers: ComposerOption[] = [
    ...skills.filter((skill) => skill.enabled).map(({ name, description }): ComposerOption => ({ key: `skill-${name}`, group: "Skills", icon: <BookOpenText size={12} aria-hidden="true" />, label: name, detail: description, onPick: () => change({ skills: [...draft.skills.filter((known) => known.name !== name), { name, description }] }) })),
    { key: "skills", group: "Skills", icon: <Settings2 size={12} aria-hidden="true" />, label: "Skills verwalten", onPick: () => useStudioSkills.getState().setOpen(true) },
  ];
  const actions: ComposerOption[] = [
    { key: "plan", group: "Aktionen", icon: <ListChecks size={12} aria-hidden="true" />, label: draft.plan ? "Sofort bauen" : "Erst planen", detail: draft.plan ? "Ohne Plan loslegen" : "Die KI schlägt nur vor", onPick: () => change({ plan: !draft.plan }) },
    { key: "export", group: "Aktionen", icon: <Upload size={12} aria-hidden="true" />, label: "Exportieren", detail: "Fertiges Video als MP4", onPick: () => write(EXPORT_REQUEST) },
    { key: "style", group: "Aktionen", icon: <Bookmark size={12} aria-hidden="true" />, label: "Stil speichern", detail: "Look für andere Videos merken", onPick: () => write(STYLE_REQUEST) },
    { key: "new", group: "Aktionen", icon: <SquarePen size={12} aria-hidden="true" />, label: "Neuer Chat", detail: project ? "Im selben Projekt" : undefined, onPick: () => newThread(project) },
  ];
  const offers: Record<ComposerToken["trigger"], () => ComposerOption[]> = {
    "@": () => [
      ...mentions.media.map((media): ComposerOption => ({ key: `media-${media.item}`, group: "Medien", icon: mediaIcon(media.kind), label: media.name, onPick: () => change({ media: [...draft.media.filter((known) => known.item !== media.item), media] }) })),
      ...mentions.layers.map((layer): ComposerOption => ({ key: `layer-${layer.comp}-${layer.layer}`, group: "Ebenen", icon: <Layers size={12} aria-hidden="true" />, label: layer.name, onPick: () => change({ layers: [...draft.layers.filter((known) => known.comp !== layer.comp || known.layer !== layer.layer), layer] }) })),
    ],
    "#": () => [
      ...styles.map((style): ComposerOption => ({ key: `style-${style.id}`, group: "Stile", icon: <Palette size={12} aria-hidden="true" />, label: style.name, detail: style.description, onPick: () => change(withStyle(draft, style)) })),
      { key: "manage", group: "Stile", icon: <Settings2 size={12} aria-hidden="true" />, label: "Stile verwalten", onPick: onManageStyles },
    ],
    "/": () => [...(token.start === 0 ? actions : []), ...skillOffers],
  };
  const query = foldCommandText(token.query);
  return offers[token.trigger]().filter(({ label }) => foldCommandText(label).includes(query)).slice(0, SHOWN);
}
