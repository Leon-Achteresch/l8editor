export async function runVectorQa({ engineCall, button, click, input, ready, until, nextUiCheck, record }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const field = axis => document.querySelector(`.property-panel [aria-label="Position ${axis}"]`);
  const position = async () => (await engineCall("prop.get", { path: "transform/position" })).value;
  const submit = () => field("X").closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  const original = await position();
  await until(() => field("Z"));
  await record("native vector axis navigation keeps incomplete edits local", async () => {
    field("X").focus(); input(field("X"), ""); await nextUiCheck();
    field("Y").focus(); input(field("Y"), "210.5"); await nextUiCheck();
    assert(field("X").value === "" && field("Y").value === "210.5", "Moving between axes lost the draft");
    assert(JSON.stringify(await position()) === JSON.stringify(original), "Axis navigation partially saved the vector");
    submit(); await nextUiCheck();
    assert(document.querySelector('.property-panel [role="alert"]'), "Incomplete vector has no feedback");
    assert(JSON.stringify(await position()) === JSON.stringify(original), "Incomplete vector changed the engine");
    field("Y").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await until(() => !document.querySelector('.property-panel [role="alert"]'));
    assert(["X", "Y", "Z"].every((axis, i) => Number(field(axis).value) === original[i]), "Escape did not restore all axes");
  });
  await record("native vector saves all three axes atomically and retains the focused input", async () => {
    const control = field("Z");
    for (const [axis, value] of [["X", "-120.25"], ["Y", "210.5"], ["Z", "32"]]) {
      field(axis).focus(); input(field(axis), value); await nextUiCheck();
    }
    assert(JSON.stringify(await position()) === JSON.stringify(original), "Moving to the next axis committed early");
    submit(); await ready();
    assert(JSON.stringify(await position()) === JSON.stringify([-120.25, 210.5, 32]), "Combined vector was not saved");
    assert(field("Z") === control && document.activeElement === control, "Vector update replaced or blurred the focused input");
    click(button("Rückgängig")); await ready();
    assert(JSON.stringify(await position()) === JSON.stringify(original), "One Undo did not restore all axes");
    click(button("Wiederholen")); await ready();
    assert(JSON.stringify(await position()) === JSON.stringify([-120.25, 210.5, 32]), "Vector Redo failed");
  });
  await record("native repeated submit and blur do not create duplicate vector history entries", async () => {
    submit(); submit(); field("X").focus(); field("X").blur(); await nextUiCheck(); await ready();
    click(button("Rückgängig")); await ready();
    assert(JSON.stringify(await position()) === JSON.stringify(original), "Unchanged submit or blur added a history entry");
  });
}
