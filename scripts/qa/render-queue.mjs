import { isOwnedPath } from "./environment.mjs";

export async function runRenderQueueQa({engineCall, button, click, input, ready, until, nextUiCheck, record}) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const folder = new URLSearchParams(location.search).get("folder");
  assert(isOwnedPath(folder), "Owned queue output folder required");
  const control = name => [...document.querySelectorAll('.render-queue-panel button')].find(item=>item.textContent.trim()===name);
  const listing = () => engineCall("renderQueue.list");
  const waitStatus = async (status) => {
    let queue; const start = performance.now();
    do { queue = await listing(); if (queue.items.some(item=>item.statusLabel===status)) return queue; await nextUiCheck(); } while(performance.now()-start<30000);
    throw new Error(`Missing ${status} item: ${JSON.stringify(queue)}`);
  };
  const menu = async (row = 0) => { click(document.querySelectorAll('.render-queue-panel button[aria-haspopup="menu"][aria-label^="Renderauftrag "]')[row]); await until(()=>document.querySelector('[role="menu"]')); };
  const item = label => [...document.querySelectorAll('[role="menuitem"]')].find(item=>item.textContent.trim()===label);
  click([...document.querySelectorAll('[role="tab"]')].find(item=>item.textContent==="Renderliste"));
  await until(()=>document.querySelector('.render-queue-empty'));
  await record("empty render queue disables rendering and whitespace destinations", async()=>{
    assert(control("Rendern").disabled,"Empty queue can render");
    input(document.querySelector('[aria-label="Render-Ausgabepfad"]'),"   "); await nextUiCheck();
    assert(control("Zur Renderliste").disabled,"Whitespace destination accepted");
  });
  await record("duplicate submit creates only one actual render queue entry", async()=>{
    input(document.querySelector('[aria-label="Render-Ausgabepfad"]'),`${folder}/blocked.mp4`); await nextUiCheck();
    const form=document.querySelector('.render-queue-panel form');
    form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    await ready(); await until(()=>document.querySelectorAll('.render-queue-panel tbody tr').length===1);
    assert((await listing()).items.length===1,"Duplicate native queue entries");
  });
  await record("template names of the engine appear in German", async()=>{
    const [settings,output]=[...document.querySelectorAll('.render-queue-panel tbody tr td')].slice(4,6).map(cell=>cell.textContent);
    assert(settings==="Beste Qualität"&&/^H\.264 · \d+ Mbit\/s$/.test(output),`Untranslated templates: ${settings}, ${output}`);
    assert((await listing()).items[0].settings?.name!=="Beste Qualität","The stored template was renamed");
  });
  await record("a paused item skips another export and can be scheduled again", async () => {
    await menu(); click(item("Pausieren")); await ready();
    await until(() => control("Rendern")?.disabled && document.querySelector(".render-queue-panel tbody")?.textContent.includes("Pausiert"));
    input(document.querySelector('[aria-label="Render-Ausgabepfad"]'), `${folder}/scheduled.mp4`); await nextUiCheck();
    click(control("Zur Renderliste")); await ready();
    await until(() => document.querySelectorAll(".render-queue-panel tbody tr").length === 2 && !control("Rendern")?.disabled);
    click(control("Rendern")); await waitStatus("Done");
    const queue = await listing();
    assert(queue.items[0].status === "Unqueued" && queue.items[1].status === "Done", "Paused job was processed");
    await until(() => document.querySelector(".render-queue-panel tbody")?.textContent.includes("Export abgeschlossen"));
    click(button("Export"));
    await until(() => {
      const summary = document.querySelector('.export-dialog .export-progress [role="status"]')?.textContent;
      return /1\s+pausiert/.test(summary) && /1\s+abgeschlossen/.test(summary);
    });
    click(document.querySelector('.export-dialog button[aria-label="Schließen"]'));
    await until(() => !document.querySelector(".export-dialog"));
    await menu(1); click(item("Entfernen")); await ready();
    await until(() => document.querySelectorAll(".render-queue-panel tbody tr").length === 1);
    await menu(); click(item("Wieder einplanen")); await ready();
    await until(() => !control("Rendern")?.disabled);
    const resumed = await listing();
    assert(!resumed.rendering && resumed.items[0].status === "Queued" && resumed.items[0].outputPath === `${folder}/blocked.mp4`, "Wrong job or output resumed");
  });
  await record("failed native export can be retried through the row menu",async()=>{
    click(button("Rendern")); await waitStatus("Failed");
    await until(()=>document.querySelector('.render-queue-panel')?.textContent.includes("Export fehlgeschlagen"));
    const id=(await listing()).items[0].id;
    await engineCall("renderQueue.setOutput",{item:id,path:`${folder}/queue-retry.mp4`});
    await menu(); click(item("Erneut rendern")); await waitStatus("Done");
    await until(()=>document.querySelector('.render-queue-panel')?.textContent.includes("Export abgeschlossen"));
    const queue=await listing(); assert(queue.items.length===1 && queue.items[0].outputPath===`${folder}/queue-retry.mp4`,"Retry duplicated the item or used wrong output");
  });
  if (new URLSearchParams(location.search).get("show") === "completed") return;
  await record("removing an export restores the empty queue",async()=>{
    await menu(); click(item("Entfernen")); await until(()=>document.querySelector('.render-queue-empty'));
    assert((await listing()).items.length===0,"Removed row retained in native queue");
    assert(control("Rendern").disabled,"Removed queue remains renderable");
  });
}
