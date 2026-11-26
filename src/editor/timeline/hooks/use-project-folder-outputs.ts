import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { outputPathInput } from "../../lib/output-path";
import { loadProjectFolderOutputs } from "../lib/project-folder-outputs";
import type { ProjectFolderPreviewContext } from "../types/project-folder-outputs";

export function useProjectFolderOutputs({enabled, root, selected, revision, comp, sources}: ProjectFolderPreviewContext) {
  const scope = useId();
  const sequence = useRef(0);
  const [request, setRequest] = useState<{ key: string; sequence: number } | null>(null);
  const params = { root: outputPathInput(root), items: [...selected].sort((a,b) => a-b) };
  const key = JSON.stringify([revision, comp, params, sources.map(item => [item.id,item.compName,item.outputPath])]);
  const current = enabled && request?.key === key;
  const query = useQuery({
    queryKey: ["project-folder-outputs",scope,key,request?.sequence],
    queryFn: () => loadProjectFolderOutputs(params),
    enabled: current, retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  return {
    data: current && !query.isFetching ? query.data : undefined,
    error: current ? query.error : null,
    pending: current && query.isFetching,
    invalidate: () => setRequest(null),
    preview: () => {
      if (enabled && params.root && params.items.length) setRequest({key,sequence:++sequence.current});
    },
  };
}
