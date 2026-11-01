import { Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem } from "@/components/ui/menubar";
import { EDITOR_MENUS } from "./lib/editor-menus";
import { EDITOR_PANELS, focusEditorPanel, openEditorNotices } from "./lib/editor-panels";
import type { EditorMenubarProps } from "./types/editor-menubar";

export function EditorMenubar({ commands, busy, onCommand, onShortcuts }: EditorMenubarProps) {
  return <Menubar className="editor-menubar" aria-label="Editormenü">{EDITOR_MENUS.map((menu) => <MenubarMenu key={menu.label}>
    <MenubarTrigger>{menu.label}</MenubarTrigger><MenubarContent className="reference-menu" sideOffset={4}>
      {menu.commands.map((id) => commands.find((command) => command.id === id)).filter((command) => command !== undefined).map((command) => <MenubarItem key={command.id} disabled={busy || !command.enabled} onSelect={() => onCommand(command)}>{command.label}</MenubarItem>)}
      {!commands.length && <MenubarItem disabled>Editor nicht verfügbar</MenubarItem>}
    </MenubarContent>
  </MenubarMenu>)}
    <MenubarMenu><MenubarTrigger>Fenster</MenubarTrigger><MenubarContent className="reference-menu" sideOffset={4}>
      {EDITOR_PANELS.map((panel) => <MenubarItem key={panel.selector} onSelect={() => focusEditorPanel(panel.selector)}>{panel.label}</MenubarItem>)}
    </MenubarContent></MenubarMenu>
    <MenubarMenu><MenubarTrigger>Hilfe</MenubarTrigger><MenubarContent className="reference-menu" sideOffset={4}>
      <MenubarItem disabled={!onShortcuts} onSelect={onShortcuts}>Tastaturbefehle</MenubarItem>
      <MenubarItem onSelect={openEditorNotices}>Lizenzen & Quellen</MenubarItem>
    </MenubarContent></MenubarMenu>
  </Menubar>;
}
