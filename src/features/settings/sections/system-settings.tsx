import { UpdateSettings } from "@/features/desktop/update-settings";
import { RuntimeStatus } from "../runtime-status";

export function SystemSettings() {
  return <>
    <UpdateSettings />
    <RuntimeStatus />
  </>;
}
