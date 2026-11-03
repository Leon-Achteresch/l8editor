export async function runTrackingCancelQa({engineCall,click,input,ready,until,nextUiCheck,record,button}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const initial=await engineCall('l8.snapshot');
  const footage=initial.comp.layers.find(layer=>layer.type==='Footage');
  const find=(node,path)=>node?.path===path?node:node?.children?.map(child=>find(child,path)).find(Boolean);
  const choose=async()=>{
    click(button('Werkzeuge'));await until(()=>document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));
    click(document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));await until(()=>document.querySelector('.canvas-viewport[data-tool="track"]'));
    const state=await engineCall('l8.snapshot'),source=state.viewer.find(layer=>layer.id===footage.id);
    const point=source.quad.reduce((total,corner)=>[total[0]+corner[0]/4,total[1]+corner[1]/4],[0,0]);
    const stage=document.querySelector('.canvas-stage').getBoundingClientRect();
    document.querySelector('.canvas-viewport').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,button:0,clientX:stage.left+point[0]/state.comp.width*stage.width,clientY:stage.top+point[1]/state.comp.height*stage.height}));
    await until(()=>document.querySelector('.canvas-tracking-panel'));
    document.querySelector('[aria-label="Größe des Tracking-Details"]').focus();
  };
  for(const method of ['button','Escape'])await record(`running native tracking cancels through ${method} without project changes`,async()=>{
    await choose();click(button('Bewegung übernehmen'));
    await until(()=>document.querySelector('.editor[aria-busy="true"]'));
    await new Promise(resolve=>setTimeout(resolve,150));
    assert(document.querySelector('.editor[aria-busy="true"]'),'Analysis finished before running-cancel check');
    const cancel=[...document.querySelectorAll('.canvas-tracking-panel button')].find(item=>item.textContent==='Abbrechen');
    assert(cancel&&!cancel.disabled,'Running analysis has no enabled Cancel');
    if(method==='button')click(cancel);else document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await until(()=>!document.querySelector('.canvas-tracking-panel'));await ready();
    assert(JSON.stringify(await engineCall('l8.snapshot'))===JSON.stringify(initial),'Cancelled tracking changed project, tracker, target, time or selection');
    assert(!document.querySelector('.editor-error'),'Cancellation appeared as a product error');
  });
  await record('a fresh native analysis succeeds after cancellation and retains one-step Undo and Redo',async()=>{
    const duration=document.querySelector('[aria-label="Kompositionsdauer"]');input(duration,'1');await nextUiCheck();duration.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await ready();
    const before=await engineCall('l8.snapshot');await choose();click(button('Bewegung übernehmen'));
    await until(()=>!document.querySelector('.canvas-tracking-panel'),60000);await ready();
    const tracked=await engineCall('l8.snapshot');assert(find(tracked.layer.properties,'transform/position').keys.length>=2,'Retry did not create target keys');
    click(button('Rückgängig'));await ready();assert(JSON.stringify((await engineCall('l8.snapshot')).layer.properties)===JSON.stringify(before.layer.properties),'One Undo did not restore target');
    click(button('Wiederholen'));await ready();assert(find((await engineCall('l8.snapshot')).layer.properties,'transform/position').keys.length>=2,'Redo failed after cancellation retry');
    click(button('Rückgängig'));await ready();
  });
  const duration=document.querySelector('[aria-label="Kompositionsdauer"]');input(duration,'300');await nextUiCheck();duration.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await ready();await choose();
}
