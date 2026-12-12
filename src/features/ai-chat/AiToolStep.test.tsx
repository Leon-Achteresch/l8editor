import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AiToolStep } from "./AiToolStep";

const call = { type: "tool_use" as const, id: "a", name: "render_preview", input: {} };

it("shows the preview image of a finished step as a thumbnail", () => {
  render(<AiToolStep call={call} result={{ type: "tool_result", tool_use_id: "a", content: "{\"width\":768}", image: "iVBORw0KGgo=" }} />);
  const preview = screen.getByRole("img", { name: "Vorschau von render_preview" });
  expect(preview.getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");
});

it("shows no thumbnail without an image", () => {
  render(<AiToolStep call={call} result={{ type: "tool_result", tool_use_id: "a", content: "{\"width\":768}" }} />);
  expect(screen.queryByRole("img", { name: /Vorschau/ })).toBeNull();
});
