import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { ProjectOpenNotice } from "./ProjectOpenNotice";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn().mockResolvedValue({ missing: [] }) }));

function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><MotionProvider>{children}</MotionProvider></QueryClientProvider>;
}

const execute = vi.fn();
const report = { path: "/projects/Intro.ecproj", savedBy: "0.19.0", repaired: ["Intro: size 0 × 36 px → 1 × 36 px"], newerVersion: false };

it("shows a compact notice and exposes exact native notes and provenance on request", async () => {
  const user = userEvent.setup();
  render(<Providers><ProjectOpenNotice report={report} generation={0} execute={execute} /></Providers>);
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
  const { rerender } = render(<Providers><ProjectOpenNotice report={{ ...report, savedBy: null }} generation={0} execute={execute} /></Providers>);
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByText("Speicherversion nicht angegeben.")).toBeTruthy();
  rerender(<Providers><ProjectOpenNotice report={{ ...report, repaired: [], savedBy: "999.0.0", newerVersion: true }} generation={0} execute={execute} /></Providers>);
  expect(screen.getByRole("status").textContent).toBe("Mit einer neueren Engine-Version gespeichert.");
  expect(screen.getByText("Beim Speichern können unbekannte Einstellungen verloren gehen.")).toBeTruthy();
});

it("names effect files on a share that are not read until they are chosen again", async () => {
  const unreadFiles = ["\\\\nas\\luts\\a.cube", "\\\\nas\\luts\\b.cube"];
  render(<Providers><ProjectOpenNotice report={{ ...report, repaired: [], unreadFiles }} generation={0} execute={execute} /></Providers>);
  expect(screen.getByRole("status").textContent).toBe("2 Effektdateien im Netzwerk werden nicht gelesen. Wähle sie im Effekt neu aus.");
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(unreadFiles);
});

it("adds no notice for an ordinary opening without repairs or a native version warning", () => {
  render(<Providers><ProjectOpenNotice report={{ ...report, repaired: [], savedBy: "unknown-version" }} generation={0} execute={execute} /></Providers>);
  expect(screen.queryByRole("complementary", { name: "Öffnungshinweise" })).toBeNull();
});
