export async function runCreationQa({ engineCall, button, click, input, ready, until, nextUiCheck, record }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const state = () => engineCall("l8.snapshot");
  const dialog = () => document.querySelector('.composition-create-dialog');
  const field = (name) => dialog().querySelector(`[aria-label="${name}"]`);
  const open = async () => {
    const opener = button("Komposition"); opener.focus(); click(opener);
    await until(() => dialog()?.contains(document.activeElement));
    return opener;
  };
  const cancel = async (escape = false) => {
    if (escape) document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    else click(button("Abbrechen"));
    await until(() => !dialog()); await nextUiCheck();
  };
  const original = await state();
  for (const escape of [false, true]) await record(`composition creation cancels without mutation (${escape ? "Escape" : "button"}) and restores focus`, async () => {
    const opener = await open();
    input(field("Kompositionsname"), "Verwerfen 🌿"); await nextUiCheck();
    await cancel(escape);
    assert(JSON.stringify(await state()) === JSON.stringify(original), "Cancel mutated the project");
    await until(() => document.activeElement === opener);
    await open(); assert(field("Kompositionsname").value === "Neue Komposition", "Cancelled draft returned"); await cancel();
  });
  await record("composition creation rejects invalid dimensions, rate and duration without a command", async () => {
    await open();
    for (const [name, value, reset] of [["Kompositionsname", " ", "Neue Komposition"], ["Kompositionsbreite", "3", "1920"], ["Kompositionshöhe", "", "1080"], ["Kompositions-FPS", "0", "30"], ["Kompositionsdauer", "0.001", "5"]]) {
      input(field(name), value); await nextUiCheck();
      dialog().querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await until(() => dialog()?.querySelector('[role="alert"]'));
      assert(JSON.stringify(await state()) === JSON.stringify(original), "Invalid creation mutated project");
      input(field(name), reset); await nextUiCheck();
    }
    await cancel();
  });
  for (const [label, width, height] of [["16:9 · HD",1280,720],["16:9 · Full HD",1920,1080],["16:9 · 4K",3840,2160],["9:16 · Hochformat",1080,1920],["1:1 · Quadrat",1080,1080],["4:5 · Portrait",1080,1350]]) {
    await record(`new composition ${label} creates once and undoes atomically`, async () => {
      const before = await state(); await open();
      input(field("Kompositionsname"), `Neu ${label} 🌿`);
      click(field("Bildformat")); await until(() => document.querySelector('[role="option"]'));
      click([...document.querySelectorAll('[role="option"]')].find(option => option.textContent.trim() === label));
      await until(() => !document.querySelector('[role="listbox"]')); await nextUiCheck();
      click(button("Komposition erstellen")); await until(() => !dialog()); await ready();
      const created = await state();
      assert(created.project.items.length === before.project.items.length + 1, "Wrong composition count");
      assert(created.comp.width === width && created.comp.height === height && created.comp.name === `Neu ${label} 🌿`, "Creation settings differ");
      click(button("Rückgängig")); await ready();
      assert((await state()).project.items.length === before.project.items.length, "Creation did not undo in one step");
    });
  }
  await record("one-frame composition keeps time and playback controls within frame zero", async () => {
    await open();
    for (const [name, value] of [["Kompositionsname", "Ein Frame 🌿"], ["Kompositionsbreite", "64"], ["Kompositionshöhe", "36"], ["Kompositions-FPS", "10"], ["Kompositionsdauer", "0.1"]]) input(field(name), value);
    await nextUiCheck(); click(button("Komposition erstellen")); await until(() => !dialog()); await ready();
    const created = await state(); assert(created.comp.duration === .1 && created.comp.frameRate === 10, "Not one frame");
    click(button("Letzter Frame")); await ready(); assert((await state()).project.time === 0, "Last frame exceeded zero");
    click(button("Nächster Frame")); await ready(); assert((await state()).project.time === 0, "Next frame exceeded zero");
    const slider = document.querySelector('[aria-label="Zeitposition"]');
    assert(Number(slider.max) === 0, "Time scrubber exceeds a single frame");
  });
  await record("A/B/A composition changes discard an unapplied draft and retain each composition",async () => {
    const openComp = async (name) => {
      const control=[...document.querySelectorAll('.reference-asset-list button')].find(item=>item.textContent.trim().startsWith(name));
      assert(control,"Composition project row missing");
      control.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); await ready();
      assert((await state()).comp.name===name,"Wrong active composition");
    };
    await openComp(original.comp.name);
    const name=document.querySelector('[aria-label="Kompositionsname"]');
    name.focus(); input(name,"Unapplied draft"); await nextUiCheck();
    await openComp("Ein Frame 🌿"); await openComp(original.comp.name);
    assert(document.querySelector('[aria-label="Kompositionsname"]').value===original.comp.name,"Old draft survived A/B/A");
    await openComp("Ein Frame 🌿");
  });
  await record("one-frame content renders during looping playback and stops at frame zero",async () => {
    click(button("Neue Ebene")); await until(()=>document.querySelector('[role="menuitem"]'));
    click([...document.querySelectorAll('[role="menuitem"]')].find(item=>item.textContent.trim()==="Text")); await ready();
    const snap=await state(); assert(snap.comp.layers.length===1&&snap.comp.layers[0].out===.1,"Layer did not match one-frame duration");
    click(button("Vorschauoptionen")); await until(()=>document.querySelector('[aria-label="Vorschau wiederholen"]')?.matches(":enabled"));
    const loop=document.querySelector('[aria-label="Vorschau wiederholen"]'); if(loop.ariaChecked!=="true") { click(loop); await ready(); }
    const focus=document.activeElement??document;
    focus.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); await until(()=>!document.querySelector('.preview-options-popover'));
    document.activeElement?.blur(); click(button("Vorschau wiedergeben"));
    await until(()=>document.querySelector('.playback-canvas:not([hidden])'));
    const canvas=document.querySelector('.playback-canvas:not([hidden])');
    assert(canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data.some((value,index)=>index%4!==3&&value>30),"Single frame playback was blank");
    click(button("Vorschau anhalten")); await until(()=>!document.querySelector('.playback-canvas:not([hidden])')); await ready();
    assert((await state()).project.time===0,"Single frame playback committed a later time");
  });

}
