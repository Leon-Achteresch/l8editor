const folderCount = 150;

export async function prepareProjectUsage(engineCall) {
  const source = (await engineCall("l8.snapshot")).comp.id;
  const folder = (await engineCall("project.newFolder", { name: "Quellen" })).item;
  await engineCall("project.move", { items: [source], folder });
  for (const [name, copies] of [["Kurzfassung", 1], ["Langfassung", 2]]) {
    await engineCall("comp.new", { name, width: 128, height: 72, duration: 1 });
    for (let i = 0; i < copies; i++) await engineCall("layer.addItem", { item: source });
  }
  await engineCall("engine.batch", { steps: Array.from({ length: folderCount }, (_, i) => ({
    command: "project.newFolder", params: { name: `Medienordner ${i + 1}` },
  })) });
}

export async function runProjectUsageQa({ engineCall, button, click, input, ready, until, record }) {
  const focused = () => document.activeElement?.querySelector(".project-item-name")?.textContent;
  const key = value => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
  await record("focuses and reveals a distant folder in the native project list", async () => {
    const search = document.querySelector('input[aria-label="Projekt durchsuchen"]');
    const list = document.querySelector(".project-item-list");
    const name = `Medienordner ${folderCount}`;
    await until(() => list.children.length > 0 && list.children.length < folderCount);
    search.focus();
    key("ArrowUp");
    await until(() => focused() === name);
    key("Escape");
    if (document.activeElement !== search) throw new Error("Focus did not return to the project search");
    input(search, name);
    await until(() => list.children.length === 1 && list.querySelector(".project-item-name")?.textContent === name);
    click(button("Im Projekt zeigen"));
    await until(() => focused() === name && search.value === "");
    const buttonRect = document.activeElement.getBoundingClientRect();
    const viewport = list.parentElement.getBoundingClientRect();
    if (buttonRect.top < viewport.top - 1 || buttonRect.bottom > viewport.bottom + 1) throw new Error("Revealed folder is outside the visible list");
  });
  await record("reveals the project source and opens a composition that uses it", async () => {
    const search = document.querySelector('input[aria-label="Projekt durchsuchen"]');
    input(search, "UX verification");
    await until(() => document.querySelector(".project-item-path")?.textContent === "Quellen");
    click(button("Im Projekt zeigen"));
    await until(() => document.activeElement?.querySelector(".project-item-name")?.textContent === "UX verification");
    if (search.value !== "") throw new Error("Project filter remained active");
    click(button("Verwendet in …"));
    const entries = () => Array.from(document.querySelectorAll('.project-usage-menu [role="menuitem"]'));
    await until(() => entries().length === 2);
    const short = entries().find(entry => entry.textContent.includes("Kurzfassung"));
    const long = entries().find(entry => entry.textContent.includes("Langfassung"));
    if (!short?.textContent.includes("1 Ebene") || !long?.textContent.includes("2 Ebenen")) throw new Error("Wrong per-composition usage counts");
    click(short);
    await until(() => !document.querySelector(".project-usage-menu"));
    await ready();
    const { comp } = await engineCall("l8.snapshot");
    if (comp.name !== "Kurzfassung" || comp.layers.length !== 1) throw new Error("Wrong native composition opened");
  });
  await record("navigates to the source and its parent with horizontal arrow keys", async () => {
    const search = document.querySelector('input[aria-label="Projekt durchsuchen"]');
    input(search, "Quellen");
    await until(() => document.querySelector(".project-item-path")?.textContent === "Projektwurzel");
    click(button("Im Projekt zeigen"));
    await until(() => focused() === "Quellen");
    key("ArrowRight");
    await until(() => focused() === "UX verification");
    key("ArrowLeft");
    await until(() => focused() === "Quellen");
    key("ArrowLeft");
    await until(() => document.activeElement?.getAttribute("aria-expanded") === "false");
    if ((await engineCall("l8.snapshot")).comp.name !== "Kurzfassung") throw new Error("Folder navigation changed the active composition");
  });
}
