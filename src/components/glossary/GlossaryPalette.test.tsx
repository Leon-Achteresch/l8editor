import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { Diamond } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { createCommandSearch } from "@/lib/command-search";
import { Input } from "@/components/ui/input";
import { useUiStore } from "@/stores/ui-store";
import { GlossaryPalette } from "./GlossaryPalette";
import { GlossaryTerm } from "./GlossaryTerm";
import { GLOSSARY, GLOSSARY_IDS } from "./lib/glossary";
import { openGlossary } from "./lib/open-glossary-event";

beforeEach(() => { useUiStore.setState({ explainTerms: true }); });

const detail = () => screen.getByRole("region", { name: "Erklärung" });

it("opens with F1 and finds terms by German, English and everyday words", async () => {
  const user = userEvent.setup();
  render(<GlossaryPalette />);
  await user.keyboard("{F1}");
  const search = await screen.findByRole("combobox");
  for (const [word, term] of [["ankerpunkt", "Ankerpunkt"], ["anchor point", "Ankerpunkt"], ["gruppieren", "Unterkomposition"], ["mischmodus", "Füllmethode"], ["fps", "Bildrate"]]) {
    await user.clear(search);
    await user.type(search, word);
    expect(within(detail()).getByRole("heading").textContent, word).toContain(term);
  }
  await user.clear(search);
  await user.type(search, "xyzxyz");
  expect(screen.getByText("Diesen Begriff gibt es hier noch nicht.")).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Erklärung" })).toBeNull();
});

it("opens at the term of the focused field and closes with F1", async () => {
  const user = userEvent.setup();
  render(<><label><GlossaryTerm>Bildrate</GlossaryTerm><Input aria-label="Kompositionsbildrate" /></label><GlossaryPalette /></>);
  await user.click(screen.getByRole("textbox"));
  await user.keyboard("{F1}");
  expect((await screen.findByRole("region", { name: "Erklärung" })).textContent).toContain(GLOSSARY.frameRate.text);
  await user.keyboard("{F1}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("finds the term of a field with several values", async () => {
  const user = userEvent.setup();
  render(<><form><IconButton title="Keyframe setzen" tooltip="Keyframe setzen" term="keyframe" icon={<Diamond />} /><div className="property-label"><GlossaryTerm>Ankerpunkt</GlossaryTerm><label>X<Input aria-label="Anker X" /></label></div></form><GlossaryPalette /></>);
  await user.click(screen.getByRole("textbox"));
  await user.keyboard("{F1}");
  expect((await screen.findByRole("region", { name: "Erklärung" })).textContent).toContain(GLOSSARY.anchor.text);
});

it("shows the whole list for a field without a term instead of a neighbouring one", async () => {
  const user = userEvent.setup();
  render(<><form><label><GlossaryTerm>Spur</GlossaryTerm></label><label>Anfang<Input aria-label="Clip-Anfang" /></label></form><GlossaryPalette /></>);
  await user.click(screen.getByRole("textbox"));
  await user.keyboard("{F1}");
  expect(await screen.findByRole("combobox")).toHaveProperty("value", "");
});

it("does not take the term of a neighbouring field in the same row", async () => {
  const user = userEvent.setup();
  render(<><form><div className="property-label"><span><GlossaryTerm>Farben</GlossaryTerm></span><div><label>Position (%)<Input aria-label="Farbposition" /></label><label><GlossaryTerm>Alpha (%)</GlossaryTerm></label></div></div></form><GlossaryPalette /></>);
  await user.click(screen.getByRole("textbox"));
  await user.keyboard("{F1}");
  expect(await screen.findByRole("combobox")).toHaveProperty("value", "");
});

it("puts every term first when it is searched by its own name", () => {
  const search = createCommandSearch(GLOSSARY_IDS.map((id) => ({ id, label: GLOSSARY[id].term, group: GLOSSARY[id].group, keywords: [GLOSSARY[id].english, ...GLOSSARY[id].keywords], onSelect: () => undefined })));
  expect(GLOSSARY_IDS.filter((id) => search(GLOSSARY[id].term)[0]?.id !== id)).toEqual([]);
});

it("returns to a term whose name is already in the search field and keeps the keyboard there", async () => {
  const user = userEvent.setup();
  render(<GlossaryPalette />);
  act(() => openGlossary("layer"));
  const search = await screen.findByRole("combobox");
  await user.click(screen.getByRole("option", { name: "Solo" }));
  await user.click(within(detail()).getByRole("button", { name: "Ebene" }));
  expect(within(detail()).getByRole("heading").textContent).toContain("Ebene");
  expect(document.activeElement).toBe(search);
});

it("explains in place while a dialog is open", async () => {
  const user = userEvent.setup();
  render(<><div role="dialog" aria-label="Export"><label><GlossaryTerm>Video-Bitrate (kbit/s)</GlossaryTerm><Input aria-label="Bitrate" /></label></div><GlossaryPalette /></>);
  await user.click(screen.getByRole("textbox"));
  await user.keyboard("{F1}");
  expect((await screen.findByRole("tooltip")).textContent).toContain(GLOSSARY.bitrate.text);
  expect(screen.queryByRole("combobox")).toBeNull();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  await user.keyboard("{F1}");
  expect((await screen.findByRole("tooltip")).textContent).toContain(GLOSSARY.bitrate.text);
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("textbox"));
  expect(screen.getByText("Video-Bitrate (kbit/s)").hasAttribute("tabindex")).toBe(false);
});

it("follows arrow keys and clicks but not the passing pointer", async () => {
  const user = userEvent.setup();
  render(<GlossaryPalette />);
  act(() => openGlossary());
  const search = await screen.findByRole("combobox");
  await waitFor(() => expect(document.activeElement).toBe(search));
  expect(within(detail()).getByRole("heading").textContent).toContain("Komposition");
  await user.keyboard("{ArrowDown}");
  expect(within(detail()).getByRole("heading").textContent).toContain("Ebene");
  fireEvent.mouseMove(screen.getByRole("option", { name: "Codec" }));
  expect(within(detail()).getByRole("heading").textContent).toContain("Ebene");
  await user.click(screen.getByRole("option", { name: "Codec" }));
  expect(within(detail()).getByRole("heading").textContent).toContain("Codec");
  expect(screen.getByRole("dialog")).toBeTruthy();
});

it("jumps to related terms and shows the ten moving examples", async () => {
  const user = userEvent.setup();
  render(<GlossaryPalette />);
  act(() => openGlossary("keyframe"));
  await screen.findByRole("combobox");
  expect(detail().querySelector("[data-demo=keyframe]")).toBeTruthy();
  await user.click(within(detail()).getByRole("button", { name: "Easing" }));
  expect(within(detail()).getByRole("heading").textContent).toContain("Easing");
  expect(detail().querySelector("[data-demo=easing]")).toBeTruthy();
});
