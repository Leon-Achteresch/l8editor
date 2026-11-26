import { useId, useRef, useState } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";
import { outputPathInput } from "../../lib/output-path";
import { loadProjectFolderOutputs } from "../lib/project-folder-outputs";
import type { ProjectFolderPreviewContext, ProjectFolderPreviewSnapshot } from "../types/project-folder-outputs";

export function useProjectFolderOutputs({ enabled, busy, root, selected, revision, comp, sources }: ProjectFolderPreviewContext) {
  const scope = useId();
  const sequence = useRef(0);
  const [request, setRequest] = useState<ProjectFolderPreviewSnapshot | null>(null);
  // React Query shares unchanged queue items, and the selection changes only on user input.
  // Keep these references on submit so idle panels never serialize queue paths or sort IDs.
  const sameContext = request && enabled && request.revision === revision && request.comp === comp
    && request.sources === sources && request.selected === selected && request.params.root === outputPathInput(root);
  if (request && !sameContext) setRequest(null);
  const current = Boolean(sameContext) && !busy;
  const query = useQuery({
    queryKey: ["project-folder-outputs", scope, request?.sequence],
    queryFn: current && request ? () => loadProjectFolderOutputs(request.params) : skipToken,
    enabled: current, retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  return {
    data: current && !query.isFetching ? query.data : undefined,
    error: current ? query.error : null,
    pending: current && query.isFetching,
    invalidate: () => setRequest(null),
    preview: () => {
      if (!enabled || busy || !selected.length) return;
      const destination = outputPathInput(root);
      if (!destination) return;
      setRequest({
        selected, revision, comp, sources, sequence: ++sequence.current,
        params: { root: destination, items: [...selected].sort((a, b) => a - b) },
      });
    },
  };
}
