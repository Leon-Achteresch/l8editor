import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { BrandLogo } from "./BrandLogo";

afterEach(cleanup);

it("names the brand once and displays the product descriptor", () => {
  const { container } = render(<BrandLogo />);
  expect(screen.getByLabelText("l8 editor")).toBeTruthy();
  expect(screen.getByText("Motion studio")).toBeTruthy();
  const image = container.querySelector("img");
  expect(image?.getAttribute("src")).toBe("/brand/l8-editor.svg");
  expect(image?.getAttribute("alt")).toBe("");
});

it("preserves the accessible brand name in the compact variant", () => {
  render(<BrandLogo compact />);
  expect(screen.getByLabelText("l8 editor")).toBeTruthy();
  expect(screen.queryByText("Motion studio")).toBeNull();
});
