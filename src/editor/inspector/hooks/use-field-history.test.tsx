import { fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { expect, it, vi } from "vitest";
import { useFieldHistory } from "./use-field-history";
import type { ExecuteCommand } from "../types/properties";

function Field({ execute }: { execute: ExecuteCommand }) {
  const { typed, stepHistory } = useFieldHistory(execute);
  return <form onKeyDown={(event) => stepHistory(event, true)} onInput={typed}><button>Feld</button>{createPortal(<button>Dialog</button>, document.body)}</form>;
}

it("undoes one step per key press and leaves dialogs of the field alone", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<Field execute={execute} />);
  const undo = { key: "z", ctrlKey: true };
  expect(fireEvent.keyDown(screen.getByText("Dialog"), undo)).toBe(true);
  expect(execute).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByText("Feld"), undo);
  expect(fireEvent.keyDown(screen.getByText("Feld"), { ...undo, repeat: true })).toBe(false);
  expect(execute).toHaveBeenCalledExactlyOnceWith("edit.undo");
});
