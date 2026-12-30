import { useStudioStore } from "../lib/studio-store";
import { threadHeading } from "./lib/thread-heading";

export function StudioThreadTitle() {
  const project = useStudioStore((state) => threadHeading(state).project);
  const title = useStudioStore((state) => threadHeading(state).title);
  const version = useStudioStore((state) => threadHeading(state).version);
  return <div className="studio-title">
    {project && <><span>{project}</span><i aria-hidden="true">/</i></>}
    <h2>{title}</h2>
    {version !== null && <small>Version {version}</small>}
  </div>;
}
