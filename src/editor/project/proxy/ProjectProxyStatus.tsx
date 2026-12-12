import type { ProjectProxyStatusProps } from "./types/project-proxy";

export function ProjectProxyStatus({ job, error }: ProjectProxyStatusProps) {
  if (error) return <p role="alert" className="project-proxy-status">{error}</p>;
  if (job.status === "failed") return <p role="alert" className="project-proxy-status">Proxy fehlgeschlagen: {job.message}</p>;
  if (job.status === "rendering") return <p role="status" className="project-proxy-status">Proxy wird erstellt{job.percent === null ? " …" : ` · ${job.percent} %`}</p>;
  return null;
}
