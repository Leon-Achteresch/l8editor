export async function runSmallTextQa({ engineCall, button, click, ready, until, nextUiCheck, record }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const documentValue = async () => {
    const state = await engineCall("l8.snapshot");
    const find = node => node?.path === "text/sourceText" ? node : node?.children?.map(find).find(Boolean);
    return find(state.layer.properties).document;
  };
  await record("native creation menu fits initial text inside a tiny composition", async () => {
    click(button("Neue Ebene"));
    await until(() => document.querySelector('[role="menuitem"]'));
    click([...document.querySelectorAll('[role="menuitem"]')].find(item => item.textContent.trim() === "Text"));
    await ready();
    const value = await documentValue();
    assert(value.size === 9, "Creation menu overrides the composition-aware text size");
    assert((await engineCall("l8.snapshot")).comp.layers.length === 1, "Creation menu duplicated text");
    const frame = await engineCall("l8.frame", { time: 0, maxSide: 256 });
    const image = new Image(); image.src = frame.src; await image.decode();
    const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext("2d"); context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let ink = 0, edge = 0;
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      const index = (y * canvas.width + x) * 4;
      if (!pixels[index + 3] || Math.max(pixels[index], pixels[index + 1], pixels[index + 2]) < 32) continue;
      ink++;
      if (x < 2 || y < 2 || x >= canvas.width - 2 || y >= canvas.height - 2) edge++;
    }
    assert(ink > 0 && edge === 0, "Initial text is invisible or clipped at an image edge");
    click(button("Rückgängig")); await ready();
    assert((await engineCall("l8.snapshot")).comp.layers.length === 0, "Text creation is not one Undo step");
    click(button("Wiederholen")); await ready();
    click([...document.querySelectorAll('.layer-name')].find(item => item.textContent.trim() === "Text")); await ready();
    assert((await documentValue()).size === 9, "Text Redo changed its initial size");
  });
  await record("native Canvas text creation uses the same small-composition default", async () => {
    click(button("Werkzeuge"));
    await until(() => document.querySelector('[role="menuitemradio"][aria-label="Text"]'));
    click(document.querySelector('[role="menuitemradio"][aria-label="Text"]'));
    await until(() => !document.querySelector('[role="menu"]'));
    const stage = document.querySelector('.canvas-stage').getBoundingClientRect();
    document.querySelector('.canvas-viewport').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, clientX: stage.left + stage.width / 16, clientY: stage.top + stage.height * 5 / 6 }));
    await until(() => document.querySelector('.canvas-text-editor'));
    await nextUiCheck();
    document.querySelector('.canvas-text-editor').dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    await until(() => !document.querySelector('.canvas-text-editor'));
    assert((await engineCall("l8.snapshot")).comp.layers.length === 2 && (await documentValue()).size === 9, "Canvas creation differs from menu default");
    click(button("Rückgängig")); await ready();
    assert((await engineCall("l8.snapshot")).comp.layers.length === 1, "Canvas creation did not undo atomically");
  });
  await record("native project thumbnail refreshes after composition content edits", async () => {
    const thumbnail = () => document.querySelector('.project-item-preview img');
    const hasInk = async () => {
      const target = thumbnail();
      if (!target?.complete || !target.naturalWidth) return false;
      const image = new Image(); image.src = target.src; await image.decode();
      const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height;
      const context = canvas.getContext("2d"); context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value, index) => index % 4 !== 3 && value > 32);
    };
    const start = performance.now();
    while (performance.now() - start < 5000) { if (await hasInk()) return; await nextUiCheck(); }
    assert(false, "Project thumbnail still shows the initial empty composition");
  });
}
