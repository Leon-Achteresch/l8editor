import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Settings } from "lucide-react";
import { beforeEach, expect, it, vi } from "vitest";
import { IconButton } from "@/components/interaction/IconButton";
import { useUiStore } from "@/stores/ui-store";
import { GlossaryTerm } from "./GlossaryTerm";
import { GLOSSARY } from "./lib/glossary";
import { OPEN_GLOSSARY_EVENT } from "./lib/open-glossary-event";

beforeEach(() => { useUiStore.setState({ explainTerms: true }); });

it("explains a known term after the pointer rests on it, with English name and Canva comparison", async () => {
  render(<GlossaryTerm>Ankerpunkt</GlossaryTerm>);
  await userEvent.setup().hover(screen.getByText("Ankerpunkt"));
  expect(screen.queryByRole("tooltip")).toBeNull();
  const { textContent } = await screen.findByRole("tooltip");
  expect(textContent).toContain("Anchor Point");
  expect(textContent).toContain(GLOSSARY.anchor.text);
  expect(textContent).toContain(GLOSSARY.anchor.canva);
});

it("stays closed when the pointer only passes by", async () => {
  vi.useFakeTimers();
  try {
    render(<><GlossaryTerm>Ankerpunkt</GlossaryTerm><GlossaryTerm>Skalierung</GlossaryTerm></>);
    for (let round = 0; round < 10; round++) {
      for (const label of ["Ankerpunkt", "Skalierung"]) {
        const term = screen.getByText(label);
        fireEvent.pointerMove(term, { pointerType: "mouse" });
        await act(() => vi.advanceTimersByTimeAsync(60));
        fireEvent.pointerLeave(term, { pointerType: "mouse" });
      }
    }
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(screen.queryByRole("tooltip")).toBeNull();
  } finally { vi.useRealTimers(); }
});

it("finds terms with a unit and leaves unknown labels alone", () => {
  render(<><GlossaryTerm>Bildrate (fps)</GlossaryTerm><GlossaryTerm>Mein Rechteck</GlossaryTerm></>);
  expect(screen.getByText("Bildrate (fps)").dataset.term).toBe("frameRate");
  expect(screen.getByText("Mein Rechteck").dataset.term).toBeUndefined();
  expect(screen.getByText("Mein Rechteck").getAttribute("title")).toBe("Mein Rechteck");
});

it("adds the explanation to icon button tooltips on keyboard focus", async () => {
  const user = userEvent.setup();
  render(<IconButton title="Schüchtern" tooltip="Schüchtern" term="shy" icon={<Settings />} />);
  await user.tab();
  const tooltip = await screen.findByRole("tooltip");
  expect(tooltip.textContent).toContain(GLOSSARY.shy.text);
});

it("shows no explanations once they are switched off", async () => {
  useUiStore.setState({ explainTerms: false });
  const user = userEvent.setup();
  render(<><GlossaryTerm>Ankerpunkt</GlossaryTerm><IconButton title="Solo: Text" tooltip="Solo" term="solo" icon={<Settings />} /></>);
  await user.tab();
  expect((await screen.findByRole("tooltip")).textContent).toBe("Solo: Text");
  await user.hover(screen.getByText("Ankerpunkt"));
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(document.body.textContent).not.toContain(GLOSSARY.anchor.text);
});

it("shows no explanation where the caller rules a term out", () => {
  render(<GlossaryTerm id={null}>Raster</GlossaryTerm>);
  expect(screen.getByText("Raster").dataset.term).toBeUndefined();
});

it("explains in place on touch while a dialog is open", async () => {
  const opened = vi.fn();
  window.addEventListener(OPEN_GLOSSARY_EVENT, opened);
  render(<div role="dialog" aria-label="Vektorisieren"><GlossaryTerm>Schwellwert</GlossaryTerm></div>);
  fireEvent(screen.getByText("Schwellwert"), new PointerEvent("click", { bubbles: true, cancelable: true, pointerType: "touch" }));
  expect((await screen.findByRole("tooltip")).textContent).toContain(GLOSSARY.threshold.text);
  expect(opened).not.toHaveBeenCalled();
  window.removeEventListener(OPEN_GLOSSARY_EVENT, opened);
});

it("opens the glossary on touch but keeps the action of a surrounding button", () => {
  const opened = vi.fn();
  const action = vi.fn();
  window.addEventListener(OPEN_GLOSSARY_EVENT, opened);
  render(<><GlossaryTerm>Bildrate</GlossaryTerm><div role="menuitem" onClick={action}><GlossaryTerm>Kamera</GlossaryTerm></div></>);
  const tap = () => new PointerEvent("click", { bubbles: true, cancelable: true, pointerType: "touch" });
  fireEvent(screen.getByText("Bildrate"), tap());
  expect(opened).toHaveBeenCalledOnce();
  fireEvent(screen.getByText("Kamera"), tap());
  expect(opened).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledOnce();
  window.removeEventListener(OPEN_GLOSSARY_EVENT, opened);
});
