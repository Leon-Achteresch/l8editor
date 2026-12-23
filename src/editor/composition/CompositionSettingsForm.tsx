import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useEditorDraftCommit } from "../hooks/use-editor-draft-commit";
import { Button } from "@/components/ui/button";
import { CompositionSettingsFields } from "./CompositionSettingsFields";
import { useCompositionSettings } from "./hooks/use-composition-settings";
import type { CompositionSettingsFormProps } from "./types/composition-settings";

export function CompositionSettingsForm(props: CompositionSettingsFormProps) {
  const { busy } = props;
  const { draft, dirty, error, invalid, format, change, changeFormat, save } = useCompositionSettings(props);
  const formRef = useEditorDraftCommit(dirty, save);
  return <form ref={formRef} data-editor-draft noValidate className="composition-settings-form" aria-label="Kompositionseinstellungen" onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <CompositionSettingsFields draft={draft} busy={busy} format={format} invalid={invalid} change={change} changeFormat={changeFormat} />
    {error && <p role="alert">{error}</p>}
    <footer><Button {...guideAnchor("comp.apply")} type="submit" variant="secondary" size="xs" disabled={busy || !dirty}>Übernehmen</Button></footer>
  </form>;
}
