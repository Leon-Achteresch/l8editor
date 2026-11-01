import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=fileURLToPath(new URL('.', import.meta.url));
const scratch=await mkdtemp(join(tmpdir(),'l8-study-'));
const profile=join(scratch,'profile');
const browser=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
try {
  let active;
  for(let i=0;i<100;i++) {
    try {active=await readFile(join(profile,'DevToolsActivePort'),'utf8');break;} catch {await new Promise(r=>setTimeout(r,100));}
  }
  if(!active) throw Error('Chrome did not start');
  const [port,path]=active.trim().split('\n');
  ws=new WebSocket('ws://127.0.0.1:'+port+path);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let seq=0;const pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result);}};
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const cmd=(method,params)=>send(method,params,sessionId);
  const evaluate=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride',{width:1100,height:1200,deviceScaleFactor:1,mobile:false});
  await cmd('Page.navigate',{url:pathToFileURL(join(root,'index.html')).href});
  for(let i=0;i<50;i++){if(await evaluate('Boolean(document.getElementById("stage")?.querySelector("svg"))'))break;await new Promise(r=>setTimeout(r,100));}
  const data=JSON.parse(await evaluate('document.getElementById("study-data").textContent'));
  const screenshots=join(scratch,'screens');await mkdir(screenshots);
  const failures=[];let captures=0;
  for(const c of data.concepts) for(const screen of Object.keys(data.screens)) {
    const key=c.id+'-'+screen;
    await evaluate('location.hash='+JSON.stringify(key));
    await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    const result=await evaluate(`(()=>{const s=document.querySelector('#stage svg');const outside=[...s.querySelectorAll('text')].flatMap(t=>{const b=t.getBBox();return b.x<0||b.y<0||b.x+b.width>960||b.y+b.height>620?[{text:t.textContent,box:{x:b.x,y:b.y,w:b.width,h:b.height}}]:[]});const b=s.getBoundingClientRect();return {outside,box:{x:b.x,y:b.y,width:b.width,height:b.height,scale:1},title:document.getElementById('concept-title').textContent};})()`);
    if(result.outside.length)failures.push({key,type:'text overflow',items:result.outside});
    if(!result.title.includes(c.name))failures.push({key,type:'navigation mismatch'});
    const shot=await cmd('Page.captureScreenshot',{format:'png',clip:result.box,captureBeyondViewport:true});
    await writeFile(join(screenshots,key+'.png'),Buffer.from(shot.data,'base64'));captures++;
  }
  await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:1200,deviceScaleFactor:1,mobile:false});
  const mobile=await evaluate(`({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,links:[...document.querySelectorAll('.choice')].length})`);
  if(mobile.scrollWidth>mobile.width)failures.push({type:'mobile overflow',mobile});
  await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1600,deviceScaleFactor:1,mobile:false});
  await mkdir(join(root,'previews'),{recursive:true});
  for(let i=0;i<data.concepts.length;i+=2){
    const selected=data.concepts.slice(i,i+2);
    const boards=selected.map(c=>`<section><h2>${c.name}</h2><div class="grid">${Object.entries(data.screens).map(([key,label])=>`<figure><figcaption>${label}</figcaption><img src="${pathToFileURL(join(screenshots,c.id+'-'+key+'.png')).href}"></figure>`).join('')}</div></section>`).join('');
    const html=`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#e7e8ea;color:#17191b;font-family:Arial,sans-serif}h2{margin:0 0 12px;font-size:24px}section+section{margin-top:28px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}figure{margin:0;min-width:0}figcaption{font-size:13px;margin-bottom:8px}img{width:100%;height:auto;display:block}</style></head><body>${boards}</body></html>`;
    const board=join(scratch,'board.html');await writeFile(board,html);
    await cmd('Page.navigate',{url:pathToFileURL(board).href});
    await new Promise(r=>setTimeout(r,150));
    await evaluate('Promise.all([...document.images].map(i=>i.decode()))');
    const height=await evaluate('Math.ceil(document.body.getBoundingClientRect().height)');
    const shot=await cmd('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:1440,height:Math.min(1000,height),scale:1},captureBeyondViewport:true});
    await writeFile(join(root,'previews',String(i+1).padStart(2,'0')+'-'+String(i+2).padStart(2,'0')+'.png'),Buffer.from(shot.data,'base64'));
  }
  const report={captures,mobile,failures,checked_on:'2026-11-01'};
  await writeFile(join(root,'verification.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
  await send('Target.closeTarget',{targetId});
} finally {
  if(ws) ws.close();browser.kill();
  await new Promise(r=>setTimeout(r,200));
  await rm(scratch,{recursive:true,force:true,maxRetries:4,retryDelay:100});
}
