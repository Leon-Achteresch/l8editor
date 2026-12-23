import { propertyLabel } from "../../src/editor/inspector/lib/property-labels";

export async function runPathInputQa({engineCall,click,input,ready,until,nextUiCheck,record,button}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  function locate(node,parents=[]) {
    if(node.type==='path')return {node,parents,label:propertyLabel(node.path,node.name)};
    for(const child of node.children??[]){const result=locate(child,node.path?[...parents,propertyLabel(node.path,node.name)]:parents);if(result)return result;}
  }
  const initial=locate((await engineCall('l8.snapshot')).layer.properties);
  assert(initial,'Path fixture missing');
  let group=document.querySelector('.property-panel > .property-group');
  for(const name of initial.parents){
    const disclosure=[...group.children].find(item=>item.querySelector(':scope > .motion-disclosure-trigger')?.textContent.trim().endsWith(name));
    const trigger=disclosure?.querySelector(':scope > .motion-disclosure-trigger');assert(trigger,`Missing path group ${name}`);
    if(trigger.getAttribute('aria-expanded')!=='true'){click(trigger);await nextUiCheck();}
    await until(()=>disclosure.querySelector('.motion-disclosure-body > .property-group'));
    group=disclosure.querySelector('.motion-disclosure-body > .property-group');
  }
  const field=suffix=>document.querySelector(`.property-panel [aria-label="${initial.label} ${suffix}"]`);
  const current=async()=>locate((await engineCall('l8.snapshot')).layer.properties).node;
  const submit=async(control,value)=>{control.focus();input(control,value);await nextUiCheck();control.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await ready();};
  await record('native path preview and point fields open without technical JSON',async()=>{
    assert(document.querySelector('.path-input-preview path')?.getAttribute('d').includes('C'),'Bezier preview missing');
    assert(!document.querySelector(`.property-panel textarea[aria-label="${initial.label}"]`),'Path JSON visible by default');
    click([...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find(item=>item.textContent.trim().endsWith('Pfad bearbeiten')));
    await until(()=>field('Punkt X'));assert(field('Punkt X').value==='-100','Initial point coordinate wrong');
  });
  await record('native point edit preserves tangents and feather, Undo and Redo preserve the path',async()=>{
    const control=field('Punkt X'),before=initial.node.value.v;
    await submit(control,'-140');const value=(await current()).value.v;
    assert(value.vertices[0][0]===-140,'Point was not committed');
    for(const key of ['in_tangents','out_tangents','feather'])assert(JSON.stringify(value[key])===JSON.stringify(before[key]),`Path edit changed ${key}`);
    assert(field('Punkt X')===control,'Path input remounted');
    click(button('Rückgängig'));await ready();assert((await current()).value.v.vertices[0][0]===-100,'Point Undo failed');
    click(button('Wiederholen'));await ready();assert((await current()).value.v.vertices[0][0]===-140,'Point Redo failed');
    click(button('Rückgängig'));await ready();
  });
  await record('native incomplete point does not mutate path and Escape restores it',async()=>{
    const control=field('Punkt Y'),before=JSON.stringify((await current()).value);
    await submit(control,'');assert(document.querySelector('.property-panel [role="alert"]'),'Missing coordinate feedback');
    assert(JSON.stringify((await current()).value)===before,'Incomplete point changed native path');
    control.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await nextUiCheck();assert(control.value==='-80','Escape failed');
  });
  await record('native incoming tangent changes independently and supports Undo',async()=>{
    click([...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find(item=>item.textContent.trim().endsWith('Tangenten')));
    await until(()=>field('Eingang X'));const before=(await current()).value.v;
    await submit(field('Eingang X'),'15');const after=(await current()).value.v;
    assert(after.in_tangents[0][0]===15,'Tangent not committed');
    assert(JSON.stringify(after.vertices)===JSON.stringify(before.vertices)&&JSON.stringify(after.out_tangents)===JSON.stringify(before.out_tangents),'Tangent edit changed other geometry');
    click(button('Rückgängig'));await ready();assert(JSON.stringify((await current()).value.v)===JSON.stringify(before),'Tangent Undo failed');
  });
  await record('native path direction uses named options and supports Undo',async()=>{
    const control=document.querySelector('.property-panel [aria-label="Pfadrichtung"]');
    assert(control?.getAttribute('role')==='combobox','Path direction is still a number');
    const path=initial.node.path.replace(/\/[^/]+$/,'/direction');
    function find(node){if(node.path===path)return node;for(const child of node.children??[]){const result=find(child);if(result)return result;}}
    const state=async()=>find((await engineCall('l8.snapshot')).layer.properties);
    const before=(await state()).value;
    click(control);await until(()=>document.querySelector('[role="option"]'));
    click([...document.querySelectorAll('[role="option"]')].find(item=>item.textContent.trim()==='Umgekehrt'));await ready();
    assert((await state()).value===1&&control.textContent.includes('Umgekehrt'),'Direction was not selected');
    click(button('Rückgängig'));await ready();assert((await state()).value===before,'Direction Undo failed');
  });

}
