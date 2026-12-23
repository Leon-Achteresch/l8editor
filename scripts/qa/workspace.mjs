import { MOD_KEY } from "./environment.mjs";

// Real native engine checks through the editor's visible timeline controls.
export async function runWorkspaceQa({ engineCall,button,click,input,ready,until,nextUiCheck,record,hitOnly=false }) {
  const assert = (condition,message) => { if (!condition) throw new Error(message); };
  const state = () => engineCall("l8.snapshot");
  const row = (name) => [...document.querySelectorAll('.layer-name')].find((control) => control.textContent.trim() === name)?.closest('.layer-timeline-row');
  const select = async (name,modifiers={}) => { row(name).querySelector('.layer-name').dispatchEvent(new MouseEvent("click",{bubbles:true,...modifiers})); await ready(); };
  const ids = (snapshot,names) => names.map((name) => snapshot.comp.layers.find((layer) => layer.name === name).id);
  const same = (actual,expected) => JSON.stringify([...actual].sort((a,b)=>a-b)) === JSON.stringify([...expected].sort((a,b)=>a-b));
  const undo = async () => { click(button("Rückgängig")); await ready(); };
  const choose = async (name,label) => {
    const control=document.querySelector(`[aria-label="${name}"]`);
    click(control);
    await until(() => [...document.querySelectorAll('[role="option"]')].some((option) => option.textContent.trim() === label));
    click([...document.querySelectorAll('[role="option"]')].find((option) => option.textContent.trim() === label));
    await until(() => !document.querySelector('[role="listbox"]'));
    await until(() => document.activeElement===control); await ready();
  };
  const seek = async (time) => {
    const slider = document.querySelector('.layer-timeline [aria-label="Zeitposition"]');
    input(slider,String(time)); await nextUiCheck();
    slider.dispatchEvent(new KeyboardEvent("keyup",{key:"ArrowRight",bubbles:true})); await ready();
  };
  const initial = await state();
  await record("every trim handle remains hit-testable at the composition edges",async () => {
    for(const handle of document.querySelectorAll('.layer-trim-handle')) {
      const rect=handle.getBoundingClientRect();
      const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
      assert(hit===handle,`Trim handle center is covered or clipped: ${handle.getAttribute("aria-label")} → ${hit?.tagName}.${hit?.className}`);
    }
  });

  if(hitOnly) return;
  await record("timeline single, additive, toggle and range selection use the actual layer order", async () => {
    await select("Title"); assert(same((await state()).project.selectedLayers,ids(initial,["Title"])),"Single selection failed");
    await select("Second Ü",MOD_KEY); assert(same((await state()).project.selectedLayers,ids(initial,["Title","Second Ü"])),"Additive selection failed");
    await select("Title",{ctrlKey:true}); assert(same((await state()).project.selectedLayers,ids(initial,["Second Ü"])),"Toggle selection failed");
    await select("Title",{shiftKey:true}); assert(same((await state()).project.selectedLayers,ids(initial,["Title","Second Ü"])),"Range selection failed");
    await select("Title"); await select("Title",{ctrlKey:true}); assert((await state()).project.selectedLayers.length===0,"Selection could not be cleared");
  });
  await record("layer search handles Unicode, whitespace and empty results without changing content", async () => {
    const before = JSON.stringify((await state()).comp); const search = document.querySelector('[aria-label="Ebenen suchen"]');
    input(search,"  SECOND Ü  "); await until(() => document.querySelectorAll('.layer-timeline-row').length===1); assert(row("Second Ü"),"Unicode search missed its layer");
    input(search,"absent layer"); await until(() => document.querySelector('.layer-timeline-empty')?.textContent.includes("Keine passenden"));
    input(search,""); await until(() => document.querySelectorAll('.layer-timeline-row').length===4);
    assert(JSON.stringify((await state()).comp)===before,"Local search mutated composition");
  });
  await record("a filtered Shift range skips hidden layers and keeps its original anchor", async () => {
    const search = document.querySelector('[aria-label="Ebenen suchen"]');
    input(search, "t");
    await until(() => document.querySelectorAll(".layer-timeline-row").length === 2);
    await select("Title");
    await select("Third", { shiftKey: true });
    const [title, third] = ids(initial, ["Title", "Third"]);
    const range = (await state()).project.selectedLayers;
    assert(range.length === 2 && range[0] === title && range[1] === third, "Filtered selection lost its anchor or included a hidden layer");
    await select("Title", { shiftKey: true });
    assert(same((await state()).project.selectedLayers, [title]), "Shift-clicking the anchor should collapse the range");
    input(search, "");
    await until(() => document.querySelectorAll(".layer-timeline-row").length === 4);
  });
  await select("Title");
  const switches = [["video","video"],["solo","solo"],["lock","locked"],["shy","shy"],["collapse","collapse"],["quality","quality"],["fx","effects"],["frameBlend","frame_blend"],["motionBlur","motion_blur"],["adjustment","adjustment"],["threeD","three_d"]];
  for (const [command,field] of switches) {
    await record(`timeline ${command} switch changes its engine value and undoes`,async () => {
      const before = (await state()).comp.layers.find((layer) => layer.name==="Title").switches[field];
      click(row("Title").querySelector(`[data-switch="${command}"]`)); await ready();
      assert((await state()).comp.layers.find((layer) => layer.name==="Title").switches[field]!==before,`${command} did not change`);
      await undo(); assert((await state()).comp.layers.find((layer) => layer.name==="Title").switches[field]===before,`${command} did not undo`);
    });
  }
  await record("audio switch works on imported audio while unsupported text audio is disabled",async () => {
    assert(row("Title").querySelector('[data-switch="audio"]').disabled,"Text audio is unexpectedly available");
    const audio = (await state()).comp.layers.find((layer) => layer.audioOnly || layer.type==="Audio"); assert(audio,"Audio fixture missing");
    await select(audio.name); const before=audio.switches.audio;
    click(row(audio.name).querySelector('[data-switch="audio"]')); await ready();
    assert((await state()).comp.layers.find((layer) => layer.id===audio.id).switches.audio!==before,"Audio switch unchanged"); await undo();
  });
  await record("multi-layer switches and Alt solo isolation preserve unselected layers",async () => {
    await select("Title"); await select("Second Ü",MOD_KEY);
    click(row("Title").querySelector('[data-switch="video"]')); await ready();
    for (const name of ["Title","Second Ü"]) assert((await state()).comp.layers.find((layer) => layer.name===name).switches.video===false,"Multi visibility failed");
    assert((await state()).comp.layers.find((layer) => layer.name==="Third").switches.video,"Unselected visibility changed"); await undo();
    await select("Title"); row("Title").querySelector('[data-switch="solo"]').dispatchEvent(new MouseEvent("click",{bubbles:true,altKey:true})); await ready();
    const solo=(await state()).comp.layers.filter((layer) => layer.switches.solo); assert(solo.length===1&&solo[0].name==="Title","Alt solo did not isolate target"); await undo();
  });
  await record("shy empty state names the active filter and restores all rows",async () => {
    const layers=(await state()).comp.layers; await select(layers[0].name); await select(layers.at(-1).name,{shiftKey:true});
    click(row(layers[0].name).querySelector('[data-switch="shy"]')); await ready(); click(button("Schüchterne Ebenen ausblenden"));
    await until(() => document.querySelector('.layer-timeline-empty'));
    assert(document.querySelector('.layer-timeline-empty').textContent==="Schüchterne Ebenen sind ausgeblendet.","Misleading empty state");
    click(button("Schüchterne Ebenen ausblenden")); await until(() => document.querySelectorAll('.layer-timeline-row').length===4); await undo();
  });
  await record("parents can be assigned and removed while descendants are never offered",async () => {
    await select("Title");
    const parent=(await state()).comp.layers.find((layer) => layer.name==="Second Ü");
    await choose("Title übergeordnete Ebene",`${parent.index}. ${parent.name}`);
    assert((await state()).comp.layers.find((layer) => layer.name==="Title").parent===parent.id,"Parent assignment failed");
    click(document.querySelector('[aria-label="Second Ü übergeordnete Ebene"]')); await until(() => document.querySelector('[role="listbox"]'));
    assert(![...document.querySelectorAll('[role="option"]')].some((option) => option.textContent.includes("Title")),"Parent menu offers its descendant");
    await until(() => document.querySelector('[role="listbox"]')?.contains(document.activeElement));
    (document.activeElement??document).dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); await until(() => !document.querySelector('[role="listbox"]'));
    await choose("Title übergeordnete Ebene","Keine"); assert((await state()).comp.layers.find((layer) => layer.name==="Title").parent===null,"Parent removal failed");
    await undo(); await undo();
  });
  assert(document.querySelectorAll('.timeline-workspace button[aria-label="Schalter / Füllmethode"]').length === 1, "Expected one timeline mode action");
  click(button("Schalter / Füllmethode")); await nextUiCheck();
  for (const [mode,label] of [["Multiply","Multiplizieren"],["Screen","Negativ multiplizieren"],["Overlay","Ineinanderkopieren"],["Add","Addieren"],["Difference","Differenz"],["Soft Light","Weiches Licht"],["Hard Light","Hartes Licht"],["Normal","Normal"]]) {
    await record(`timeline blending mode ${mode} applies and undoes`,async () => {
      const before=(await state()).comp.layers.find((layer) => layer.name==="Title").blendMode;
      await choose("Title Füllmethode",label); assert((await state()).comp.layers.find((layer) => layer.name==="Title").blendMode===mode,"Blend mode mismatch");
      if (mode!==before) await undo();
    });
  }
  click(button("Schalter / Füllmethode")); await nextUiCheck();
  await record("timeline zoom bounds and tab changes preserve local search and zoom",async () => {
    const zoom=document.querySelector('[aria-label="Timeline-Zoom"]');
    for(let index=0;index<7;index++) { click(button("Timeline vergrößern")); await nextUiCheck(); }
    assert(zoom.value==="8"&&buttonDisabled("Timeline vergrößern"),"Maximum zoom not enforced");
    click(button("Spuren")); await nextUiCheck();
    click(button("Ebenen")); await nextUiCheck();
    assert(zoom.value==="8","Tab change reset zoom");
    for(let index=0;index<7;index++) { click(button("Timeline verkleinern")); await nextUiCheck(); }
    assert(zoom.value==="1"&&buttonDisabled("Timeline verkleinern"),"Minimum zoom not enforced");
  });
  await record("frame navigation, timecode and work-area boundaries stay frame-aligned",async () => {
    click(button("Erster Frame")); await ready(); assert((await state()).project.time===0,"First frame mismatch");
    click(button("Vorheriger Frame")); await ready(); assert((await state()).project.time===0,"Previous passed first frame");
    click(button("Letzter Frame")); await ready(); const end=5-1/30; assert(Math.abs((await state()).project.time-end)<1e-8,"Last frame mismatch");
    click(button("Nächster Frame")); await ready(); assert(Math.abs((await state()).project.time-end)<1e-8,"Next passed last frame");
    await seek(1.5); assert(document.querySelector('output[aria-label="Aktuelle Zeit"]')?.firstChild?.textContent === "00:00:01:15", "Wrong timecode");
    click(button("Anfang setzen")); await ready(); await seek(3); click(button("Ende setzen")); await ready();
    const area=(await state()).comp.workArea; assert(area[0]===1.5&&Math.abs(area[1]-(3+1/30))<1e-8,"Wrong work area"); await undo(); await undo();
  });
  await record("keyboard clip moves and trim each undo and redo as one edit",async () => {
    const before=(await state()).comp.layers.find((layer) => layer.name==="Title");
    for(const shiftKey of [false,true]) {
      const bar=row("Title").querySelector('[aria-label="Title verschieben"]');
      bar.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",shiftKey,bubbles:true})); await ready();
      const moved=(await state()).comp.layers.find((layer) => layer.id===before.id);
      assert(Math.abs(moved.in-before.in-(shiftKey?10:1)/30)<1e-8,"Keyboard move mismatch");
      await undo(); click(button("Wiederholen")); await ready(); assert(Math.abs((await state()).comp.layers.find((layer) => layer.id===before.id).in-moved.in)<1e-8,"Move redo failed"); await undo();
    }
    for(const [edge,key] of [["Anfang","ArrowRight"],["Ende","ArrowLeft"]]) {
      row("Title").querySelector(`[aria-label="Title ${edge}"]`).dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true})); await ready(); await undo();
      const after=(await state()).comp.layers.find((layer) => layer.id===before.id); assert(after.in===before.in&&after.out===before.out,"Trim undo failed");
    }
    await select("Title"); click(button("Erster Frame")); await ready();
  });
  function buttonDisabled(name) { return document.querySelector(`button[aria-label="${name}"]`)?.disabled; }
}
