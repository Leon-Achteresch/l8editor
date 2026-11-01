import { useContext, useId, useRef, useState } from "react";
import { motion } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { SPRING_LAYOUT } from "@/lib/ease";
import { Search, ArrowUpRight, Settings2 } from "lucide-react";
import { BrandLogo } from "@/brand/BrandLogo";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ProjectMenuContext } from "./lib/project-menu-context";
import { formatCommandShortcut } from "./lib/command-shortcut";
import { COMMAND_CATEGORIES } from "./lib/command-categories";
import { CommandMenuAction } from "./command-menu-action";
import type { ProjectMenuProps } from "./types/project-menu-props";
import "./command-center.css";

export function ProjectMenu({ onSearch }: ProjectMenuProps) {
  const actions = useContext(ProjectMenuContext);
  const indicatorId = useId();
  const { reveal, reducedMotion } = useMotionFeedback();
  const pendingAction = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("Datei");
  const select = (onSelect: () => void) => { pendingAction.current = onSelect; setOpen(false); };
  return <Popover open={open} onOpenChange={setOpen} modal>
    <PopoverTrigger asChild><IconButton className="app-header-brand" icon={<BrandLogo compact />} title="L8-Menü" tooltip="L8-Menü" /></PopoverTrigger>
    <PopoverContent align="start" sideOffset={8} className="l8-command-menu" aria-label="L8-Menü" onCloseAutoFocus={(event) => {
      const action = pendingAction.current;
      pendingAction.current = null;
      if (!action) return;
      const focused = document.activeElement;
      action();
      if (document.activeElement !== focused) event.preventDefault();
    }}>
      <Tabs value={category} onValueChange={setCategory} orientation="vertical" className="l8-command-menu-body">
        <aside className="l8-command-navigation">
          <div className="l8-command-wordmark"><BrandLogo compact /><span>STUDIO</span></div>
          <TabsList aria-label="Befehlskategorien" className="l8-command-categories">
            {COMMAND_CATEGORIES.map(({ label, icon: Icon }) => <TabsTrigger key={label} value={label}>{category === label && <motion.span className="l8-command-category-highlight" aria-hidden="true"
              layoutId={reducedMotion ? undefined : indicatorId} initial={false} transition={reducedMotion ? { duration: 0 } : SPRING_LAYOUT} />}
              <Icon size={16} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></TabsTrigger>)}
          </TabsList>
          <a className="l8-command-settings" href="#/settings/desktop" onClick={() => setOpen(false)}><Settings2 size={15} aria-hidden="true" />App & Updates<ArrowUpRight size={12} aria-hidden="true" /></a>
        </aside>
        {COMMAND_CATEGORIES.map(({ label, icon: Icon }) => <TabsContent key={label} value={label} className="l8-command-actions">
          <motion.div className="l8-command-panel-motion" {...reveal}>
          <div className="l8-command-section-heading"><div><span>BEFEHLE</span><h2>{label}</h2></div><Icon size={24} strokeWidth={1.3} aria-hidden="true" /></div>
          <div className="l8-command-action-list">
            {actions.filter((action) => action.menuGroup === label).map((action) => <CommandMenuAction key={action.id} action={action} onSelect={select} />)}
            {!actions.some((action) => action.menuGroup === label) && <p className="l8-command-empty">Keine Befehle verfügbar.</p>}
          </div>
          <Button className="l8-command-search-link" variant="ghost" onClick={() => select(onSearch)}><span className="l8-command-search-symbol"><Search size={17} strokeWidth={1.6} /></span><span>Alle Befehle</span><kbd aria-hidden="true">{formatCommandShortcut(/Mac/i.test(navigator.platform) ? "Cmd+Shift+P" : "Ctrl+Shift+P")}</kbd></Button>
          </motion.div>
        </TabsContent>)}
      </Tabs>
    </PopoverContent>
  </Popover>;
}
