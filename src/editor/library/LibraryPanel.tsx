import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PausedWhileHidden } from "@/components/interaction/PausedWhileHidden";
import { LIBRARY_TABS } from "./lib/library-tabs";
import type { LibraryPanelProps } from "./types/library-panel";

export function LibraryPanel({ tab, onTabChange, media, mediaCount, effects, addons, scene3d }: LibraryPanelProps) {
  return <Tabs asChild value={tab} onValueChange={(value) => { const next = LIBRARY_TABS.find((item) => item === value); if (next) onTabChange(next); }}>
    <aside className="library-panel studio-panel" aria-label="Bibliothek">
      <header className="studio-panel-bar">
        <TabsList aria-label="Bibliotheksbereiche">
          <TabsTrigger value="media" {...guideAnchor("library.media")}>Medien{mediaCount > 0 && <span data-studio-count><span aria-hidden="true">{mediaCount}</span><span className="sr-only">, {mediaCount} {mediaCount === 1 ? "Element" : "Elemente"}</span></span>}</TabsTrigger>
          <TabsTrigger value="effects" {...guideAnchor("library.effects")}>Effekte</TabsTrigger>
          <TabsTrigger value="addons" {...guideAnchor("library.addons")}>Add-ons</TabsTrigger>
          <TabsTrigger value="scene3d" {...guideAnchor("library.scene3d")}>3D</TabsTrigger>
        </TabsList>
      </header>
      <TabsContent className="library-panel-content" value="media" forceMount><PausedWhileHidden active={tab === "media"}>{media}</PausedWhileHidden></TabsContent>
      <TabsContent className="library-panel-content" value="effects" forceMount><PausedWhileHidden active={tab === "effects"}>{effects}</PausedWhileHidden></TabsContent>
      <TabsContent className="library-panel-content" value="addons" forceMount><PausedWhileHidden active={tab === "addons"}>{addons}</PausedWhileHidden></TabsContent>
      <TabsContent className="library-panel-content" value="scene3d">{scene3d}</TabsContent>
    </aside>
  </Tabs>;
}
