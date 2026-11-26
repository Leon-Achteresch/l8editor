export async function prepareCompositionVariant(engineCall) {
  const leaf = (await engineCall("l8.snapshot")).comp.id;
  const dimensions = { width: 128, height: 72, duration: 1 };
  const branch = (await engineCall("comp.new", { ...dimensions, name: "Unterkomposition" })).comp;
  await engineCall("layer.addItem", { item: leaf });
  await engineCall("comp.new", { ...dimensions, name: "Variantenmaster" });
  await engineCall("layer.addItem", { item: branch });
  await engineCall("layer.addItem", { item: leaf });
}

export async function runCompositionVariantQa({ engineCall, button, click, input, ready, until, record }) {
  await record("copies a complete composition graph once per source and undoes it in one step", async () => {
    const before = (await engineCall("project.summary")).items;
    input(document.querySelector('input[aria-label="Projekt durchsuchen"]'), "Variantenmaster");
    await until(() => document.querySelector(".project-preview-details strong")?.textContent === "Variantenmaster");
    click(button("Variante …"));
    await until(() => document.querySelectorAll(".composition-variant-list [role=checkbox]").length === 2);
    click(button("Alle auswählen"));
    await until(() => document.querySelectorAll('.composition-variant-list [aria-checked=true]').length === 2);
    click(document.querySelector(".composition-variant-confirm [role=checkbox]"));
    await until(() => document.querySelector(".composition-variant-dialog button[type=submit]:enabled"));
    click(button("Variante erstellen"));
    await until(() => !document.querySelector(".composition-variant-dialog"));
    await ready();

    const originalIds = new Set(before.map(item => item.id));
    const copies = (await engineCall("project.summary")).items.filter(item => !originalIds.has(item.id));
    const root = copies.find(item => item.name === "Variantenmaster 2");
    if (copies.length !== 3 || !root) throw new Error("Expected one copy of each of the three compositions");
    const graph = await engineCall("project.variantTree", { root: root.id });
    const branch = graph.nodes.find(node => node.name === "Unterkomposition 2");
    const leaf = graph.nodes.find(node => node.name === "UX verification 2");
    const children = graph.nodes.find(node => node.id === root.id)?.children;
    if (!branch || !leaf || graph.nodes.length !== 3 || !children?.includes(branch.id)
      || !children.includes(leaf.id) || !branch.children.includes(leaf.id)) {
      throw new Error("Both copied branches must reference the same copied leaf");
    }
    click(button("Rückgängig"));
    await ready();
    if (JSON.stringify((await engineCall("project.summary")).items) !== JSON.stringify(before)) {
      throw new Error("Undo did not restore the original composition graph");
    }
  });
}
