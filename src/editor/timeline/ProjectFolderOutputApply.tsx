import { Checkbox } from "@/components/ui/checkbox";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ProjectFolderOutputApplyProps } from "./types/project-folder-outputs";

export function ProjectFolderOutputApply({data,onApply}:ProjectFolderOutputApplyProps) {
  const [confirmed,setConfirmed]=useState(false);
  return <div className="render-queue-folder-apply">
    <label className="studio-confirm"><Checkbox checked={confirmed} onCheckedChange={value=>setConfirmed(value===true)}/>Angezeigte Dateinamen festschreiben · Namensvorlagen ersetzen</label>
    <Button variant="secondary" size="sm" disabled={!confirmed} onClick={()=>{if(confirmed)void onApply(data);}}>Geprüfte Ordnerziele übernehmen ({data.items.length})</Button>
  </div>;
}
