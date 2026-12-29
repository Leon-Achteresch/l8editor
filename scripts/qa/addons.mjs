const NEEDS_MEDIA = new Set(["Vorher-Nachher", "Bild-Karussell", "Zoom auf Details"]);
const FORMATS = [["9:16", 1080, 1920], ["4:5", 1080, 1350], ["1:1", 1080, 1080], ["16:9", 1920, 1080]];
const EDITED = "Zähler";

export async function runAddonsQa({ engineCall, button, click, input, ready, until, record }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const comp = async () => (await engineCall("l8.snapshot")).comp;
  const picture = async (time) => (await engineCall("l8.frame", { time, maxSide: 160 })).src;
  const cards = () => [...document.querySelectorAll(".library-panel .addon-card")];
  const dialog = () => document.querySelector(".addon-dialog");
  const submit = () => dialog().querySelector('[type="submit"]');
  const open = async (name) => {
    click(cards().find((card) => card.textContent === name));
    await until(() => dialog()?.querySelector(".addon-preview canvas:not([hidden])"));
    assert(!dialog().querySelector('[role="alert"]'), `${name}: ${dialog().querySelector('[role="alert"]')?.textContent}`);
  };
  const close = async () => {
    (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await until(() => !dialog());
  };
  const apply = async () => { click(submit()); await until(() => !dialog()); await ready(); };
  const undo = async (expected, message) => {
    click(button("Rückgängig")); await ready();
    assert(JSON.stringify(await comp()) === expected, message);
  };

  click([...document.querySelectorAll('.library-panel [role="tab"]')].find((tab) => tab.textContent === "Add-ons"));
  await until(() => cards().length > 0);
  const names = cards().map((card) => card.textContent);
  const original = JSON.stringify(await comp());

  await record("add-on search finds, reports nothing found and resets", async () => {
    const search = document.querySelector('[aria-label="Add-ons suchen"]');
    input(search, EDITED); await until(() => cards().some((card) => card.textContent === EDITED) && cards().length < names.length);
    input(search, "not-a-real-addon-qa"); await until(() => document.querySelector(".addons-empty"));
    click(button("Alle anzeigen")); await until(() => cards().length === names.length);
  });
  await record("a missing text blocks the add-on and closing it leaves the project alone", async () => {
    await open(EDITED);
    input(dialog().querySelector("input"), "");
    await until(() => submit().disabled && dialog().textContent.includes("Es fehlt noch: Zahl."));
    await close();
    assert(JSON.stringify(await comp()) === original, "The closed dialog edited the project");
  });
  for (const name of names) await record(`${name} previews${NEEDS_MEDIA.has(name) ? " and asks for its media" : ", inserts and undoes in one step"}`, async () => {
    await open(name);
    if (NEEDS_MEDIA.has(name)) {
      assert(submit().disabled && dialog().textContent.includes("Es fehlt noch:"), "The add-on can be inserted without media");
      await close();
      return;
    }
    await apply();
    const known = new Set(JSON.parse(original).layers.map((layer) => layer.id));
    const added = (await comp()).layers.filter((layer) => !known.has(layer.id));
    assert(added.length === 1, `Expected one new layer, got ${added.length}`);
    const middle = (added[0].in + added[0].out) / 2;
    const shown = await picture(middle);
    await engineCall("layer.setSwitch", { layers: [added[0].id], switch: "video", value: false });
    assert(await picture(middle) !== shown, "The add-on is invisible in the picture");
    await engineCall("edit.undo");
    await undo(original, "Undo left traces of the add-on");
  });
  for (const [format, width, height] of FORMATS) await record(`an add-on becomes its own ${format} video`, async () => {
    await open(EDITED); click(button(format));
    await until(() => submit().textContent.includes("Video erstellen") && dialog().textContent.includes(`${width} × ${height}`));
    await apply();
    const created = await comp();
    assert(created.id !== JSON.parse(original).id && created.width === width && created.height === height, `Wrong video: ${created.width} × ${created.height}`);
    await undo(original, "Undo did not return to the previous composition");
  });
  await record("an inserted add-on opens with its values and changes in one step", async () => {
    await open(EDITED); await apply();
    const inserted = JSON.stringify(await comp());
    click(button("Anpassen"));
    await until(() => dialog()?.querySelector(".addon-preview canvas:not([hidden])"));
    input(dialog().querySelector("input"), "25.000");
    await until(() => !submit().disabled && submit().textContent.includes("Übernehmen"));
    await apply();
    assert(JSON.stringify(await comp()) !== inserted, "The change did not reach the project");
    await undo(inserted, "Undo did not restore the inserted add-on");
    await undo(original, "Undo left traces of the add-on");
  });
}
