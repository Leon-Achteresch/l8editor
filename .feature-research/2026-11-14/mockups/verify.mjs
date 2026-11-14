import {JSDOM,VirtualConsole} from 'jsdom';
import {getByRole,getAllByRole} from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const dir=path.dirname(fileURLToPath(import.meta.url));
const results=[];
const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
async function page(file){
 const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',error=>errors.push(error.message));
 const html=await readFile(path.join(dir,file+'.html'),'utf8');
 assert(!/<(?:link|script)[^>]+(?:href|src)=["']https?:/i.test(html),'Must work without CDN');
 const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
 await tick();const doc=dom.window.document;
 const click=async name=>{const button=getByRole(doc.body,'button',{name,exact:true});assert(!button.disabled,`Expected enabled: ${name}`);button.click();await tick();};
 return {dom,doc,click,errors,user:userEvent.setup({document:doc})};
}
for(const file of ['media-relink','export-check','text-variants']){
 const p=await page(file);
 for(const name of ['Leer','Laden','Fehler','Erfolg','Geladen']){
   await p.click(name);
   assert(getByRole(p.doc.body,'button',{name,exact:true}).getAttribute('aria-pressed')==='true');
   assert(p.doc.body.querySelectorAll('[data-slot="button"]').length===p.doc.body.querySelectorAll('button').length,'All controls from production Button');
   assert(p.doc.querySelectorAll('select').length===0);
 }
 assert(p.errors.length===0,p.errors.join('\n'));
 results.push({file,check:'5 scenario states, production controls, offline dependencies, runtime errors',status:'pass'});
 p.dom.window.close();
}
{
 const p=await page('media-relink');
 assert(getByRole(p.doc.body,'button',{name:'Auswahl bestätigen'}).disabled);
 getAllByRole(p.doc.body,'radio')[0].click();await tick();
 await p.click('Auswahl bestätigen');await p.click('2 Zuordnungen anwenden');
 assert(p.doc.body.textContent.includes('2 Medien neu verknüpft'));
 await p.click('Rückgängig');assert(p.doc.body.textContent.includes('3 fehlende Medien'));
 await p.click('Ordner prüfen');assert(p.doc.body.textContent.includes('Suchordner wird geprüft'));
 await p.click('Abbrechen');assert(p.doc.body.textContent.includes('3 fehlende Medien'));
 results.push({file:'media-relink',check:'ambiguous match confirmation, apply, undo, scan cancellation',status:'pass'});p.dom.window.close();
}
{
 const p=await page('export-check');
 assert(getByRole(p.doc.body,'button',{name:'Zur Renderliste'}).disabled);
 await p.click('Demo-Zuordnung bestätigen');
 const fonts=getAllByRole(p.doc.body,'button').find(button=>button.textContent.includes('Schriften'));
 assert(fonts);fonts.click();await tick();
 await p.click('Inter als Ersatz bestätigen');assert(!getByRole(p.doc.body,'button',{name:'Zur Renderliste'}).disabled);
 await p.click('Projektänderung simulieren');assert(getByRole(p.doc.body,'button',{name:'Zur Renderliste'}).disabled);
 await p.click('Erneut prüfen');await p.click('Zur Renderliste');
 assert(p.doc.body.textContent.includes('Zur Renderliste hinzugefügt'));
 results.push({file:'export-check',check:'blocked start, fix dependencies, invalidate revision, recheck and queue',status:'pass'});p.dom.window.close();
}
{
 const p=await page('text-variants');
 assert(getByRole(p.doc.body,'button',{name:'4 Varianten vorbereiten'}).disabled);
 await p.click('Kurze Fassung einsetzen');assert(!getByRole(p.doc.body,'button',{name:'4 Varianten vorbereiten'}).disabled);
 const input=getByRole(p.doc.body,'textbox',{name:'headline'});await p.user.clear(input);await tick();
 assert(p.doc.body.textContent.includes('Text fehlt'));
 await p.user.type(input,'À vous de jouer.');await tick();
 await p.click('4 Varianten vorbereiten');assert(p.doc.body.textContent.includes('4 feste Renderstände vorbereitet'));
 await p.click('Zur Matrix zurück');getByRole(p.doc.body,'checkbox',{name:'launch-fr einschließen'}).click();await tick();
 assert(!getByRole(p.doc.body,'button',{name:'3 Varianten vorbereiten'}).disabled);
 results.push({file:'text-variants',check:'overflow gate, correction, empty field, edit, freeze, exclude invalid row',status:'pass'});p.dom.window.close();
}
await writeFile(path.join(dir,'verification.json'),JSON.stringify({date:'2026-11-14',scope:'isolated mockups only; jsdom behavior checks, no engine execution',results},null,2)+'\n');
console.log(`${results.length} verification groups passed; 15 scenario states plus 3 user flows`);
