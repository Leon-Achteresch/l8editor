import { isOwnedPath } from "./environment.mjs";

export async function runJobsQa({engineCall,button,click,input,ready,until,nextUiCheck,record,paletteCommand,report}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const folder=new URLSearchParams(location.search).get('folder');assert(isOwnedPath(folder),'Owned job folder required');
  const queue=()=>engineCall('renderQueue.list');
  const rowMenu=()=>document.querySelector('.render-queue-panel button[aria-haspopup="menu"][aria-label^="Renderauftrag "]');
  const waitQueue=async(check)=>{let state;const start=performance.now();do{state=await queue();if(check(state))return state;await nextUiCheck();}while(performance.now()-start<20000);throw new Error(`Unexpected queue: ${JSON.stringify(state)}`);};
  const add=async(name)=>{
    await engineCall('comp.settings',{width:512,height:288,duration:120,frameRate:60});
    click(button('Nächster Frame'));await ready();
    click([...document.querySelectorAll('[role="tab"]')].find(item=>item.textContent==='Renderliste'));
    await until(()=>document.querySelector('.render-queue-empty'));
    input(document.querySelector('[aria-label="Render-Ausgabepfad"]'),`${folder}/${name}.mp4`);await nextUiCheck();
    click(button('Zur Renderliste'));await ready();await until(()=>document.querySelector('.render-queue-panel tbody tr'));
    click(button('Rendern'));await until(()=>[...document.querySelectorAll('.render-queue-panel button')].some(item=>item.textContent==='Stoppen'&&!item.disabled));
    assert((await queue()).rendering,'Export finished before it could be tested');
  };
  await record('actual background export can be stopped and its controls recover',async()=>{
    await add('Native stop');
    assert(document.querySelector('[aria-label="Render-Ausgabepfad"]').disabled&&rowMenu().disabled,'Running queue remains mutable');
    click(button('Stoppen'));const stopped=await waitQueue(state=>!state.rendering);
    assert(stopped.items[0].status==='UserStopped','Export finished instead of being stopped');
    await until(()=>rowMenu()&&!rowMenu().disabled);
    if(new URLSearchParams(location.search).get('show')==='stopped')return;
    click(rowMenu());await until(()=>document.querySelector('[role="menuitem"]'));
    click([...document.querySelectorAll('[role="menuitem"]')].find(item=>item.textContent.trim()==='Entfernen'));
    await until(()=>document.querySelector('.render-queue-empty'));
  });
  if(new URLSearchParams(location.search).get('show')==='stopped')return;
  await record('new project stops a real export and receives no old render queue results',async()=>{
    await add('Native project switch');
    await engineCall('file.save',{path:`${folder}/Rendering.ecproj`});
    await report({projectSwitchRequested:true});
    await paletteCommand('file.newProject','Neues Projekt');
    await until(()=>document.querySelector('[aria-label="Kompositionsname"]')?.value==='Hauptkomposition');await ready();
    const state=await engineCall('l8.snapshot');const rendering=await queue();
    assert(!rendering.rendering&&rendering.items.length===0,'Old export or queue leaked into the new project');
    assert(state.comp.layers.length===0&&state.project.path===null,'Old project content survived replacement');
    for(let check=0;check<4;check++){await nextUiCheck();assert((await queue()).items.length===0,'Late old render result appeared');}
  });
}
