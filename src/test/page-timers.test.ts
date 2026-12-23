import { expect, it, vi } from "vitest";
import { trackPageTimers } from "./page-timers";

it("stops the timers that are still running when the page closes", async () => {
  const closePage = trackPageTimers();
  const late = vi.fn();
  setTimeout(late, 5);
  setInterval(late, 5);
  closePage();
  await new Promise((done) => setTimeout(done, 30));
  expect(late).not.toHaveBeenCalled();
});

it("keeps timers running while the page is open", async () => {
  const closePage = trackPageTimers();
  const work = vi.fn();
  setTimeout(work, 5);
  await vi.waitFor(() => expect(work).toHaveBeenCalledOnce());
  closePage();
});
