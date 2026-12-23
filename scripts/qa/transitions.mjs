export async function prepareTransitions(engineCall) {
  const first = (await engineCall("l8.snapshot")).layer.id;
  await engineCall("layer.timing", { layers: [first], out: 2 });
  await engineCall("layer.newText", { text: "Short", size: 60 });
  const second = (await engineCall("l8.snapshot")).layer.id;
  await engineCall("layer.timing", { layers: [second], in: 2, out: 2.8 });
  await engineCall("comp.setTimelineTracks", { tracks: [{ id: "main", kind: "video", name: "Main", layers: [first, second] }] });
}

export async function runTransitionsQa({ engineCall, button, click, ready, until, nextUiCheck, record, openEffectsTab }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const layers = async () => (await engineCall("l8.snapshot")).comp.layers;
  const clip = () => [...document.querySelectorAll(".timeline-track-clip")].find(item => item.textContent.trim().endsWith("Short"));
  click(button("Spuren"));
  openEffectsTab();
  click(button("Übergänge"));
  await until(() => clip() && document.querySelector(".transition-tile"));
  await record("dragging a transition from the library selects no text, lands on the cut and undoes in one step", async () => {
    const before = JSON.stringify(await layers());
    const target = clip().getBoundingClientRect();
    const pointer = (type, x, y) => window.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y }));
    const tile = button("Wischen");
    tile.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, clientX: 5, clientY: 5 }));
    assert(!document.body.dispatchEvent(new Event("selectstart", { bubbles: true, cancelable: true })), "The drag can select text");
    pointer("pointermove", target.left + 2, target.top + target.height / 2);
    await until(() => document.querySelector(".transition-drag-target"));
    pointer("pointerup", target.left + 2, target.top + target.height / 2);
    await ready();
    await until(() => document.querySelector(".clip-join"));
    assert(document.body.dispatchEvent(new Event("selectstart", { bubbles: true, cancelable: true })), "Text stays unselectable after the drag");
    assert((await layers()).some(layer => layer.transitions?.start?.kind === "wipe"), "The transition is missing in the engine");
    click(button("Rückgängig")); await ready();
    assert(JSON.stringify(await layers()) === before, "Undo left a transition behind");
    click(button("Wiederholen")); await ready();
  });
  await record("the name of a short clip stays above its transition and leaves the transition clickable", async () => {
    await until(() => document.querySelector(".clip-join"));
    const name = clip().querySelector(".timeline-clip-name");
    const [text, edges] = [name, document.querySelector(".clip-edges")].map(item => getComputedStyle(item));
    assert(Number(text.zIndex) > Number(edges.zIndex) && getComputedStyle(clip()).opacity === "1", "The transition covers the clip name");
    const join = document.querySelector(".clip-join").getBoundingClientRect();
    const box = name.getBoundingClientRect();
    const x = (Math.max(join.left, box.left) + Math.min(join.right, box.right)) / 2;
    assert(document.elementFromPoint(x, join.top + join.height / 2)?.closest(".clip-join"), "The clip name blocks the transition");
  });
  await record("the actions of the transition library stay inside the panel", async () => {
    await nextUiCheck();
    const panel = document.querySelector(".library-panel").getBoundingClientRect();
    for (const action of document.querySelectorAll(".transition-library-actions > button")) assert(action.getBoundingClientRect().right <= panel.right - 8, `${action.textContent} leaves the panel`);
  });
}
