export async function runDraftQa({engineCall,emitTo,input,button,click,ready,until,nextUiCheck,record}) {
  const findOpacity = (node) => node?.name === "Opacity" ? node : node?.children?.map(findOpacity).find(Boolean);
  await record("native Save commits the focused property draft before writing the project",async () => {
    const field=document.querySelector('.property-panel input[aria-label="Deckkraft"]');
    if (!field) throw new Error("Opacity field missing");
    field.focus(); input(field,"42"); await nextUiCheck();
    if(findOpacity((await engineCall("l8.snapshot")).layer.properties).value!==100) throw new Error("Fixture already committed before Save");
    await emitTo("main","desktop:action","file.save");
    let snapshot;
    for(let attempt=0;attempt<40;attempt++) {
      snapshot=await engineCall("l8.snapshot");
      if(findOpacity(snapshot.layer?.properties)?.value===42&&!snapshot.project.dirty) break;
      await nextUiCheck();
    }
    const value=findOpacity(snapshot.layer?.properties)?.value;
    if(value!==42) throw new Error(`Save ignored focused draft: input=${field.value}, engine=${value}`);
    await until(()=>document.querySelector('.editor[aria-busy="false"]'));
    const layer=snapshot.layer.id;
    await engineCall("file.open",{path:snapshot.project.path});
    await engineCall("layer.select",{layers:[layer]});
    if(findOpacity((await engineCall("l8.snapshot")).layer.properties).value!==42) throw new Error("Focused draft is absent from the actual saved project");
  });
  const saveFocused = async (field, value, check) => {
    field.focus();
    if(field instanceof HTMLTextAreaElement) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,value);
      field.dispatchEvent(new Event("input",{bubbles:true}));
    } else input(field,value);
    await nextUiCheck();
    await emitTo("main", "desktop:action", "file.save");
    let state;
    for(let attempt=0;attempt<50;attempt++) {
      state=await engineCall("l8.snapshot");
      if(check(state)&&!state.project.dirty) break;
      await nextUiCheck();
    }
    if(!check(state)||state.project.dirty) throw new Error("Focused draft was not saved");
    await ready();
    const layers=state.project.selectedLayers;
    await engineCall("file.open", {path:state.project.path});
    if(layers.length) await engineCall("layer.select", {layers});
    if(!check(await engineCall("l8.snapshot"))) throw new Error("Draft absent from saved project");
  };
  const openInspector = async (name) => {
    const tab=[...document.querySelectorAll('.inspector [role="tab"]')].find(item=>item.textContent===name);
    click(tab); await until(()=>tab.getAttribute("aria-selected")==="true");
  };
  await record("native Save commits composition settings and persists their exact dimensions",async () => {
    await openInspector("Komposition");
    await saveFocused(document.querySelector('[aria-label="Kompositionsbreite"]'),"800",state=>state.comp.width===800);
    await openInspector("Eigenschaften");
  });
  await record("native Save commits an expanded timeline property",async () => {
    click(button("Title Eigenschaften"));
    await until(()=>document.querySelector('.layer-property-cell input[aria-label="Deckkraft"]'));
    await saveFocused(document.querySelector('.layer-property-cell input[aria-label="Deckkraft"]'),"63",state=>findOpacity(state.layer?.properties)?.value===63);
  });
  await record("native Save commits Unicode canvas text before writing the project",async () => {
    click(button("Text bearbeiten")); await until(()=>document.querySelector('[aria-label="Text in der Vorschau"]'));
    await saveFocused(document.querySelector('[aria-label="Text in der Vorschau"]'),"Gespeichert 🌿",state=>state.viewer.some(layer=>layer.text==="Gespeichert 🌿"));
  });  await record("native Save commits clip timing from the tracks form",async () => {
    click(button("Spuren")); await until(()=>document.querySelector('[aria-label="Clip-Anfang"]'));
    await saveFocused(document.querySelector('[aria-label="Clip-Anfang"]'),"0.5",state=>state.comp.layers[0].in===0.5);
  });


}
