import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { LegalNotices } from "./LegalNotices";
import { openLegalNotices } from "./lib/legal-notices-event";
import * as report from "./lib/third-party-report";

it("ships the original copyright and license in the legal dialog and closes again", async () => {
  const user = userEvent.setup();
  render(<LegalNotices />);
  expect(screen.queryByRole("dialog")).toBeNull();
  act(() => openLegalNotices());
  const dialog = await screen.findByRole("dialog", { name: "l8editor · Lizenzen und Quellen" });
  await waitFor(() => expect(dialog.textContent).toContain("Permission is hereby granted"));
  expect(dialog.textContent).toContain("Copyright (c) 2026 ArtCraft Team and the EffectCraft contributors");
  expect(dialog.textContent).toContain("Permission is hereby granted, free of charge");
  await user.click(screen.getByRole("button", { name: "Schließen" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("loads the library report only when its section opens and says when it is missing", async () => {
  const load = vi.spyOn(report, "loadThirdPartyReport").mockRejectedValueOnce(new Error(report.REPORT_MISSING)).mockResolvedValueOnce("serde 1.0.0 (Rust)\nSelected license: MIT");
  const user = userEvent.setup();
  const { unmount } = render(<LegalNotices />);
  act(() => openLegalNotices());
  expect(load).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: /Bibliotheken/, hidden: true }));
  expect((await screen.findByRole("alert", { hidden: true })).textContent).toBe(report.REPORT_MISSING);
  unmount();
  render(<LegalNotices />);
  act(() => openLegalNotices());
  await user.click(await screen.findByRole("button", { name: /Bibliotheken/, hidden: true }));
  expect(await screen.findByText(/serde 1\.0\.0/)).toBeTruthy();
});
