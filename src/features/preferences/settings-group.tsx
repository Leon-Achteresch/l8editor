import { useId } from "react";
import type { SettingsGroupProps } from "./types/settings-group";

export function SettingsGroup({ title, children }: SettingsGroupProps) {
  const id = useId();
  return <section className="settings-group" aria-labelledby={id}>
    <h3 id={id}>{title}</h3>
    <div className="settings-group-rows">{children}</div>
  </section>;
}
