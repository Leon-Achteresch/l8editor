import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { LegalNotices } from "./LegalNotices";
import { openLegalNotices } from "./lib/legal-notices-event";
import * as report from "./lib/third-party-report";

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
  expect(screen.getByRole("dialog", { name: "l8editor · Lizenzen und Quellen" })).toBeTruthy();
  const close = screen.getByRole("button", { name: "Schließen" });
  expect(close.getAttribute("type")).toBe("submit");
  expect(close.closest("form")?.getAttribute("method")).toBe("dialog");
});

it("loads the library report only when its section opens and says when it is missing", async () => {
  const load = vi.spyOn(report, "loadThirdPartyReport").mockRejectedValueOnce(new Error(report.REPORT_MISSING)).mockResolvedValueOnce("serde 1.0.0 (Rust)\nSelected license: MIT");
  const user = userEvent.setup();
  const { unmount } = render(<LegalNotices />);
  expect(load).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: /Bibliotheken/, hidden: true }));
  expect((await screen.findByRole("alert", { hidden: true })).textContent).toBe(report.REPORT_MISSING);
  unmount();
  render(<LegalNotices />);
  await user.click(screen.getByRole("button", { name: /Bibliotheken/, hidden: true }));
  expect(await screen.findByText(/serde 1\.0\.0/)).toBeTruthy();
});
