import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PropertyPanel } from "./property-panel";
import { EffectsPanel } from "./effects-panel";
import { effectsQueryOptions } from "./lib/effects";
import { INSPECTOR_TABS } from "./lib/inspector-tabs";
import type { InspectorProps } from "./types/inspector";

export function Inspector({ tree, libraryTree, context, name, expanded, tab, onTabChange }: InspectorProps) {
  const effects = useQuery({ ...effectsQueryOptions, enabled: context !== null });
  return <aside className="inspector" aria-label="Inspector">
    <Tabs value={tab} onValueChange={(value) => { const next = INSPECTOR_TABS.find((item) => item === value); if (next) onTabChange(next); }} className="inspector-tabs">
      <TabsList aria-label="Inspector-Bereiche">
        <TabsTrigger value="properties">Eigenschaften</TabsTrigger>
        <TabsTrigger value="effects">Effekte{effects.data && <span data-studio-count>{effects.data.length}</span>}</TabsTrigger>
      </TabsList>
      <TabsContent value="properties" forceMount><PropertyPanel tree={tree} context={context} name={name} expanded={expanded} /></TabsContent>
      <TabsContent value="effects" forceMount><EffectsPanel context={context} tree={libraryTree ?? tree} name={name} onShowProperties={() => onTabChange("properties")} /></TabsContent>
    </Tabs>
  </aside>;
}
