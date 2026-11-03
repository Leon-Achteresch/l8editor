export async function runNavigationQa({ engineCall, button, click, input, ready, until, nextUiCheck, record, paletteCommand, currentWindow }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const press = (key, options = {}) => {
    const target = document.activeElement ?? document;
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
    target.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, ...options }));
  };
  const palette = () => document.querySelector('.command-palette-layer:not([inert]) .command-palette');
  const close = async () => { press("Escape"); await until(() => !palette()); };
  const open = async () => { button("Befehle suchen …").focus(); click(button("Befehle suchen …")); await until(() => document.activeElement === document.querySelector('.command-palette-input')); };
  const viewer = document.querySelector('.canvas-stage');
  const comp = (await engineCall("l8.snapshot")).comp.id;
  await record("command search handles no matches, whitespace and a disabled command", async () => {
    await open(); const search = document.querySelector('.command-palette-input');
    input(search, "__unbekannt_🌿__"); await until(() => palette().textContent.includes("Keine passenden Befehle gefunden."));
    press("Enter"); await nextUiCheck(); assert(palette(), "Empty query executed a command");
    input(search, "   "); await until(() => palette().querySelectorAll('[role="option"]').length > 0);
    const disabled = palette().querySelector('[aria-disabled="true"]');
    if (disabled) { disabled.click(); await nextUiCheck(); assert(palette(), "Disabled command closed search"); }
    await close(); assert(document.activeElement === button("Befehle suchen …"), "Search did not restore focus");
  });
  await record("shortcut repeat and composing events retain the command search", async () => {
    await open(); const search = document.querySelector('.command-palette-input');
    for (const flag of ["repeat", "isComposing"]) {
      press("p", { ctrlKey: true, shiftKey: true, [flag]: true }); await nextUiCheck();
      assert(document.querySelector('.command-palette-input') === search, `${flag} closed the command search`);
    }
    for (let count = 0; count < 12; count++) press("ArrowDown");
    assert(search.getAttribute("aria-activedescendant") && document.getElementById(search.getAttribute("aria-activedescendant")), "Keyboard cursor lost its option");
    await close();
  });
  await record("category keyboard navigation stays inside the command dialog", async () => {
    await open(); const search = document.querySelector('.command-palette-input');
    press("Tab"); await nextUiCheck();
    assert(document.activeElement === search, "Tab lost the command input");
    assert(palette().querySelector('[data-command-categories] [aria-pressed="true"]')?.textContent !== "Alle", "Tab did not change scope");
    press("Tab", { shiftKey: true }); press("Escape"); await until(() => !palette());
  });
  await record("composition dialog isolates global search and editing shortcuts", async () => {
    await paletteCommand("comp.new", "Neue Komposition");
    await until(() => document.querySelector('[role="dialog"][aria-label="Neue Komposition"]') || document.querySelector('.composition-create-dialog'));
    const dialog = document.querySelector('[role="dialog"]');
    press("p", { ctrlKey: true, shiftKey: true }); await nextUiCheck();
    assert(!palette() && document.querySelector('[role="dialog"]') === dialog, "Search opened over composition dialog");
    press("Escape"); await until(() => !document.querySelector('[role="dialog"]')); await ready();
    assert((await engineCall("l8.snapshot")).comp.id === comp, "Cancelled dialog changed composition");
  });
  await record("unknown hash route offers a German return path and preserves the viewer", async () => {
    location.hash = "/qa-unknown-route";
    await until(() => [...document.querySelectorAll('h1')].some(item => item.textContent === "Seite nicht gefunden"));
    const link = [...document.querySelectorAll('a')].find(item => item.textContent === "Zum Editor" && !item.closest('[inert]'));
    click(link); await until(() => !document.body.textContent.includes("Seite nicht gefunden")); await ready();
    assert(document.querySelector('.canvas-stage') === viewer, "Route recovery replaced the viewer");
    assert((await engineCall("l8.snapshot")).comp.id === comp, "Unknown route changed project");
  });
  await record("native maximize and restore preserve panels and canvas", async () => {
    const before = await currentWindow.isMaximized();
    await currentWindow.toggleMaximize();
    let maximized = await currentWindow.isMaximized();
    const start = performance.now();
    while (maximized === before && performance.now() - start < 5000) { await nextUiCheck(); maximized = await currentWindow.isMaximized(); }
    assert(maximized !== before, "Native maximize did not change state");
    assert(document.querySelector('.canvas-stage') === viewer, "Maximize remounted viewer");
    await currentWindow.toggleMaximize();
    let restored = await currentWindow.isMaximized();
    while (restored !== before && performance.now() - start < 10000) { await nextUiCheck(); restored = await currentWindow.isMaximized(); }
    assert(restored === before, "Native window did not restore");
  });
}
