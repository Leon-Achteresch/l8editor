import { MOD_KEY } from "./environment.mjs";

export async function runPropertiesQa({ engineCall, button, click, input, ready, until, nextUiCheck, record, paletteCommand }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const state = () => engineCall("l8.snapshot");
  const find = (node, path) => node?.path === path ? node : node?.children?.map(child => find(child, path)).find(Boolean);
  const undo = async () => { click(button("Rückgängig")); await ready(); };
  const redo = async () => { click(button("Wiederholen")); await ready(); };
  const submit = async (field, value) => {
    field.focus(); input(field, value); await nextUiCheck();
    field.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await ready();
  };
  const choose = async (name, label) => {
    click(document.querySelector(`.property-panel [aria-label="${name}"]`)); await until(() => document.querySelector('[role="option"]'));
    click([...document.querySelectorAll('[role="option"]')].find(item => item.textContent.trim() === label));
    await until(() => !document.querySelector('[role="listbox"]')); await ready();
  };
  const property = async path => find((await state()).layer.properties, path);
  const disclosure = name => [...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find(item => item.textContent.trim().endsWith(name));
  click(disclosure("Lichtoptionen")); await until(() => document.querySelector('.property-panel [aria-label="Farbe R"]'));
  await record("RGBA edits preserve other components, undo and recover from an empty alpha", async () => {
    const field = document.querySelector('.property-panel [aria-label="Farbe A"]');
    const before = (await property("lightOptions/color")).value;
    await submit(field, "0.25"); assert((await property("lightOptions/color")).value[3] === .25, "Alpha was not written");
    assert(JSON.stringify((await property("lightOptions/color")).value.slice(0,3))===JSON.stringify(before.slice(0,3)),"Alpha changed RGB");
    await undo(); assert(JSON.stringify((await property("lightOptions/color")).value) === JSON.stringify(before), "Color undo incomplete");
    await submit(field, ""); assert(document.querySelector('.property-panel [role="alert"]'), "Invalid alpha has no message");
    assert(JSON.stringify((await property("lightOptions/color")).value) === JSON.stringify(before), "Empty alpha mutated color");
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await nextUiCheck();
    assert(field.value === String(before[3]), "Escape did not restore alpha");
  });
  await record("Boolean and enum controls write immediately and each undo in one step", async () => {
    await choose("Wirft Schatten", "An"); assert((await property("lightOptions/castsShadows")).value === true, "Boolean did not change");
    await undo(); assert((await property("lightOptions/castsShadows")).value === false, "Boolean did not undo");
    await choose("Lichtabfall", "Weich"); assert((await property("lightOptions/falloff")).value === 1, "Enum did not change");
    await undo(); assert((await property("lightOptions/falloff")).value === 0, "Enum did not undo");
  });
  const title = [...document.querySelectorAll('.layer-name')].find(item => item.textContent.trim() === "Title");
  click(title); await ready();
  const opacity = () => property("transform/opacity");
  await record("a locked layer keeps inspector values readable and disables writes and keyframe edits",async () => {
    const before=JSON.stringify((await state()).layer.properties);
    click(button("Sperren: Title")); await ready();
    const field=document.querySelector('.property-panel [aria-label="Deckkraft"]');
    assert(field.readOnly,"Locked property remains editable");
    assert(document.querySelector('.property-panel [aria-label="Deckkraft übernehmen"]').disabled,"Locked Apply remains enabled");
    assert(document.querySelector('.property-panel [aria-label="Deckkraft Keyframe setzen"]').disabled,"Locked key action remains enabled");
    field.closest("form").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})); await nextUiCheck();
    assert(JSON.stringify((await state()).layer.properties)===before,"Locked property changed");
    click(button("Sperren: Title")); await ready(); assert(!field.readOnly,"Unlock did not restore editing");
  });

  await record("an existing key is updated without duplication and supports Undo and Redo", async () => {
    const field = document.querySelector('.property-panel [aria-label="Deckkraft"]');
    await submit(field, "80");
    assert((await opacity()).keys.length === 3 && (await opacity()).keys[0].value === 80, "Updating key created a duplicate or wrong value");
    await undo(); assert((await opacity()).keys[0].value === 100, "Key update did not undo");
    await redo(); assert((await opacity()).keys[0].value === 80, "Key update did not redo"); await undo();
  });
  const key = time => document.querySelector(`.property-panel button[aria-label="Deckkraft Keyframe bei ${time.toFixed(3)} Sekunden"]`);
  await record("keyframe navigation, Shift multi-selection and toggle expose the actual selected state", async () => {
    click(key(1)); await ready(); assert((await state()).project.time === 1, "Key navigation missed time");
    key(2).dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })); await ready();
    assert((await state()).project.selectedKeys.length === 2, "Shift did not select two keys");
    assert(key(1).getAttribute("aria-pressed") === "true" && key(2).getAttribute("aria-pressed") === "true", "Key selection is invisible");
    key(1).dispatchEvent(new MouseEvent("click", { bubbles: true, ...MOD_KEY })); await ready();
    assert((await state()).project.selectedKeys.length === 1 && key(1).getAttribute("aria-pressed") === "false", "Cmd did not toggle selection");
    key(1).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true })); await ready();
    assert((await state()).project.selectedKeys.length === 2, "Ctrl did not extend selection");
  });
  for (const [command, label, incoming, outgoing] of [["keys.easyEaseIn", "Easy Ease In", "Bezier", "Linear"], ["keys.easyEaseOut", "Easy Ease Out", "Linear", "Bezier"], ["keys.easyEase", "Easy Ease", "Bezier", "Bezier"]]) {
    await record(`${label} affects exactly both selected keys and undoes atomically`, async () => {
      await paletteCommand(command, label); await ready();
      const keys = (await opacity()).keys;
      assert(keys[0].in === "Linear" && keys[0].out === "Linear", "Unselected key changed");
      for (const current of keys.slice(1)) assert(current.in === incoming && current.out === outgoing, "Wrong ease side");
      await undo(); assert((await opacity()).keys.every(current => current.in === "Linear" && current.out === "Linear"), "Ease undo incomplete");
    });
  }
  await record("deleting selected keys preserves the unselected key and roundtrips Undo and Redo", async () => {
    await paletteCommand("keys.delete", "Keyframes löschen"); await ready();
    assert((await opacity()).keys.length === 1 && (await opacity()).keys[0].time === 0, "Wrong keys deleted");
    await undo(); assert((await opacity()).keys.length === 3, "Keys did not restore");
    await redo(); assert((await opacity()).keys.length === 1, "Key deletion did not redo"); await undo();
  });
  for(const percent of [200,-200]) await record(`key navigation and out-of-composition guards honor ${percent}% stretch`,async () => {
    const layer=(await state()).layer.id;
    if(percent===200) await engineCall("layer.timing",{layer,start:1});
    await engineCall("layer.timeStretch",{layer,percent,hold:percent<0?"current":"in"});
    if(percent<0) await engineCall("prop.addKey",{layer,path:"transform/opacity",time:3,timeBase:"layer",value:77});
    click(button("Erster Frame")); await ready();
    const snapshot=await state(); const owner=snapshot.comp.layers.find(item=>item.id===layer);
    const entries=(await opacity()).keys.map(current=>({stored:current.time,time:owner.start+current.time*owner.stretch/100}));
    const outside=entries.filter(current=>current.time<0||current.time>=snapshot.comp.duration);
    assert(outside.length>0,"Outside key fixture missing");
    for(const entry of outside) assert(key(entry.time)?.disabled,"Outside key navigation is not blocked");
    const entry=entries.find(current=>current.time>=0&&current.time<snapshot.comp.duration);
    assert(entry,"No visible key fixture"); click(key(entry.time)); await ready();
    const selected=await state();
    assert(Math.abs(selected.project.time-entry.time)<1e-8&&selected.project.selectedKeys[0].time===entry.stored,"Wrong stretch key selected");
    const before=(await opacity()).keys.length;
    click([...document.querySelectorAll('.property-panel button')].find(item=>item.textContent.trim().endsWith(`${before} Keyframes bearbeiten`)));
    await until(()=>document.querySelector(`.property-panel button[aria-label="Deckkraft Keyframe bei ${entry.time.toFixed(3)} Sekunden löschen"]`));
    click(document.querySelector(`.property-panel button[aria-label="Deckkraft Keyframe bei ${entry.time.toFixed(3)} Sekunden löschen"]`)); await ready();
    assert((await opacity()).keys.length===before-1,"Wrong stretched key deletion"); await undo();
    assert((await opacity()).keys.length===before,"Stretched key deletion did not undo");
    const disclosure=[...document.querySelectorAll('.property-panel button')].find(item=>item.textContent.trim().endsWith(`${before} Keyframes bearbeiten`));
    if(disclosure?.getAttribute("aria-expanded")==="true") { click(disclosure); await nextUiCheck(); }
  });
  await record("animated and transform property shortcuts reveal their filter and clear it",async () => {
    const workspace=document.querySelector('.timeline-workspace'); workspace.tabIndex=-1; workspace.focus();
    for(const [key,code] of [["a","KeyA"],["p","KeyP"],["s","KeyS"],["r","KeyR"],["t","KeyT"],["u","KeyU"],["e","KeyE"]]) {
      for(const type of ["keydown","keyup"]) workspace.dispatchEvent(new KeyboardEvent(type,{key,code,bubbles:true}));
      await nextUiCheck();
      const clear=document.querySelector('[aria-label="Eigenschaftenfilter zurücksetzen"]');
      if(!clear) {
        const bindings=(await engineCall("l8.editorState",{bindings:true})).bindings.commands.filter(binding=>binding.keys.some(value=>value.toLowerCase()===key));
        throw new Error(`Property filter ${key} missing; bindings=${JSON.stringify(bindings)}; focus=${document.activeElement?.outerHTML.slice(0,160)}`);
      }
      click(clear); await nextUiCheck(); assert(!document.querySelector('[aria-label="Eigenschaftenfilter zurücksetzen"]'),"Filter did not clear");
    }
  });

}
