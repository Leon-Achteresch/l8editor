import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LegalNotices } from "./LegalNotices";
import { openLegalNotices } from "./lib/legal-notices-event";

it("ships the original copyright and license and opens the native legal dialog", () => {
  render(<LegalNotices />);
  const dialog = document.querySelector("dialog");
  if (!(dialog instanceof HTMLDialogElement)) throw new Error("Missing legal dialog");
  const showModal = vi.fn(() => dialog.setAttribute("open", ""));
  Object.defineProperty(dialog, "showModal", { value: showModal });
  act(() => openLegalNotices());
  expect(showModal).toHaveBeenCalledOnce();
  expect(document.querySelector("dialog")?.textContent).toContain("Copyright (c) 2026 ArtCraft Team and the EffectCraft contributors");
  expect(document.querySelector("dialog")?.textContent).toContain("Permission is hereby granted, free of charge");
  expect(screen.getByRole("dialog", { name: "L8 Editor · Lizenzen und Quellen" })).toBeTruthy();
  const close = screen.getByRole("button", { name: "Schließen" });
  expect(close.getAttribute("type")).toBe("submit");
  expect(close.closest("form")?.getAttribute("method")).toBe("dialog");
});
