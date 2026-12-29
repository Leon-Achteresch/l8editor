import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ProjectProxyStatus } from "./ProjectProxyStatus";
import { useProjectProxy } from "./hooks/use-project-proxy";
import { canChooseProxy, canCreateProxy } from "./lib/project-proxy";
import type { ProjectProxyProps } from "./types/project-proxy";
import "./proxy.css";

export function ProjectProxyMenu(props: ProjectProxyProps) {
  const { item, busy } = props;
  const proxy = useProjectProxy(props);
  const disabled = busy || proxy.rendering;
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><GlossaryTerm>Proxy</GlossaryTerm></Button></DropdownMenuTrigger>
      <DropdownMenuContent aria-label="Proxy" collisionPadding={8}>
        {canCreateProxy(item.type) && <DropdownMenuItem disabled={disabled} onSelect={() => { void proxy.create(); }}>Proxy erstellen</DropdownMenuItem>}
        {canChooseProxy(item.type) && <DropdownMenuItem disabled={disabled} onSelect={() => { void proxy.choose(); }}>Proxy-Datei wählen …</DropdownMenuItem>}
        {item.proxy && <>
          <DropdownMenuItem disabled={disabled} onSelect={() => { void proxy.toggle(); }}>{item.proxy.enabled ? "Original verwenden" : "Proxy verwenden"}</DropdownMenuItem>
          <DropdownMenuItem disabled={disabled} onSelect={() => { void proxy.remove(); }}>Proxy entfernen</DropdownMenuItem>
        </>}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="project-proxy-note">Export nutzt immer das Original.</DropdownMenuLabel>
      </DropdownMenuContent>
    </DropdownMenu>
    <ProjectProxyStatus job={proxy.job} error={proxy.error} />
  </>;
}
