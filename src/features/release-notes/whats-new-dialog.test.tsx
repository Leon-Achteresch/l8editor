import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WhatsNewDialog } from "./WhatsNewDialog";

const release = vi.hoisted(() => (version: string) => ({
  version, date: "2026-12-23", improved: [], fixed: [],
  new: [{ de: `Neues in ${version} <b>fett</b> [Link](javascript:alert)`, en: `News in ${version}` }],
}));
vi.mock("./lib/bundled-releases", () => ({ BUNDLED_RELEASES: ["1.8.0", "1.7.0", "1.6.0", "1.5.0"].map(release) }));

const shownVersions = () => screen.queryAllByRole("article").map((article) => article.getAttribute("aria-label"));

describe("what is new after an update", () => {
  beforeEach(() => localStorage.clear());

  it("shows every skipped version once and never again", async () => {
    localStorage.setItem("l8editor:seen-version", "1.5.0");
    const first = render(<WhatsNewDialog version="1.7.0" />);
    const dialog = within(await screen.findByRole("dialog", { name: "Was ist neu" }));
    expect(dialog.getByText("l8editor wurde auf Version 1.7.0 aktualisiert.")).toBeTruthy();
    expect(shownVersions()).toEqual(["Version 1.7.0", "Version 1.6.0"]);
    expect(dialog.getAllByText("23.12.2026")).toHaveLength(2);
    await userEvent.click(dialog.getByRole("button", { name: "Weiter" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    first.unmount();
    render(<WhatsNewDialog version="1.7.0" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("prints texts as plain text", async () => {
    localStorage.setItem("l8editor:seen-version", "1.6.0");
    render(<WhatsNewDialog version="1.7.0" />);
    expect(await screen.findByText("Neues in 1.7.0 <b>fett</b> [Link](javascript:alert)")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it.each(["l8editor:ui", "l8.recent-projects"])("greets users of 1.5.0, which only left %s behind", async (key) => {
    localStorage.setItem(key, "{}");
    render(<WhatsNewDialog version="1.6.0" />);
    await waitFor(() => expect(shownVersions()).toEqual(["Version 1.6.0"]));
  });
  it.each([
    ["a fresh installation", null, "1.8.0"], ["an older version than before", "1.8.0", "1.6.0"],
    ["the same version", "1.6.0", "1.6.0"], ["the browser", "1.5.0", undefined],
  ])("stays quiet in %s", async (_, seen, version) => {
    if (seen) localStorage.setItem("l8editor:seen-version", seen);
    render(<WhatsNewDialog version={version} />);
    await act(async () => { await import("./lib/bundled-releases"); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
