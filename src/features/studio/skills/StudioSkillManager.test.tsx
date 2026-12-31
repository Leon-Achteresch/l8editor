import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useStudioSkills } from "./lib/skills-store";
import { StudioSkillManager } from "./StudioSkillManager";
import { StudioSkillSuggestion } from "./StudioSkillSuggestion";

const { invoke, toast } = vi.hoisted(() => ({ invoke: vi.fn(), toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@tauri-apps/api/core", async (original) => ({ ...await original<typeof import("@tauri-apps/api/core")>(), invoke }));
vi.mock("@/lib/toast", () => ({ toast }));

const LINK = "https://github.com/acme/skills/tree/main/skills/takt";
const skill = { name: "takt", description: "Text im Takt", files: 1, url: LINK, commit: "abcdef123456", license: "MIT", installed: 1, enabled: true };
const preview = { id: "p", name: "takt", description: "Text im Takt", url: LINK, commit: "abcdef123456", license: null, files: [{ path: "SKILL.md", text: "# Takt\nKurz." }], skipped: ["demo.gif"], installed: false, changes: [] };
let replies: Record<string, unknown>;
const calls = () => invoke.mock.calls.map(([command]) => command);

beforeEach(() => {
  replies = { studio_skills: [], studio_skill_preview: { skill: preview, choices: [] }, studio_skill_add: skill, studio_skill_enable: { ...skill, enabled: false }, studio_skill_remove: null };
  invoke.mockReset().mockImplementation(async (command: string) => replies[command]);
  Object.values(toast).forEach((show) => show.mockReset());
  useStudioSkills.setState(useStudioSkills.getInitialState(), true);
});

it("shows the full text and the missing licence before it adds a skill, and connects only on a click", async () => {
  const user = userEvent.setup();
  render(<StudioSkillManager />);
  act(() => useStudioSkills.getState().setOpen(true));
  const dialog = await screen.findByRole("dialog", { name: "Skills" });
  expect(dialog.textContent).toContain("Er führt nichts aus und gibt ihr keine neuen Rechte.");
  await user.type(within(dialog).getByRole("textbox"), "github.com/acme/skills/tree/main/skills/takt");
  expect(calls()).toEqual(["studio_skills"]);
  await user.click(within(dialog).getByRole("button", { name: "Ansehen" }));
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_preview", { source: LINK });
  expect((await screen.findByRole("region", { name: "Vollständiger Text" })).textContent).toContain("# Takt");
  expect(screen.getByText(/^Keine angegeben/)).toBeTruthy();
  expect(calls()).not.toContain("studio_skill_add");
  await user.click(screen.getByRole("button", { name: "Hinzufügen" }));
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_add", { preview: "p" });
  expect(await screen.findByRole("switch", { name: "takt benutzen" })).toBeTruthy();
});

it("lets the user choose when a source holds several skills", async () => {
  const user = userEvent.setup();
  replies.studio_skill_preview = { skill: null, choices: [{ name: "takt", source: LINK }, { name: "farbe", source: `${LINK}2` }] };
  render(<StudioSkillManager />);
  act(() => useStudioSkills.getState().setOpen(true));
  await user.type(await screen.findByRole("textbox"), "https://github.com/acme/skills{Enter}");
  await screen.findByRole("dialog", { name: "Welchen Skill?" });
  replies.studio_skill_preview = { skill: preview, choices: [] };
  await user.click(screen.getByRole("button", { name: "takt" }));
  await screen.findByRole("dialog", { name: "takt" });
  await user.click(screen.getByRole("button", { name: "Zurück" }));
  expect(screen.getByRole("button", { name: "farbe" })).toBeTruthy();
});

it("searches the web only on a click, keeps the hits while the user looks around and says what is left out", async () => {
  const user = userEvent.setup();
  replies.studio_skills = [skill];
  replies.studio_skill_find = { repositories: [{ repository: "acme/skills", description: "Text und Schnitt", stars: 1234, license: null, updated: "2026-12-12", url: "https://github.com/acme/skills" }], message: "GitHub hat nur einen Teil geliefert." };
  replies.studio_skill_preview = { skill: null, choices: [{ name: "farbe", description: "Farben angleichen", folder: "skills/farbe", source: `${LINK}2` }], more: 12 };
  render(<StudioSkillManager />);
  act(() => useStudioSkills.getState().setOpen(true));
  await user.type(await screen.findByRole("textbox"), "motion");
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByText(/schickt nur dein Suchwort an GitHub/)).toBeTruthy();
  expect(calls()).toEqual(["studio_skills"]);
  await user.click(screen.getByRole("button", { name: "Im Web suchen" }));
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_find", { text: "motion" });
  const found = await screen.findByRole("region", { name: "Auf GitHub zu „motion“" });
  expect(found.textContent).toContain("1.234 · Lizenz unklar · geändert 12.12.2026");
  expect(found.textContent).toContain("nur einen Teil");
  await user.click(within(found).getByRole("button", { name: /acme\/skills/ }));
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_preview", { source: "https://github.com/acme/skills" });
  const dialog = await screen.findByRole("dialog", { name: "Welchen Skill?" });
  expect(dialog.textContent).toContain("liegen 13 Skills");
  expect(dialog.textContent).toContain("Farben angleichen");
  expect(dialog.textContent).toContain("Und 12 weitere.");
  await user.click(screen.getByRole("button", { name: "Zurück" }));
  expect(await screen.findByRole("region", { name: "Auf GitHub zu „motion“" })).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("motion");
});

it("shows only the differences of an update, says when nothing is new, switches off and removes", async () => {
  const user = userEvent.setup();
  replies.studio_skills = [skill];
  replies.studio_skill_update = { ...preview, installed: true };
  render(<StudioSkillManager />);
  act(() => useStudioSkills.getState().setOpen(true));
  await user.click(await screen.findByRole("button", { name: "takt aktualisieren" }));
  await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Dieser Skill ist auf dem neuesten Stand."));
  replies.studio_skill_update = { ...preview, installed: true, changes: [{ path: "SKILL.md", kind: "changed", before: "# Takt\nLang.", after: "# Takt\nKurz." }] };
  await user.click(screen.getByRole("button", { name: "takt aktualisieren" }));
  const text = await screen.findByRole("region", { name: "Unterschiede" });
  expect([...text.querySelectorAll("[data-kind=removed], [data-kind=added]")].map((line) => line.textContent?.trim())).toEqual(["−Lang.", "+Kurz."]);
  await user.click(screen.getByRole("button", { name: "Zurück" }));
  await user.click(await screen.findByRole("switch", { name: "takt benutzen" }));
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_enable", { name: "takt", enabled: false });
  await user.click(screen.getByRole("button", { name: "takt entfernen" }));
  await waitFor(() => expect(screen.queryByRole("switch")).toBeNull());
});

it("keeps a suggestion of the AI a suggestion until the user looks and adds", async () => {
  const user = userEvent.setup();
  render(<><StudioSkillSuggestion source={LINK} reason="Passt zum Schnitt" /><StudioSkillSuggestion source="C:/Windows" reason="" /><StudioSkillManager /></>);
  expect(screen.getByText("Passt zum Schnitt")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "Ansehen" })).toHaveLength(1);
  expect(calls()).not.toContain("studio_skill_preview");
  await user.click(screen.getByRole("button", { name: "Ansehen" }));
  await user.click(await screen.findByRole("button", { name: "Hinzufügen" }));
  expect(await screen.findByText("Hinzugefügt")).toBeTruthy();
});
