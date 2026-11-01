import { Button } from "@/components/ui/button";
import { commandIcon } from "./lib/command-icon";
import { formatCommandShortcut } from "./lib/command-shortcut";
import type { CommandMenuActionProps } from "./types/command-menu-action";

export function CommandMenuAction({ action, onSelect }: CommandMenuActionProps) {
  const Icon = commandIcon(action.id, action.group);
  return <Button className="l8-command-action" variant="ghost" disabled={action.disabled}
    title={action.reason ?? action.hint} onClick={() => onSelect(action.onSelect)}>
    <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
    <span>{action.label}</span>
    {action.hint && <kbd>{formatCommandShortcut(action.hint)}</kbd>}
  </Button>;
}
