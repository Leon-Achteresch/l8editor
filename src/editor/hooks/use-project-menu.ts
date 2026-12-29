import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { ProjectMenuRegistrationContext } from "@/features/shell/lib/project-menu-context";
import { focusWorkspaceSection } from "@/features/shell/lib/workspace-navigation";
import type { ProjectMenuOptions } from "../types/project-menu";
import { editorCommandActions } from "../lib/editor-command-actions";
import { EDITOR_COMMAND_LABELS } from "../lib/editor-command-labels";
import { commandReason } from "../lib/clip-error-texts";
import { FLIP_COMMAND, FLIP_KEYWORDS, FLIPS } from "../lib/flip-layers";
import { EDITOR_PANELS, focusEditorPanel } from "../lib/editor-panels";
import { useGlossaryTerms } from "@/components/glossary/hooks/use-glossary-terms";
import { openGlossary } from "@/components/glossary/lib/open-glossary-event";
import { openLegalNotices } from "../shell/lib/legal-notices-event";
import { FIRST_STEPS_COMMAND, openFirstSteps } from "@/features/guide/lib/first-steps";
import { GUIDE_TOPICS } from "@/features/guide/lib/guide-topics";
import { openGuide } from "@/features/guide/lib/open-guide";
import { isTauri } from "@tauri-apps/api/core";
import { openCollab } from "@/features/collab/lib/collab-store";
import { useEditorSettings } from "@/stores/editor-settings-store";

const GLOSSARY_KEYWORDS = ["Glossar", "Lexikon", "Was ist"];
const GUIDE_KEYWORDS = ["Anleitung", "Tutorial", "Zeig mir", "Schritt für Schritt"];
const SHORTCUTS_COMMAND = "app.keyboardShortcuts";
const EXPORT_COMMAND = "renderQueue.export";
const SHORTCUTS_LABEL = EDITOR_COMMAND_LABELS[SHORTCUTS_COMMAND];

export function useProjectMenu({ commands, bindings, onCommand, busy, active, path, execute, onRequest, onShortcuts, onExport, onOverview, onHandover, onRecord }: ProjectMenuOptions) {
  const register = useContext(ProjectMenuRegistrationContext);
  const glossaryTerms = useGlossaryTerms();
  const callbacks = useRef({ onCommand, onRequest, onShortcuts, onExport, onOverview, onHandover, onRecord });
  useLayoutEffect(() => { callbacks.current = { onCommand, onRequest, onShortcuts, onExport, onOverview, onHandover, onRecord }; });
  const hasEngineActions = Boolean(commands && onCommand);
  const hasExport = Boolean(onExport);
  const collaboration = useEditorSettings((state) => state.general.collaboration);
  const hasOverview = Boolean(onOverview);
  const hasHandover = Boolean(onHandover);
  const hasRecord = Boolean(onRecord);
  useEffect(() => {
    if (!register) return;
    const requestFile = (command: string, label: string) => {
      if (isTauri()) { void execute(command); return; }
      callbacks.current.onRequest({ key: command, command, label, scope: "Projekt", keys: [] });
    };
    const fileActions = [
      { id: "new", label: "Neue Komposition", disabled: busy, onSelect: () => { callbacks.current.onRequest({ key: "comp.new", command: "comp.new", label: "Neue Komposition", keys: [], scope: "Komposition" }); } },
      { id: "open", label: "Projekt öffnen …", disabled: busy, onSelect: () => requestFile("file.open", "Projekt öffnen") },
      { id: "save", label: "Speichern", disabled: busy, onSelect: () => { if (path) void execute("file.save"); else requestFile("file.save", "Projekt speichern"); } },
      { id: "saveAs", label: "Speichern unter …", disabled: busy, onSelect: () => requestFile("file.saveAs", "Speichern unter") },
      { id: "import", label: "Medium importieren …", disabled: busy, onSelect: () => requestFile("file.import", "Medium importieren") },
      { id: "export", label: "Export …", disabled: busy || !active, onSelect: hasExport ? () => callbacks.current.onExport?.() : () => focusWorkspaceSection(".export-panel") },
      { id: "demo", label: "Demo öffnen", disabled: busy, onSelect: () => { void execute("file.openDemoProject"); } },
      { id: "shortcuts", label: SHORTCUTS_LABEL, onSelect: () => callbacks.current.onShortcuts() },
    ];
    const engineActions = commands && hasEngineActions ? editorCommandActions(commands, bindings ?? [], busy, (command) => callbacks.current.onCommand?.(command)).filter((action) => action.id !== SHORTCUTS_COMMAND && action.id !== EXPORT_COMMAND) : [];
    const flipCommand = commands?.find((command) => command.id === FLIP_COMMAND);
    const flipActions = flipCommand ? FLIPS.map(({ params, label }) => ({ id: `${FLIP_COMMAND}.${params.op}`, label, group: "Ebene", menuGroup: "Ebene", disabled: busy || !flipCommand.enabled, reason: busy ? undefined : commandReason(flipCommand.why), keywords: FLIP_KEYWORDS,
      onSelect: () => { if (!busy && flipCommand.enabled) void execute(FLIP_COMMAND, params); } })) : [];
    const exportKeys = bindings?.find((binding) => binding.command === EXPORT_COMMAND)?.keys.join(" / ");
    const fallbackGroups: Record<string, string> = { new: "Komposition", export: "Komposition", shortcuts: "Hilfe" };
    const fallbackActions = fileActions.map((action) => ({ ...action, group: fallbackGroups[action.id] ?? "Datei", menuGroup: fallbackGroups[action.id] ?? "Datei" }));
    register([
      ...(hasOverview ? [{ id: "app.projects", label: "Projekte", group: "Datei", menuGroup: "Datei", disabled: busy, keywords: ["Studio", "Übersicht", "Projekt wechseln"], onSelect: () => { if (!busy) callbacks.current.onOverview?.(); } }] : []),
      ...(engineActions.length ? engineActions : fallbackActions),
      ...flipActions,
      ...(engineActions.length && hasExport ? [{ id: EXPORT_COMMAND, label: "Video exportieren …", group: "Datei", menuGroup: "Datei", disabled: busy || !active, hint: exportKeys, keywords: ["Export", "Rendern", "Ausgeben", "MP4", "Film speichern"], onSelect: () => { if (!busy) callbacks.current.onExport?.(); } }] : []),
      ...(hasHandover ? [{ id: "app.handover", label: "Projekt übergeben …", group: "Datei", menuGroup: "Datei", disabled: busy, keywords: ["Übergabe", "Weitergeben", "Paket", "Urlaub", "Vertretung"], onSelect: () => { if (!busy) callbacks.current.onHandover?.(); } }] : []),
      ...(collaboration ? [{ id: "app.collab", label: "Gemeinsam bearbeiten …", group: "Datei", menuGroup: "Datei", keywords: ["Zusammenarbeit", "Live", "Einladen", "Beitreten", "Team"], onSelect: openCollab }] : []),
      ...(engineActions.length ? [{ id: "app.shortcuts", label: SHORTCUTS_LABEL, group: "Hilfe", menuGroup: "Hilfe", onSelect: () => callbacks.current.onShortcuts() }] : []),
      ...(hasRecord ? [{ id: "app.record", label: "Ton aufnehmen …", group: "Ton", menuGroup: "Ton", disabled: busy || !active, keywords: ["Mikrofon", "Voiceover", "Stimme", "Sprechen", "Aufnahme"], onSelect: () => callbacks.current.onRecord?.() }] : []),
      ...EDITOR_PANELS.map((panel) => ({ id: `panel.${panel.selector}`, label: panel.label, group: "Fenster", menuGroup: "Fenster", onSelect: () => focusEditorPanel(panel.selector) })),
      { id: "app.glossary", label: "Begriffe erklären", group: "Hilfe", menuGroup: "Hilfe", hint: "F1", keywords: [...GLOSSARY_KEYWORDS, ...glossaryTerms], onSelect: () => openGlossary() },
      { id: FIRST_STEPS_COMMAND, label: EDITOR_COMMAND_LABELS[FIRST_STEPS_COMMAND], group: "Hilfe", menuGroup: "Hilfe", disabled: busy, keywords: ["Führung", "Anleitung", "Tutorial", "Einstieg"], onSelect: openFirstSteps },
      ...GUIDE_TOPICS.map((topic) => ({ id: `app.guide.${topic.id}`, label: `Führung: ${topic.title}`, group: "Hilfe", menuGroup: "Hilfe", keywords: GUIDE_KEYWORDS, onSelect: () => openGuide(topic) })),
      { id: "app.notices", label: "Lizenzen & Quellen", group: "Hilfe", menuGroup: "Hilfe", onSelect: openLegalNotices },
    ]);
  }, [register, commands, bindings, hasEngineActions, busy, active, path, execute, hasExport, hasOverview, hasHandover, hasRecord, glossaryTerms, collaboration]);
  useEffect(() => () => register?.([]), [register]);
}
