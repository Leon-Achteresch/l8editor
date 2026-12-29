import { beforeEach, expect, it, vi } from "vitest";
import { cleanErrors, installErrorLog, recentErrors, recordError } from "./error-log";

const NOW = 1_800_000_000_000;
beforeEach(() => localStorage.clear());

it("keeps the five latest errors, counts repeats and forgets after a day", () => {
  for (let index = 0; index < 7; index += 1) recordError(`Fehler ${index}`, NOW + index);
  recordError("Fehler 3", NOW + 5_000);
  expect(recentErrors(NOW + 5_000).map(({ message, count }) => `${message}:${count}`)).toEqual(["Fehler 2:1", "Fehler 4:1", "Fehler 5:1", "Fehler 6:1", "Fehler 3:2"]);
  expect(recentErrors(NOW + 25 * 60 * 60 * 1_000)).toEqual([]);
});

it("counts an error reported twice at the same moment once", () => {
  recordError("Doppelt", NOW);
  recordError("Doppelt", NOW + 10);
  expect(recentErrors(NOW + 10)).toEqual([{ at: NOW, message: "Doppelt", count: 1, cleaned: false }]);
});

it("never stores keys or paths and skips harmless noise", () => {
  recordError(new Error("Key sk-ant-api03-abcdef123456 in C:\\Users\\max\\a.mp4"), NOW);
  recordError("ResizeObserver loop completed with undelivered notifications.", NOW);
  const stored = localStorage.getItem("l8editor:errors") ?? "";
  expect(stored).not.toMatch(/sk-ant|max/);
  expect(recentErrors(NOW)).toHaveLength(1);
});

it("cleans entries later once the names of the project are known", () => {
  const recorded = vi.fn();
  const remove = installErrorLog(recorded);
  recordError("Comp Meier failed");
  expect(recorded).toHaveBeenCalledOnce();
  cleanErrors((text) => text.replace("Meier", "[Projektinhalt]"));
  expect(recentErrors()).toMatchObject([{ message: "Comp [Projektinhalt] failed", cleaned: true }]);
  cleanErrors(() => "zweimal");
  expect(recentErrors()[0].message).toBe("Comp [Projektinhalt] failed");
  remove();
});

it("drops quoted names from entries that stayed uncleaned for longer", () => {
  recordError("Comp 'Hochzeit Meier' failed", Date.now() - 60_000);
  cleanErrors((text) => text);
  expect(recentErrors()).toMatchObject([{ message: "Comp […] failed", cleaned: true }]);
});

it("survives broken and full storage", () => {
  localStorage.setItem("l8editor:errors", "{kaputt");
  expect(recentErrors()).toEqual([]);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("voll"); });
  expect(() => recordError("Fehler")).not.toThrow();
  expect(warn).toHaveBeenCalled();
  full.mockRestore();
  warn.mockRestore();
});

it("records uncaught errors and rejected promises until it is removed", () => {
  const remove = installErrorLog();
  window.dispatchEvent(new ErrorEvent("error", { error: new Error("Unbehandelt"), message: "Unbehandelt" }));
  const rejection = new Event("unhandledrejection");
  Object.assign(rejection, { reason: "Abgelehnt" });
  window.dispatchEvent(rejection);
  expect(recentErrors().map(({ message }) => message.split("\n")[0])).toEqual(["Error: Unbehandelt", "Abgelehnt"]);
  remove();
  window.dispatchEvent(new ErrorEvent("error", { message: "Danach" }));
  expect(recentErrors()).toHaveLength(2);
});
