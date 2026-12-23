import { MOD_KEY } from "./environment.mjs";

export async function runIntegrityQa({engineCall,button,click,ready,until,nextUiCheck,record}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const current=async()=>{const snapshot=await engineCall("l8.snapshot");return JSON.stringify({project:snapshot.project,comp:snapshot.comp,layer:snapshot.layer});};
  const press=(key,options={})=>{
    const target=document.activeElement??document;
    target.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));
    target.dispatchEvent(new KeyboardEvent('keyup',{key,bubbles:true,...options}));
  };
  const viewer=document.querySelector('.canvas-stage');
  await record("unknown command leaves the native project untouched",async()=>{
    const before=await current();let failure;
    try{await engineCall('qa.commandDoesNotExist');}catch(error){failure=String(error);}
    assert(failure,"Unknown command unexpectedly accepted");assert(await current()===before,"Unknown command changed project");
  });
  await record("unsupported effect is rejected without changing properties or selection",async()=>{
    const before=await current();let failure;
    try{await engineCall('effect.apply',{effect:'qa.effectDoesNotExist'});}catch(error){failure=String(error);}
    assert(failure,"Unknown effect unexpectedly accepted");assert(await current()===before,"Unknown effect changed project");
  });
  await record("project find works from focused fields without removing them from Tab order",async()=>{
    const search=document.querySelector('[aria-label="Projekt durchsuchen"]');
    for(const selector of ['[aria-label="Kompositionsname"]','[aria-label="Deckkraft"]']){
      const field=document.querySelector(selector);const original=field.value;field.focus();
      press('f',MOD_KEY);await until(()=>document.activeElement===search);
      assert(search.tabIndex===0&&field.value===original,"Find altered field value or keyboard order");
    }
    assert(document.querySelector('.canvas-stage')===viewer,"Find remounted viewer");
    search.blur();
  });
  await record("tracking is unavailable without a usable video source",async()=>{
    click(button('Werkzeuge'));await until(()=>document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));
    const track=document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]');
    assert(track.getAttribute('aria-disabled')==='true'||track.hasAttribute('data-disabled'),"Tracking accepts missing source");
    track.click();await nextUiCheck();assert(!document.querySelector('.canvas-viewport[data-tool="track"]'),"Disabled tracking action ran");
    press('Escape');await until(()=>!document.querySelector('[role="menuitemradio"]'));
  });
  await record("motion presets preserve an existing key and recover after Undo",async()=>{
    await engineCall('prop.addKey',{path:'transform/opacity',time:0,value:60,timeBase:'comp'});
    click(button('Nächster Frame'));await ready();
    click([...document.querySelectorAll('[role="tab"]')].find(item=>item.textContent==='Effekte'&&item.closest('.library-panel')));
    await until(()=>document.querySelector('.effect-library-kinds'));
    click(button('Animationen'));await until(()=>document.querySelector('.motion-preset-apply:not(:disabled)'));
    click(button('Animation anwenden'));await until(()=>document.querySelector('.motion-presets [role="alert"]'));
    const property=await engineCall('prop.get',{path:'transform/opacity'});
    assert(property.keys.length===1&&property.keys[0].value===60,"Preset overwrote existing key");
    click(button('Rückgängig'));await ready();
    click(button('Animation anwenden'));await ready();
    assert(!document.querySelector('.motion-presets [role="alert"]'),"Preset did not recover after removing animation");
    assert((await engineCall('prop.get',{path:'transform/opacity'})).keys.length===2,"Recovered preset missing keys");
    click(button('Rückgängig'));await ready();
    assert((await engineCall('prop.get',{path:'transform/opacity'})).keys.length===0,"Preset not undone atomically");
  });
}
