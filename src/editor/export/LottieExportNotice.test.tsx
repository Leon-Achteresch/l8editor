import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { LottieExportNotice } from "./LottieExportNotice";

const result = { path: "/exports/brand.json", bytes: 321, warnings: [
  "Titel: Brand: per-character fonts and faux styles are not part of Lottie text (base font used)",
  "Kamera: cameras and lights are not exported (3D; exported as a hidden null to keep parenting)",
] };

it("keeps export warnings compact and exposes original layer names and output provenance on request", async () => {
  const user = userEvent.setup();
  render(<MotionProvider><LottieExportNotice result={result} /></MotionProvider>);
  expect(screen.getByRole("status").textContent).toBe("Lottie exportiert · 2 Hinweise");
  expect(screen.queryByText(result.warnings[0])).toBeNull();
  await user.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByText(result.path)).toBeTruthy();
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(result.warnings);
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Lottie-Exportbericht" }));
});

it("hides the notice after a clean result and makes no compatibility guarantee", () => {
  const { rerender } = render(<MotionProvider><LottieExportNotice result={{ ...result, warnings: ["Titel: static text"] }} /></MotionProvider>);
  expect(screen.getByRole("status").textContent).toBe("Lottie exportiert · 1 Hinweis");
  rerender(<MotionProvider><LottieExportNotice result={{ ...result, warnings: [] }} /></MotionProvider>);
  expect(screen.queryByRole("complementary", { name: "Lottie-Exporthinweise" })).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
});
