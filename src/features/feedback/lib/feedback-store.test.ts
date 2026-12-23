import { beforeEach, expect, it } from "vitest";
import { EMPTY_DRAFT, useFeedbackStore } from "./feedback-store";

const store = useFeedbackStore.getState;
beforeEach(() => useFeedbackStore.setState({ drafts: [], formId: null, request: null, screenshots: {}, sendingId: null }));

it("gives every form its own identity but returns to an unsent one", () => {
  store().openForm();
  const first = store().formId ?? "";
  store().edit(first, { description: "A" });
  store().closeForm();
  store().openForm();
  expect(store().formId).toBe(first);
  store().update(first, { state: "sent", url: "x" });
  store().openForm();
  expect(store().formId).not.toBe(first);
  store().edit(store().formId ?? "", { description: "B" });
  expect(new Set(store().drafts.map((stored) => stored.submission)).size).toBe(2);
});

it("drops sent and empty drafts before unsent ones", () => {
  store().edit("alt", { description: "Ungesendet" });
  for (const id of ["a", "b", "c", "d"]) { store().adopt(id, { ...EMPTY_DRAFT, description: id }); store().update(id, { state: "sent" }); }
  store().adopt("neu", { ...EMPTY_DRAFT, description: "Neu" });
  expect(store().drafts.map(({ id }) => id)).toEqual(["alt", "b", "c", "d", "neu"]);
});
