import { contrastRatio } from "../../src/brand/lib/contrast-ratio";

export async function runContrastQa({ setTheme, until, nextUiCheck, report }) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if(!context)throw new Error("Contrast sample canvas unavailable");
  const hex=()=>`#${[...context.getImageData(0,0,1,1).data].slice(0,3).map(value=>value.toString(16).padStart(2,'0')).join('')}`;
  const samples=[
    ["project-placeholder",'[aria-label="Projekt durchsuchen"]','::placeholder'],
    ["timeline-placeholder",'[aria-label="Ebenen suchen"]','::placeholder'],
    ["canvas-guidance",'.canvas-context > span',null],
    ["command-search",'.app-header-search',null],
  ];
  const measure=(element,pseudo)=>{
    const parents=[];for(let current=element;current;current=current.parentElement)parents.unshift(current);
    context.clearRect(0,0,1,1);context.fillStyle='#fff';context.fillRect(0,0,1,1);
    for(const parent of parents){context.fillStyle=getComputedStyle(parent).backgroundColor;context.fillRect(0,0,1,1);}
    const background=hex();context.fillStyle=getComputedStyle(element,pseudo).color;context.fillRect(0,0,1,1);
    const foreground=hex();return{foreground,background,ratio:contrastRatio(foreground,background)};
  };
  const results=[];
  for(const theme of ['light','dark']){
    setTheme(theme);await until(()=>document.documentElement.dataset.theme===theme);
    let previous='';let stable=0;
    await until(()=>{
      const current=samples.map(([,selector,pseudo])=>{const element=document.querySelector(selector);return element?getComputedStyle(element,pseudo).color:'';}).join('|');
      stable=current===previous?stable+1:0;previous=current;return stable>=4;
    });
    for(const [name,selector,pseudo]of samples){
      const element=document.querySelector(selector);
      if(!element||!element.getBoundingClientRect().width||element.closest('[hidden],[inert],[disabled]'))continue;
      results.push({theme,name,...measure(element,pseudo)});
    }
    await nextUiCheck();
  }
  await report({contrastSamples:results,failures:results.filter(sample=>sample.ratio<4.5)});
  if(new URLSearchParams(location.search).has('verify')&&results.some(sample=>sample.ratio<4.5))throw new Error("Normal text contrast below 4.5:1");
}
