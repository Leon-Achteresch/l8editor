export async function prepareProjectUsage(engineCall) {
  const source = (await engineCall("l8.snapshot")).comp.id;
  const folder = (await engineCall("project.newFolder", { name: "Quellen" })).item;
  await engineCall("project.move", { items: [source], folder });
  for (const [name, copies] of [["Kurzfassung", 1], ["Langfassung", 2]]) {
    await engineCall("comp.new", { name, width: 128, height: 72, duration: 1 });
    for (let i = 0; i < copies; i++) await engineCall("layer.addItem", { item: source });
  }
}

export async function runProjectUsageQa({ engineCall, button, click, input, ready, until, record }) {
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
}
