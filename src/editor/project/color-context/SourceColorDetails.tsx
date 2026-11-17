import { Button } from "@/components/ui/button";
import { useSourceColorContext } from "./hooks/use-source-color-context";
import { colorContextGroups } from "./lib/color-context";
import type { SourceColorContextProps } from "./types/color-context";

export function SourceColorDetails(props:SourceColorContextProps){
  const query=useSourceColorContext(props);
  if(query.isPending)return <p role="status">Farbkontext wird gelesen …</p>;
  if(query.isError)return <div role="alert"><p>{query.error.message}</p><Button variant="ghost" size="sm" onClick={()=>void query.refetch()}>Erneut lesen</Button></div>;
  return <div className="source-color-details" role="group" aria-label="Farbangaben" tabIndex={0}>
    {colorContextGroups(query.data).map(group=><section key={group.title} aria-label={group.title}><h3>{group.title}</h3>{group.description && <p>{group.description}</p>}<dl>{group.rows.map(row=><div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></section>)}
    <p>Projektangaben, keine Datei- oder Monitorprüfung. Miniaturen sind kein Farbproof.</p>
  </div>;
}
