import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import type { ComponentProps } from "react";
import { expect, it, vi } from "vitest";
import { KeyframeCurveDialog } from "./KeyframeCurveDialog";

type Props = ComponentProps<typeof KeyframeCurveDialog>;

function setup(selectedKeys: NonNullable<Props["project"]["selectedKeys"]>) {
  const props = { execute: vi.fn().mockResolvedValue(true), onClose: vi.fn() };
  const project = { selectedKeys } as Props["project"];
  render(<LazyMotion features={domAnimation}><KeyframeCurveDialog {...props} comp={{} as Props["comp"]} project={project} busy={false} /></LazyMotion>);
  return props;
}

it("applies the entered curve to the selected keyframes and closes", async () => {
  const { execute, onClose } = setup([{ layer: 1, prop: 2, time: 0 }]);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Sanft starten (%)" }), { target: { value: "90" } });
  await userEvent.click(screen.getByRole("button", { name: "Anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("keys.velocity", { outSpeed: 0, outInfluence: 90, inSpeed: 0, inInfluence: 33.33 });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it("asks for keyframes first", () => {
  setup([]);
  expect(screen.getByText("Wähle zuerst Keyframes in der Timeline aus.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Anwenden" })).toHaveProperty("disabled", true);
});
