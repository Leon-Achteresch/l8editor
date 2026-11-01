import { createElement } from "react";
import type { PropsWithChildren, SetStateAction } from "react";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProjectMenuRegistrationContext } from "@/features/shell/lib/project-menu-context";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";
import type { ProjectMenuOptions } from "../types/project-menu";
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
