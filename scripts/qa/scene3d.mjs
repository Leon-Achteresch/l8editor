const LONG_NUMBER = /\.\d{5,}/;

export async function runScene3dQa({ engineCall, button, click, ready, until, nextUiCheck, record }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const snapshot = () => engineCall("l8.snapshot");
  const fields = () => [...document.querySelectorAll('.property-panel input[type="number"]')];
  const expand = async () => {
    for (let depth = 0; depth < 4; depth++) {
      const closed = [...document.querySelectorAll('.property-panel .motion-disclosure-trigger[aria-expanded="false"]')];
      if (!closed.length) return;
      closed.forEach(click);
      await nextUiCheck();
    }
  };
  click([...document.querySelectorAll('.library-panel [role="tab"]')].find(tab => tab.textContent === "3D"));
  await until(() => document.querySelector(".scene3d-template"));
  await record("a 3D template adds a lit scene in one undo step", async () => {
    const before = (await snapshot()).comp.layers.length;
    click(button("3D-Titel")); await ready();
    const after = (await snapshot()).comp.layers.length;
    assert(after > before, "The template added no layer");
    click(button("Rückgängig")); await ready();
    assert((await snapshot()).comp.layers.length === before, "Undo left parts of the template behind");
    click(button("Wiederholen")); await ready();
    click(button("Umkreisen")); await ready();
  });
  await record("long 3D values show rounded and leaving a field keeps the exact value", async () => {
    await engineCall("time.set", { time: 0.7 });
    for (const layer of (await snapshot()).comp.layers) {
      click([...document.querySelectorAll(".layer-name")].find(item => item.textContent.trim() === layer.name)); await ready();
      await until(() => fields().length);
      await expand();
      const exact = JSON.stringify((await snapshot()).layer.properties);
      const long = fields().find(field => LONG_NUMBER.test(field.value));
      assert(!long, `${layer.name}: ${long?.getAttribute("aria-label")} shows ${long?.value}`);
      const [field] = fields();
      field.focus(); field.blur(); await ready();
      assert(JSON.stringify((await snapshot()).layer.properties) === exact, `${layer.name}: leaving a field changed a value`);
    }
  });
}
