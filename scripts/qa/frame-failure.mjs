import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { CompositionFrame } from "../../src/editor/viewer/CompositionFrame";

export async function runFrameFailureQa({ engineCall, record, until, invoke, restorePreview }) {
  const fixture = document.createElement("section");
  fixture.id = "qa-frame-failure";
  fixture.style.cssText = "position:fixed;bottom:48px;left:80px;width:280px;height:160px;z-index:1000;background:black;border:1px solid var(--l8-border)";
  document.body.append(fixture);
  const root = createRoot(fixture);
  root.render(createElement(CompositionFrame, { frame: "data:image/png;base64,broken" }));
  await record("native PNG decoder failure is visible instead of a broken preview", async () => {
    await until(() => fixture.querySelector('[role="alert"]'));
    if (fixture.querySelector("img")) throw new Error("Broken preview image is still visible");
  });
  if (new URLSearchParams(location.search).has("showError")) {
    await restorePreview();
    await invoke("benchmark_progress", { result: { frameErrorReady: true } });
    await new Promise(() => {});
  }
  await record("native preview recovers when a valid PNG replaces the failed source", async () => {
    const frame = await engineCall("l8.frame", { time: 0, maxSide: 256 });
    root.render(createElement(CompositionFrame, { frame: frame.src }));
    await until(() => fixture.querySelector("img")?.complete && fixture.querySelector("img")?.naturalWidth > 0);
    if (fixture.querySelector('[role="alert"]')) throw new Error("Old preview error survived a valid image");
  });
}
