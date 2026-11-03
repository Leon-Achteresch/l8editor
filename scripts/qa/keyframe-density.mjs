export async function runKeyframeDensityQa({engineCall,invoke,record,button,click,input,ready,until,nextUiCheck}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const find=node=>node?.path==='transform/position'?node:node?.children?.map(find).find(Boolean);
  const current=async()=>find((await engineCall('l8.snapshot')).layer.properties);
  const snapshot=await engineCall('l8.snapshot'),keys=find(snapshot.layer.properties).keys;
  const strip=document.querySelector('.property-panel .keyframe-strip');
  const measure=()=>({keys:keys.length,buttons:strip.querySelectorAll('button').length,rows:strip.querySelectorAll('.keyframe-row').length,allButtons:document.querySelectorAll('button').length});
  const count=measure();await invoke('benchmark_progress',{result:{keyframeDom:count}});
  await record('large native keyframe collections keep collapsed inspector controls bounded',async()=>{
    assert(keys.length>=1000,'Dense fixture has too few keys');
    assert(count.buttons<=400&&!count.rows,`Unbounded collapsed keyframe controls: ${JSON.stringify(count)}`);
  });
  const range=strip.querySelector('input[type="range"]');
  await record('dense native keyframe navigation reaches the last key and keeps keyboard focus',async()=>{
    assert(range,'Dense navigation is missing');range.focus();
    range.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));await ready();
    const state=await engineCall('l8.snapshot');assert(Math.abs(state.project.time-keys.at(-1).time)<1e-5,'End did not reach the final actual key');
    assert(document.activeElement===range,'Native update dropped keyboard focus');
  });
  await record('native keyframe pages expose a distant key for deletion and one-step Undo',async()=>{
    click(button(`${keys.length} Keyframes bearbeiten`));await until(()=>strip.querySelector('[aria-label="Position Keyframe-Seite"]'));
    const page=strip.querySelector('[aria-label="Position Keyframe-Seite"]');assert(page.value===String(Math.ceil(keys.length/100)),'Editor did not open at the current key');
    input(page,'80');await nextUiCheck();const target=keys[7999];
    const label=`Position Keyframe bei ${target.time.toFixed(3)} Sekunden löschen`;
    await until(()=>[...strip.querySelectorAll('button')].some(item=>item.getAttribute('aria-label')===label));
    assert(strip.querySelectorAll('.keyframe-row').length<=100,'Keyframe page exceeded the row limit');
    click(button(label));await ready();assert((await current()).keys.length===keys.length-1,'Distant key was not deleted');
    click(button('Rückgängig'));await ready();assert((await current()).keys.length===keys.length,'Key deletion Undo failed');
    await invoke('benchmark_progress',{result:{keyframeDomOpen:measure()}});
  });
  await record('native dense Shift navigation preserves multiple key selections',async()=>{
    range.focus();range.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));await ready();
    range.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',shiftKey:true,bubbles:true,cancelable:true}));await ready();
    const state=await engineCall('l8.snapshot');assert(state.project.selectedKeys.length===2,'Shift navigation did not retain both keys');
    assert(strip.querySelector('.keyframe-overview').textContent.includes('2 gewählt'),'Dense selection count is not visible');
    assert(strip.querySelector('[aria-label="Position Keyframe-Seite"]').value==='90','Editing page did not follow actual key navigation');
    assert(strip.querySelectorAll('.keyframe-row[data-selected="true"]').length===2,'Selected rows are not marked');
  });
  await record('native keyframe page and collapse controls remain visible while scrolling',async()=>{
    let scroll=strip.parentElement;
    while(scroll&&!(/auto|scroll/.test(getComputedStyle(scroll).overflowY)&&scroll.scrollHeight>scroll.clientHeight))scroll=scroll.parentElement;
    assert(scroll,'Inspector scroll container missing');
    const editorTop=strip.querySelector('.keyframe-editor').getBoundingClientRect().top-scroll.getBoundingClientRect().top+scroll.scrollTop;
    scroll.scrollTop=editorTop+500;await nextUiCheck();
    const page=strip.querySelector('[aria-label="Position Keyframe-Seite"]'),trigger=strip.querySelector('.keyframe-disclosure > .motion-disclosure-trigger');
    const viewport=scroll.getBoundingClientRect(),pageRect=page.getBoundingClientRect(),heading=trigger.getBoundingClientRect();
    assert(scroll.scrollTop>0,'Inspector did not scroll');
    assert(heading.top>=viewport.top-1&&heading.bottom<=viewport.bottom,'Collapse control scrolled out of view');
    assert(pageRect.top>=heading.bottom-1&&pageRect.bottom<=viewport.bottom,'Page controls are hidden or overlap the heading');
  });

  const selected=strip.querySelector('.keyframe-row[data-selected="true"]');
  let scroll=strip.parentElement;
  while(scroll&&!(/auto|scroll/.test(getComputedStyle(scroll).overflowY)&&scroll.scrollHeight>scroll.clientHeight))scroll=scroll.parentElement;
  if(selected&&scroll){const top=selected.getBoundingClientRect().top-scroll.getBoundingClientRect().top+scroll.scrollTop;scroll.scrollTop=Math.max(0,top-scroll.clientHeight/2);await nextUiCheck();}

}
