import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { IconButton } from "@/components/interaction/IconButton";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import { FEATURE_SWITCHES, LAYER_SWITCHES, switchApplies, switchIsOn } from "./lib/layer-switches";
import type { TimelineSwitchProps } from "./types/row";

export function TimelineSwitches({ layer, selectedLayers, busy, execute, extended }: TimelineSwitchProps) {
  return <div className={`layer-switches${extended ? " layer-switches-extended" : ""}`}>
    {(extended ? LAYER_SWITCHES : FEATURE_SWITCHES).map((spec) => {
      const on = switchIsOn(layer, spec);
      return <IconButton key={spec.command} icon={<EffectcraftIcon kind={spec.icon} size={11} />} title={`${spec.title}: ${layer.name}`} tooltip={spec.title} term={"term" in spec ? spec.term : undefined}
        aria-pressed={on} disabled={busy || !switchApplies(layer, spec.command)} data-on={on} data-switch={spec.command} {...(spec.command === "lock" ? guideAnchor("timeline.layer.lock", layer.id) : {})}
        onClick={(event) => { void execute("layer.setSwitch", {
          layers: selectedLayers.includes(layer.id) ? selectedLayers : [layer.id],
          switch: spec.command, ...(event.altKey ? { others: true } : { value: !on }),
        }); }} />;
    })}
  </div>;
}
