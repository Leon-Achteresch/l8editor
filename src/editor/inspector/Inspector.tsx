import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PropertyPanel } from "./PropertyPanel";
import { INSPECTOR_TABS } from "./lib/inspector-tabs";
import type { InspectorProps } from "./types/inspector";

export function Inspector({ tree, context, name, expanded, revealPath, reveal, composition, color, source, tab, onTabChange }: InspectorProps) {
  return <Tabs asChild value={tab} onValueChange={(value) => { const next = INSPECTOR_TABS.find((item) => item === value); if (next) onTabChange(next); }}>
    <aside className="inspector studio-panel" aria-label="Inspector">
      <header className="studio-panel-bar">
        <TabsList aria-label="Inspector-Bereiche">
          <TabsTrigger value="properties" {...guideAnchor("inspector.properties")}>Eigenschaften</TabsTrigger>
          <TabsTrigger value="color">Farbe</TabsTrigger>
          <TabsTrigger value="composition" {...guideAnchor("inspector.composition")}><GlossaryTerm>Komposition</GlossaryTerm></TabsTrigger>
        </TabsList>
      </header>
      {source}
      <TabsContent className="inspector-content" value="properties" forceMount><PropertyPanel tree={tree} context={context} name={name} expanded={expanded} revealPath={revealPath} reveal={reveal} /></TabsContent>
      <TabsContent className="inspector-content" value="color" forceMount>{color}</TabsContent>
      <TabsContent className="inspector-content" value="composition" forceMount>{composition}</TabsContent>
    </aside>
  </Tabs>;
}
