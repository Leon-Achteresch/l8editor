import { createElement } from "react";
import type { PropsWithChildren, SetStateAction } from "react";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProjectMenuRegistrationContext } from "@/features/shell/lib/project-menu-context";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";
import type { ProjectMenuOptions } from "../types/project-menu";
import { GUIDE_TOPICS } from "@/features/guide/lib/guide-topics";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import { useProjectMenu } from "./use-project-menu";

it("keeps registered menu actions stable across callback changes and dispatches the latest callback", () => {
  const registrations: ProjectMenuAction[][] = [];
  const register = vi.fn((value: SetStateAction<ProjectMenuAction[]>) => {
    registrations.push(typeof value === "function" ? value(registrations.at(-1) ?? []) : value);
  });
  const props: ProjectMenuOptions = {
    commands: [{ id: "edit.undo", label: "Undo", params: "{}", enabled: true, why: null }],
    bindings: [], busy: false, active: true, path: null,
    execute: vi.fn().mockResolvedValue(true), onCommand: vi.fn(), onRequest: vi.fn(), onShortcuts: vi.fn(),
  };
  const { rerender, unmount } = renderHook(useProjectMenu, { initialProps: props,
    wrapper: ({ children }: PropsWithChildren) => createElement(ProjectMenuRegistrationContext, { value: register }, children),
  });
  const actions = registrations[0];
  const nextCommand = vi.fn();
  const nextShortcuts = vi.fn();
  rerender({ ...props, onCommand: nextCommand, onShortcuts: nextShortcuts });
  expect(register).toHaveBeenCalledTimes(1);
  actions.find((action) => action.id === "edit.undo")?.onSelect();
  expect(nextCommand).toHaveBeenCalledWith(props.commands?.[0]);
  expect(props.onCommand).not.toHaveBeenCalled();
  actions.find((action) => action.id === "app.shortcuts")?.onSelect();
  expect(nextShortcuts).toHaveBeenCalledOnce();
  rerender({ ...props, busy: true });
  const disabled = registrations.at(-1)?.find((action) => action.id === "edit.undo");
  expect(disabled?.disabled).toBe(true);
  disabled?.onSelect();
  expect(props.onCommand).not.toHaveBeenCalled();
  unmount();
  expect(register).toHaveBeenLastCalledWith([]);
});

it("offers every guide in the help menu and starts the chosen one", () => {
  let actions: ProjectMenuAction[] = [];
  const register = (value: SetStateAction<ProjectMenuAction[]>) => { actions = typeof value === "function" ? value(actions) : value; };
  renderHook(useProjectMenu, { initialProps: { commands: [], bindings: [], busy: false, active: true, path: null,
    execute: vi.fn().mockResolvedValue(true), onRequest: vi.fn(), onShortcuts: vi.fn() } satisfies ProjectMenuOptions,
    wrapper: ({ children }: PropsWithChildren) => createElement(ProjectMenuRegistrationContext, { value: register }, children),
  });
  const guides = actions.filter((action) => action.label.startsWith("Führung: "));
  expect(guides).toHaveLength(GUIDE_TOPICS.length);
  expect(guides.every((action) => action.menuGroup === "Hilfe")).toBe(true);
  guides.find((action) => action.label === "Führung: Hereinfliegen und drehen")?.onSelect();
  expect(useGuideStore.getState().request?.id).toBe("fly-and-spin");
  useGuideStore.getState().stop();
});

it("offers the video export once in the file menu under everyday words", () => {
  let actions: ProjectMenuAction[] = [];
  const register = (value: SetStateAction<ProjectMenuAction[]>) => { actions = typeof value === "function" ? value(actions) : value; };
  const onExport = vi.fn();
  renderHook(useProjectMenu, { initialProps: { commands: [{ id: "renderQueue.export", label: "Export", params: "{}", enabled: true, why: null }, { id: "file.save", label: "Save", params: "{}", enabled: true, why: null }],
    bindings: [], busy: false, active: true, path: null, execute: vi.fn().mockResolvedValue(true), onCommand: vi.fn(), onRequest: vi.fn(), onShortcuts: vi.fn(), onExport } satisfies ProjectMenuOptions,
    wrapper: ({ children }: PropsWithChildren) => createElement(ProjectMenuRegistrationContext, { value: register }, children),
  });
  const exports = actions.filter((action) => action.id === "renderQueue.export");
  expect(exports.map(({ label, menuGroup }) => [label, menuGroup])).toEqual([["Video exportieren …", "Datei"]]);
  expect(exports[0].keywords).toContain("MP4");
  exports[0].onSelect();
  expect(onExport).toHaveBeenCalledOnce();
});

it("offers both flips in the layer menu and only with a selected layer", () => {
  let actions: ProjectMenuAction[] = [];
  const register = (value: SetStateAction<ProjectMenuAction[]>) => { actions = typeof value === "function" ? value(actions) : value; };
  const execute = vi.fn().mockResolvedValue(true);
  const command = { id: "layer.transform", label: "Transform", params: "{layers?, op: reset|flipH|flipV}", enabled: true, why: null };
  const props: ProjectMenuOptions = { commands: [command], bindings: [], busy: false, active: true, path: null, execute, onCommand: vi.fn(), onRequest: vi.fn(), onShortcuts: vi.fn() };
  const { rerender } = renderHook(useProjectMenu, { initialProps: props,
    wrapper: ({ children }: PropsWithChildren) => createElement(ProjectMenuRegistrationContext, { value: register }, children),
  });
  const flips = () => actions.filter((action) => action.label.endsWith("spiegeln"));
  expect(flips().map(({ label, menuGroup }) => [label, menuGroup])).toEqual([["Horizontal spiegeln", "Ebene"], ["Vertikal spiegeln", "Ebene"]]);
  expect(flips()[0].keywords).toEqual(expect.arrayContaining(["drehen", "umdrehen", "flip"]));
  flips()[1].onSelect();
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.transform", { op: "flipV" });
  rerender({ ...props, commands: [{ ...command, enabled: false, why: "select a layer first" }] });
  expect(flips()[0]).toMatchObject({ disabled: true, reason: "Wähle zuerst eine Ebene aus." });
  flips()[0].onSelect();
  expect(execute).toHaveBeenCalledOnce();
});
