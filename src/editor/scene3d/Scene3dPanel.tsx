import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Scene3dChoiceRow } from "./Scene3dChoiceRow";
import { Scene3dMaterialPicker } from "./Scene3dMaterialPicker";
import { Scene3dProductCard } from "./Scene3dProductCard";
import { Scene3dSection } from "./Scene3dSection";
import { Scene3dTemplateCard } from "./Scene3dTemplateCard";
import { useScene3dActions } from "./hooks/use-scene3d-actions";
import { SCENE3D_CAMERA_MOVES, SCENE3D_FOCUS, SCENE3D_LIGHTS, SCENE3D_OBJECTS, SCENE3D_TEMPLATES } from "./lib/scene3d-options";
import type { Scene3dPanelProps } from "./types/scene3d";
import "./scene3d.css";

export function Scene3dPanel(props: Scene3dPanelProps) {
  const { reveal } = useMotionFeedback();
  const actions = useScene3dActions(props);
  const { disabled } = actions;
  return <m.section {...reveal} className="scene3d-panel" aria-label="3D">
    {!props.comp && <p className="studio-note">Zuerst eine Komposition öffnen.</p>}
    <Scene3dSection title="Vorlagen" hint="Ab Abspielkopf">
      <div className="scene3d-templates">
        {SCENE3D_TEMPLATES.map((template) => template.id === "product"
          ? <Scene3dProductCard key={template.id} template={template} disabled={disabled} hasModel={actions.hasModel} onApply={() => actions.applyTemplate("product")} onChooseModel={actions.applyProductModel} />
          : <Scene3dTemplateCard key={template.id} template={template} disabled={disabled} onApply={() => actions.applyTemplate(template.id)} />)}
      </div>
    </Scene3dSection>
    <Scene3dSection title="Objekte">
      <div className="scene3d-objects">
        {SCENE3D_OBJECTS.map(({ id, label, icon: Icon }) => <Button key={id} variant="ghost" size="xs" disabled={disabled} onClick={() => actions.addObject(id)}><Icon size={16} aria-hidden="true" /><span>{label}</span></Button>)}
      </div>
    </Scene3dSection>
    <Scene3dSection title="Material" hint={actions.canStyle ? undefined : "Text, Form oder 3D-Objekt auswählen"}>
      <Scene3dMaterialPicker disabled={disabled || !actions.canStyle} hasModel={actions.hasModel} onMaterial={actions.applyMaterial} onColor={actions.applyColor} />
    </Scene3dSection>
    <Scene3dSection title="Licht">
      <Scene3dChoiceRow label="Licht" options={SCENE3D_LIGHTS} disabled={disabled} onChoose={actions.applyLight} />
    </Scene3dSection>
    <Scene3dSection title="Kamerafahrt" hint="Bis zum Ende">
      <Scene3dChoiceRow label="Kamerafahrt" options={SCENE3D_CAMERA_MOVES} disabled={disabled} onChoose={actions.moveCamera} />
    </Scene3dSection>
    <Scene3dSection title="Tiefenschärfe" hint="Auswahl bleibt scharf">
      <Scene3dChoiceRow label="Tiefenschärfe" options={SCENE3D_FOCUS} disabled={disabled} onChoose={actions.applyFocus} />
    </Scene3dSection>
    {actions.error && <p role="alert" className="scene3d-error">{actions.error}</p>}
  </m.section>;
}
