import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { ProjectOpenNotice } from "./ProjectOpenNotice";

const report = { path: "/projects/Intro.ecproj", savedBy: "0.19.0", repaired: ["Intro: size 0 × 36 px → 1 × 36 px"], newerVersion: false };

it("shows a compact notice and exposes exact native notes and provenance on request", async () => {
  const user = userEvent.setup();
  render(<MotionProvider><ProjectOpenNotice report={report} /></MotionProvider>);
  expect(screen.getByRole("status").textContent).toBe("Beim Öffnen wurden Werte korrigiert.");
  expect(screen.queryByText(report.repaired[0])).toBeNull();
  await user.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByText(report.path)).toBeTruthy();
  expect(screen.getByText("Gespeichert mit L8 Engine 0.19.0.")).toBeTruthy();
  expect(screen.getByRole("listitem").textContent).toBe(report.repaired[0]);
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Öffnungsbericht" }));
  expect(screen.queryByText(/unbekannte Einstellungen/)).toBeNull();
});

it("only warns about newer versions when the engine reports one, and never invents legacy metadata", async () => {
  const { rerender } = render(<MotionProvider><ProjectOpenNotice report={{ ...report, savedBy: null }} /></MotionProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByText("Speicherversion nicht angegeben.")).toBeTruthy();
  rerender(<MotionProvider><ProjectOpenNotice report={{ ...report, repaired: [], savedBy: "999.0.0", newerVersion: true }} /></MotionProvider>);
  expect(screen.getByRole("status").textContent).toBe("Mit einer neueren Engine-Version gespeichert.");
  expect(screen.getByText("Beim Speichern können unbekannte Einstellungen verloren gehen.")).toBeTruthy();
});

it("adds no notice for an ordinary opening without repairs or a native version warning", () => {
  render(<MotionProvider><ProjectOpenNotice report={{ ...report, repaired: [], savedBy: "unknown-version" }} /></MotionProvider>);
  expect(screen.queryByRole("complementary", { name: "Öffnungshinweise" })).toBeNull();
});
