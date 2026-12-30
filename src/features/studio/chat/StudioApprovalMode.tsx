import type { StudioApprovalModeProps } from "./types/studio-composer";

export function StudioApprovalMode({ icon: Icon, name, hint }: StudioApprovalModeProps) {
  return <span className="studio-approval-mode"><Icon size={13} aria-hidden="true" /><span>{name}<small>{hint}</small></span></span>;
}
