import { isOwnedPath } from "./environment.mjs";

export async function runStartQa({ engineCall, button, click, input, ready, until, nextUiCheck, record, paletteCommand }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const welcome = () => document.querySelector('.composition-welcome');
  const show = new URLSearchParams(location.search).get("show");
  await record("empty project offers one welcome surface without editing panels", async()=>{
    assert(welcome() && !document.querySelector('.canvas-stage'), "Empty startup does not show welcome");
    const snapshot = await engineCall("l8.snapshot");
    assert(!snapshot.comp && snapshot.project.items.length===0, "Startup has unexpected project content");
    assert(!document.querySelector('.app-header [aria-label="Projektaktionen"]')?.textContent.includes("Demo öffnen"), "Demo duplicated in header");
    assert(!button("Neues Projekt").disabled && !button("Demo entdecken").disabled, "Startup actions unavailable");
  });
  if (show === "welcome") return;
  await record("empty project overview closes with Escape and restores its trigger",async()=>{
    const trigger=button("Projekte öffnen"); trigger.focus(); click(trigger);
    await until(()=>document.querySelector('.studio-overview'));
    assert(document.querySelector('[role="dialog"]').textContent.includes("Projekte"),"Overview missing");
    const search=document.querySelector('[role="dialog"] input');
    if(search){ input(search,"__Keine_Projekte_🌿__"); await nextUiCheck(); }
    (document.activeElement??document).dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}));
    await until(()=>!document.querySelector('[role="dialog"]'));
    await until(()=>document.activeElement===trigger);
  });
  await record("welcome creates a ready main composition in one project", async()=>{
    click(button("Neues Projekt")); await until(()=>document.querySelector('.canvas-stage')); await ready();
    const snapshot=await engineCall("l8.snapshot");
    assert(snapshot.comp.name==="Hauptkomposition" && snapshot.comp.width===1920 && snapshot.comp.height===1080,"Unexpected new project settings");
    assert(snapshot.project.items.filter(item=>item.type==="Composition").length===1 && !welcome(),"New project duplicated compositions or welcome");
  });
  const folder=new URLSearchParams(location.search).get("folder"); assert(isOwnedPath(folder),"Owned startup folder required");
  await engineCall("file.save",{path:`${folder}/Startup.ecproj`});
  await record("demo opens from the shared command search without a second entry surface",async()=>{
    await paletteCommand("file.openDemoProject","Demo öffnen"); await ready();
    const snapshot=await engineCall("l8.snapshot");
    assert(snapshot.comp && snapshot.comp.layers.length>0,"Demo composition empty");
    assert(!snapshot.project.path,"Demo unexpectedly overwrote a saved project");
    const frame=await engineCall("l8.frame",{time:snapshot.project.time,maxSide:128});
    assert(frame.src?.startsWith("data:image/png;base64,"),"Demo has no actual native frame");
  });
}
