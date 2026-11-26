import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/error-message";
import { useProjectUsage } from "./hooks/use-project-usage";
import type { ProjectUsageMenuProps } from "./types/project-usage";

export function ProjectUsageMenu(props: ProjectUsageMenuProps) {
  const { busy, execute } = props;
  const [open, setOpen] = useState(false);
  const { query, locations } = useProjectUsage(props, open);
  return <DropdownMenu open={open} onOpenChange={setOpen}>
    <DropdownMenuTrigger asChild><Button variant="ghost" size="sm">Verwendet in …</Button></DropdownMenuTrigger>
    <DropdownMenuContent aria-label="Verwendet in" className="project-usage-menu" collisionPadding={8}>
      {query.isPending ? <p role="status">Verwendungen werden geladen …</p>
        : query.isError ? <>
          <p role="alert">{errorMessage(query.error, "Verwendungen konnten nicht geladen werden.")}</p>
          <DropdownMenuItem onSelect={event => { event.preventDefault(); void query.refetch(); }}>Erneut versuchen</DropdownMenuItem>
        </> : query.data.length === 0 ? <p role="status">Keine direkten Ebenenverwendungen.</p>
        : query.data.map(comp => <DropdownMenuItem key={comp.id} disabled={busy} textValue={comp.name}
          onSelect={() => { void execute("comp.open", { comp: comp.id }); }}>
          <span className="project-usage-comp"><span>{comp.name}</span>{locations.has(comp.id) && <small>{locations.get(comp.id)}</small>}</span>
          <span className="project-usage-count">{comp.layers} {comp.layers === 1 ? "Ebene" : "Ebenen"}</span>
        </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
