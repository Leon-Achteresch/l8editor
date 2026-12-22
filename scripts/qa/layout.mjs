export async function runLayoutQa({ engineCall, button, click, input, ready, until, nextUiCheck, record, report }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const editor = document.querySelector('.editor');
  const viewer = document.querySelector('.canvas-stage');
  const initial = await engineCall("l8.snapshot");
  const pane = name => document.querySelector(`#editor-layout-${name}`);
  const separator = name => document.querySelector(`[role="separator"][aria-label="${name}"]`);
  await record("corrupt saved panel data falls back to usable panels", async () => {
    for (const name of ["project", "viewer", "inspector", "timeline"]) {
      const rect = pane(name)?.getBoundingClientRect();
      assert(rect?.width > 100 && rect.height > 100, `Unusable ${name} pane`);
    }
  });
  for (const [name, part, key] of [["Breite Projekt", "stage", "ArrowRight"], ["Höhe Timeline", "rows", "ArrowUp"], ["Breite Inspector", "columns", "ArrowLeft"]]) {
    await record(`keyboard resize of ${name} persists without remounting the editor`, async () => {
      const control = separator(name); const before = control.getAttribute("aria-valuenow");
      control.focus();
      for (const type of ["keydown", "keyup"]) control.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
      await until(() => control.getAttribute("aria-valuenow") !== before);
      await until(() => {
        try { const values = Object.values(JSON.parse(localStorage.getItem(`react-resizable-panels:l8-editor-layout-${part}`))); return values.length === 2 && values.every(value => typeof value === "number" && value >= 0 && value <= 100); }
        catch { return false; }
      });
      assert(document.querySelector('.canvas-stage') === viewer, "Resizing replaced the viewer");
    });
  }
  await record("all workspace navigation actions focus their visible panel", async () => {
    const rail = document.querySelector('[aria-label="Arbeitsbereiche"]');
    for (const [label, selector] of [["Projekt und Medien", ".project-panel"], ["Komposition", ".composition-panel"], ["Timeline", ".timeline-workspace"], ["Eigenschaften und Effekte", ".inspector"]]) {
      click([...rail.querySelectorAll('button')].find(control => control.getAttribute("aria-label") === label));
      await nextUiCheck(); assert(document.activeElement === document.querySelector(selector), `Navigation failed: ${label}`);
    }
  });
  await record("theme choices apply and persist while settings retain the mounted project", async () => {
    click(button("Einstellungen")); await until(() => document.querySelector('.settings-popover'));
    click(document.querySelector('.settings-popover a[href="#/settings/desktop"]')); await until(() => document.querySelector('.preferences-page .appearance-options'));
    for (const [label, value] of [["Dunkel", "dark"], ["Hell", "light"], ["System", "system"]]) {
      const control = [...document.querySelectorAll('.appearance-options button')].find(item => item.textContent.trim() === label);
      click(control); await until(() => document.documentElement.dataset.theme === value);
      assert(control.getAttribute("aria-pressed") === "true", "Theme selection missing");
      assert(JSON.parse(localStorage.getItem("l8editor:ui")).state.theme === value, "Theme did not persist");
      const dark = value === "dark" || value === "system" && matchMedia("(prefers-color-scheme: dark)").matches;
      assert(document.documentElement.classList.contains("dark") === dark, "System theme mismatch");
    }
    const info = await engineCall("project.summary");
    assert(info.activeComp === initial.comp.id && document.querySelector('.editor') === editor, "Settings replaced the editor");
    click(document.querySelector('a[href="#/"]')); await until(() => !document.querySelector('.preferences-page')); await ready();
    assert(document.querySelector('.canvas-stage') === viewer, "Returning from settings replaced viewer");
  });
  const field = document.querySelector('.property-panel [aria-label="Deckkraft"]');
  field.focus();
  await report({ layoutResizeRequested: "compact" }); await until(() => window.innerWidth <= 1100, 180000);
  await record("compact desktop keeps all panes and the focused field usable", async () => {
    assert(document.activeElement === field, "Window resize lost field focus");
    assert(document.querySelector('.canvas-stage') === viewer, "Window resize replaced viewer");
    for (const control of document.querySelectorAll('.app-header button:not([hidden])')) {
      const rect = control.getBoundingClientRect();
      if (rect.width && rect.height) assert(rect.left >= 0 && rect.right <= innerWidth + 1, "Header action overflow");
    }
  });
  await report({ layoutResizeRequested: "stacked" }); await until(() => window.innerWidth <= 900, 180000);
  await record("stacked layout disables separators without replacing the project", async () => {
    await until(() => separator("Breite Inspector").getAttribute("aria-disabled") === "true");
    assert(document.querySelector('.canvas-stage') === viewer && document.querySelector('.property-panel [aria-label="Deckkraft"]') === field, "Stacking remounted content");
    assert(document.querySelector('.app-header').getBoundingClientRect().top >= 0, "Stacking scrolled the header away");
    for (const name of ["project", "viewer", "inspector", "timeline"]) {
      const rect = pane(name).getBoundingClientRect();
      assert(rect.left >= 0 && rect.right <= innerWidth + 1, `Stacked ${name} overflows`);
    }
  });
  await report({ layoutResizeRequested: "narrow" }); await until(() => window.innerWidth <= 640, 180000);
  await record("narrow layout stacks panes vertically without horizontal overflow", async () => {
    await nextUiCheck();
    const project = pane("project").getBoundingClientRect(); const canvas = pane("viewer").getBoundingClientRect();
    assert(canvas.top >= project.bottom - 1 && canvas.width > 100, "Narrow panes do not stack");
    assert(document.documentElement.scrollWidth <= innerWidth + 1, "Narrow viewport scrolls horizontally");
    const header=document.querySelector('.app-header');
    assert(header.getBoundingClientRect().top >= 0, "Narrow layout scrolled the header away");
    const brand=header.querySelector('.app-header-brand');
    await report({narrowHeader:{header:header.getBoundingClientRect().toJSON(),brand:brand?.getBoundingClientRect().toJSON(),scroll:header.scrollLeft,rootScroll:document.scrollingElement.scrollLeft,padding:getComputedStyle(header).paddingLeft,classes:header.className}});
    if(header.classList.contains("app-header-mac")) assert(brand?.getBoundingClientRect().left>=80,"Narrow header overlaps native window controls");
  });
  await report({ layoutResizeRequested: "desktop" }); await until(() => window.innerWidth >= 1400, 180000);
  await record("returning to desktop re-enables resizing and retains the project", async () => {
    await until(() => separator("Breite Inspector").getAttribute("aria-disabled") !== "true");
    assert(document.querySelector('.canvas-stage') === viewer && document.querySelector('.editor') === editor, "Desktop restore remounted editor");
    assert((await engineCall("l8.snapshot")).comp.id === initial.comp.id, "Layout changed project");
  });
}
