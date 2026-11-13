import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PropertyPanel } from "./PropertyPanel";
import { EffectsPanel } from "../effects/EffectsPanel";
import { INSPECTOR_TABS } from "./lib/inspector-tabs";
import type { InspectorProps } from "./types/inspector";

export function Inspector({ tree, libraryTree, context, name, expanded, tab, onTabChange }: InspectorProps) {
  return <aside className="inspector" aria-label="Inspector">
    <Tabs value={tab} onValueChange={(value) => { const next = INSPECTOR_TABS.find((item) => item === value); if (next) onTabChange(next); }} className="inspector-tabs">
      <TabsList aria-label="Inspector-Bereiche">
        <TabsTrigger value="properties">Eigenschaften</TabsTrigger>
        <TabsTrigger value="effects">Effekte & Vorlagen</TabsTrigger>
      </TabsList>
      <TabsContent value="properties" forceMount><PropertyPanel tree={tree} context={context} name={name} expanded={expanded} /></TabsContent>
      <TabsContent value="effects" forceMount><EffectsPanel context={context} tree={libraryTree ?? tree} name={name} onShowProperties={() => onTabChange("properties")} /></TabsContent>
    </Tabs>
  </aside>;
}
