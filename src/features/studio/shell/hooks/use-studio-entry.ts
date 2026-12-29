import { useEffect, useState } from "react";
import { useStudioStore } from "../../lib/studio-store";
import { followProject } from "../lib/follow-project";

export function useStudioEntry(path: string | null | undefined) {
  const loadProjects = useStudioStore((state) => state.loadProjects);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let current = true;
    void loadProjects().then(() => { if (current) setLoaded(true); });
    return () => { current = false; };
  }, [loadProjects]);
  useEffect(() => { if (loaded && path !== undefined) followProject(path); }, [loaded, path]);
}
