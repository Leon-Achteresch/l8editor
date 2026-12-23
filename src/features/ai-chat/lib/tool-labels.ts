const TOOL_LABELS: Readonly<Record<string, string>> = {
  command_list: "Befehle nachschlagen",
  describe_command: "Befehl nachschlagen",
  command_run: "Befehl ausführen",
  command_batch: "Mehrere Schritte ausführen",
  get_project: "Projekt lesen",
  get_comp: "Komposition lesen",
  get_layer: "Ebene lesen",
  get_property: "Wert lesen",
  set_property: "Wert ändern",
  add_keyframe: "Keyframes setzen",
  add_effect: "Effekt hinzufügen",
  list_effects: "Effekte nachschlagen",
  list_fonts: "Schriften nachschlagen",
  explain_term: "Begriff nachschlagen",
  render_preview: "Vorschau prüfen",
  undo: "Rückgängig machen",
};

export function toolLabel(name: string) {
  return TOOL_LABELS[name] ?? name;
}

function commandOf(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const id = "command" in value ? value.command : "id" in value ? value.id : null;
  return typeof id === "string" ? id : null;
}

export function commandNames(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  if ("steps" in input && Array.isArray(input.steps)) return input.steps.map(commandOf).filter(Boolean).join(", ") || null;
  return commandOf(input);
}

export function toolDetail(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const value = commandNames(input) ?? ("effect" in input ? input.effect : "path" in input ? input.path : null);
  return typeof value === "string" ? value : null;
}
