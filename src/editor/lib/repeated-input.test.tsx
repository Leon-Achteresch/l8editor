import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { repeatedInputGuard } from "./repeated-input";

function setup(running: boolean) {
  const click = vi.fn();
  const key = vi.fn();
  render(<div {...repeatedInputGuard(() => running)}><Button onClick={click} onKeyDown={key}>Erstellen</Button><Input aria-label="Name" onKeyDown={key} /></div>);
  return { click, key, button: screen.getByRole("button", { name: "Erstellen" }), input: screen.getByRole("textbox", { name: "Name" }) };
}

it("drops the second click of a double click and held keys while a command runs", () => {
  const { click, key, button } = setup(true);
  fireEvent.click(button, { detail: 1 });
  fireEvent.click(button, { detail: 2 });
  fireEvent.keyDown(button, { key: "ArrowRight" });
  fireEvent.keyDown(button, { key: "ArrowRight", repeat: true });
  expect(click).toHaveBeenCalledOnce();
  expect(key).toHaveBeenCalledOnce();
});

it("keeps typing with held keys while a command runs", () => {
  const typing = setup(true);
  fireEvent.keyDown(typing.input, { key: "a", repeat: true });
  expect(typing.key).toHaveBeenCalledOnce();
});

it("lets repeated input through when nothing runs", () => {
  const { click, key, button } = setup(false);
  fireEvent.click(button, { detail: 2 });
  fireEvent.keyDown(button, { key: "ArrowRight", repeat: true });
  expect(click).toHaveBeenCalledOnce();
  expect(key).toHaveBeenCalledOnce();
});
