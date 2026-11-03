export async function runRenderQueueQa({engineCall, button, click, input, ready, until, nextUiCheck, record}) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const folder = new URLSearchParams(location.search).get("folder");
  assert(folder?.startsWith("/tmp/l8-qa-"), "Owned queue output folder required");
  const control = name => [...document.querySelectorAll('.render-queue-panel button')].find(item=>item.textContent.trim()===name);
  const listing = () => engineCall("renderQueue.list");
  const waitStatus = async (status) => {
    let queue; const start = performance.now();
    do { queue = await listing(); if (queue.items.some(item=>item.statusLabel===status)) return queue; await nextUiCheck(); } while(performance.now()-start<30000);
    throw new Error(`Missing ${status} item: ${JSON.stringify(queue)}`);
  };
  const menu = async () => { click([...document.querySelectorAll('.render-queue-panel button')].find(item=>item.getAttribute('aria-label')?.startsWith("Renderauftrag "))); await until(()=>document.querySelector('[role="menu"]')); };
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
