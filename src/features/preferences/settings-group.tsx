import type { SettingsGroupProps } from "./types/settings-group";

export function SettingsGroup({ id, title, children }: SettingsGroupProps) {
  return <section className="settings-group" aria-labelledby={id}>
    <h3 id={id}>{title}</h3>
    <div className="settings-group-rows">{children}</div>
  </section>;
}
