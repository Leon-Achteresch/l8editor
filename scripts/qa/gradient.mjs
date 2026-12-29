import { propertyLabel } from "../../src/editor/inspector/lib/property-labels";

export async function runGradientQa({engineCall,click,input,ready,until,nextUiCheck,record,button}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  function locate(node, parents=[]) {
    if (node.type==='gradient') return {node,parents,label:propertyLabel(node.path,node.name)};
    for(const child of node.children??[]){const result=locate(child,node.path?[...parents,propertyLabel(node.path,node.name)]:parents);if(result)return result;}
  }
  const initial=locate((await engineCall('l8.snapshot')).layer.properties);
  assert(initial,'Gradient fixture missing');
  let group=document.querySelector(".property-panel > .property-group");
  for(const name of initial.parents){
    const disclosure=[...group.children].find(item=>item.querySelector(":scope > .motion-disclosure-trigger")?.textContent.trim().endsWith(name));
    const trigger=disclosure?.querySelector(":scope > .motion-disclosure-trigger");
    assert(trigger,`Missing gradient group ${name}`);
    if(trigger.getAttribute('aria-expanded')!=='true'){click(trigger);await nextUiCheck();}
    await until(()=>disclosure.querySelector(".motion-disclosure-body > .property-group"));
    group=disclosure.querySelector(".motion-disclosure-body > .property-group");
  }
  const field=(suffix)=>document.querySelector(`.property-panel [aria-label="${initial.label} ${suffix}"]`);
  const current=async()=>locate((await engineCall('l8.snapshot')).layer.properties).node;
  const submit=async(control,value)=>{control.focus();input(control,value);await nextUiCheck();control.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await ready();};
  await record('native gradient editor reveals controls without exposing JSON',async()=>{
    assert(document.querySelector('.gradient-input-preview'),'Missing gradient preview');
    assert(!document.querySelector(`.property-panel textarea[aria-label="${initial.label}"]`),'JSON is visible by default');
    click([...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find(item=>item.textContent.trim().endsWith('Verlauf bearbeiten')));
    await until(()=>field('Farbposition'));
  });
  await record('native gradient position preserves independent alpha, supports Undo and Redo',async()=>{
    const control=field('Farbposition');await submit(control,'25');
    const value=(await current()).value;
    assert(value.t==='Gradient'&&value.v.colors[0][0]===.25,'Position did not reach engine');
    assert(Math.abs(value.v.colors[0][1][3]-.4)<1e-6&&Math.abs(value.v.opacities[0][1]-.8)<1e-6,'Alpha or opacity was lost');
    assert(field('Farbposition')===control,'Gradient input was remounted');
    click(button('Rückgängig'));await ready();assert((await current()).value.v.colors[0][0]===0,'Gradient Undo failed');
    click(button('Wiederholen'));await ready();assert((await current()).value.v.colors[0][0]===.25,'Gradient Redo failed');
    click(button('Rückgängig'));await ready();
  });
  await record('native gradient rejects unfinished alpha without mutating engine and Escape recovers',async()=>{
    const control=field('Farbalpha'),before=JSON.stringify((await current()).value);
    await submit(control,'');
    assert(document.querySelector('.property-panel [role="alert"]'),'Missing invalid alpha feedback');
    assert(JSON.stringify((await current()).value)===before,'Invalid alpha changed native value');
    control.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await nextUiCheck();
    assert(control.value==='40','Escape did not restore alpha');
  });
  await record('native inserted gradient stop remains selected after sorted snapshot and Undo removes it',async()=>{
    const before=(await current()).value.v.colors.length;
    click(button(`${initial.label} Farbstopp hinzufügen`));await nextUiCheck();
    const control=field('Farbposition');assert(control.value==='50','Inserted stop missed the open gap');
    control.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await ready();
    assert((await current()).value.v.colors.length===before+1,'Inserted stop was not committed');
    assert(field('Farbposition')===control&&control.value==='50','Sorted snapshot changed selected stop');
    click(button('Rückgängig'));await ready();assert((await current()).value.v.colors.length===before,'Stop insertion Undo failed');
  });

  await record('native gradient blend mode is a named selection with exact engine value and Undo',async()=>{
    const group=document.querySelector('.gradient-input').closest('.property-group');
    const control=group.querySelector('[aria-label="Füllmethode"]');
    assert(control?.getAttribute('role')==='combobox','Blend mode is still a number');
    const path=initial.node.path.replace(/\/[^/]+$/,'/blend');
    function find(node){if(node.path===path)return node;for(const child of node.children??[]){const result=find(child);if(result)return result;}}
    const state=async()=>find((await engineCall('l8.snapshot')).layer.properties);
    const before=await state(),multiply=before.options.find(option=>option.label==='Multiply');
    assert(multiply,'Multiply option is missing');
    click(control);await until(()=>document.querySelector('[role="option"]'));
    click([...document.querySelectorAll('[role="option"]')].find(item=>item.textContent.trim()==='Multiplizieren'));await ready();
    assert((await state()).value===multiply.value,'Blend mode index is incorrect');
    assert(control.textContent.includes('Multiplizieren'),'Chosen blend mode is not visible');
    click(button('Rückgängig'));await ready();assert((await state()).value===before.value,'Blend mode Undo failed');
  });

}
