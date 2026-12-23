import { isOwnedPath } from "./environment.mjs";

export async function runViewStateQa({ engineCall, dispatchDesktopCommand, button, click, input, ready, until, nextUiCheck, record }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const folder = new URLSearchParams(location.search).get("folder");
  assert(isOwnedPath(folder), "Owned view-state fixture required");
  const search = () => document.querySelector('[aria-label="Ebenen suchen"]');
  const zoom = () => document.querySelector('.layer-timeline [aria-label="Timeline-Zoom"]');
  const beforeSearch = search(), beforeZoom = zoom();
  input(beforeSearch, "Title");
  click(button("Timeline vergrößern")); await nextUiCheck();
  click(button("Timeline vergrößern"));
  await until(() => zoom().value === "3");
  await record("native Save As retains timeline controls, zoom and search", async () => {
    dispatchDesktopCommand("file.saveAs", { path: `${folder}/View State Copy.ecproj` });
    await until(() => document.querySelector('.editor-breadcrumb strong')?.textContent.includes("View State Copy.ecproj"));
    await ready();
    assert((await engineCall("l8.snapshot")).project.path.endsWith("View State Copy.ecproj"), "Save As was not completed");
    assert(search() === beforeSearch && zoom() === beforeZoom, "Save As replaced timeline controls");
    assert(search().value === "Title" && zoom().value === "3", "Save As reset timeline state");
  });
  await record("native failed project open keeps timeline state", async () => {
    dispatchDesktopCommand("file.open", { path: `${folder}/Missing View State.ecproj` });
    await until(() => document.querySelector('.editor-error'));
    await until(() => document.querySelector('.editor[aria-busy="false"]'));
    assert(search() === beforeSearch && zoom() === beforeZoom && search().value === "Title" && zoom().value === "3", "Failed open lost timeline state");
  });
  await record("native actual project replacement isolates reused composition IDs", async () => {
    dispatchDesktopCommand("file.open", { path: `${folder}/View State B.ecproj` });
    await until(() => document.body.textContent.includes("View State B.ecproj"));
    await until(() => !document.querySelector(".editor-error")); await ready();
    assert(search() !== beforeSearch && search().value === "" && zoom().value === "1", "New project reused old timeline state");
    assert(!document.querySelector('.editor-error'), "A prior open error survived successful replacement");
  });
  await record("native overview opens another valid recently used project", async () => {
    click(button("Projekte"));
    await until(() => document.querySelector('.studio-overview'));
    click(button("View State A.ecproj öffnen"));
    await until(() => !document.querySelector('.studio-overview')); await ready();
    const state = await engineCall("l8.snapshot");
    assert(state.project.path.endsWith("View State A.ecproj") && state.comp.layers[0].name === "Title", "Recent project did not open its own content");
  });
}
